import type { DatabaseConnection } from '@nocobase/db';

import { asText } from './names.js';

/**
 * The dated log of the timetable and the main coach of a class (E-07 of
 * docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md). `eduLop.hlvId` and `eduLopLich` keep the value in force now;
 * `eduLopMoc` keeps, per change, the day it applies from and the value before and after. Pure helpers here, the
 * writes in `server/routes/edu-moc-lop.ts`.
 */

type Query = DatabaseConnection['query'];

export const MILESTONE_KINDS = ['hlv', 'lich'] as const;
export type MilestoneKind = (typeof MILESTONE_KINDS)[number];
export const MILESTONE_ACTIVE = 'hieu_luc';
export const MILESTONE_UNDONE = 'da_go';
/** One lock for every change of a class's timetable or coach, so two changes never both pass "not before the newest". */
export const MILESTONE_LOCK = 'edu:lop-moc';
/** A class has at most this many weekly slots. */
export const MAX_SLOTS = 14;

/** A weekly slot: `thu` is 2 = Monday … 7 = Saturday, 8 = Sunday; times are `HH:mm`. */
export interface Slot {
  readonly thu: number;
  readonly gioBatDau: string;
  readonly gioKetThuc: string;
}

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/u;

/** The slots in one order (weekday, then start), so two timetables compare as text. */
export function sortSlots(slots: readonly Slot[]): Slot[] {
  return [...slots]
    .map((slot) => ({
      thu: Number(slot.thu),
      gioBatDau: asText(slot.gioBatDau),
      gioKetThuc: asText(slot.gioKetThuc),
    }))
    .sort(
      (a, b) =>
        a.thu - b.thu ||
        a.gioBatDau.localeCompare(b.gioBatDau) ||
        a.gioKetThuc.localeCompare(b.gioKetThuc),
    );
}

/** What is wrong with a timetable, or `undefined`: a real weekday, a start before the end, one slot per weekday and start. */
export function slotProblem(slots: readonly Slot[]): string | undefined {
  if (slots.length > MAX_SLOTS) return 'EDU_TOO_MANY_SLOTS';
  const seen = new Set<string>();
  for (const slot of slots) {
    if (!Number.isInteger(slot.thu) || slot.thu < 2 || slot.thu > 8)
      return 'EDU_INVALID_VALUE';
    if (!CLOCK.test(slot.gioBatDau) || !CLOCK.test(slot.gioKetThuc))
      return 'EDU_INVALID_VALUE';
    if (slot.gioKetThuc <= slot.gioBatDau) return 'EDU_INVALID_VALUE';
    const key = `${slot.thu}|${slot.gioBatDau}`;
    if (seen.has(key)) return 'EDU_DUPLICATE_SLOT';
    seen.add(key);
  }
  return undefined;
}

export function slotsJson(slots: readonly Slot[]): string {
  return JSON.stringify(sortSlots(slots));
}

/** A stored timetable back as slots; anything that is not a list of slots reads as no slot. */
export function parseSlots(value: unknown): Slot[] {
  if (typeof value !== 'string' || value === '') return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? sortSlots(parsed as Slot[]) : [];
  } catch {
    return [];
  }
}

export async function readSlots(query: Query, lopId: number): Promise<Slot[]> {
  return sortSlots(
    (await query
      .selectFrom('eduLopLich')
      .select(['thu', 'gioBatDau', 'gioKetThuc'])
      .where('lopId', '=', lopId)
      .execute()) as unknown as Slot[],
  );
}

export interface Milestone {
  readonly id: number;
  readonly lopId: number;
  readonly loai: MilestoneKind;
  readonly ngayApDung: string;
  readonly hlvTruoc: string | null;
  readonly hlvSau: string | null;
  readonly lichTruoc: Slot[];
  readonly lichSau: Slot[];
  readonly trangThai: string;
  readonly nguoiTaoId: string;
  readonly createdAt: string;
  readonly nguoiGoId: string | null;
  readonly goLuc: string | null;
}

const textOrNull = (value: unknown): string | null =>
  value == null || value === '' ? null : asText(value);
const timeText = (value: unknown): string =>
  value instanceof Date ? value.toISOString() : asText(value);

function toMilestone(row: Record<string, unknown>): Milestone {
  return {
    id: Number(row.id),
    lopId: Number(row.lopId),
    loai: row.loai === 'lich' ? 'lich' : 'hlv',
    ngayApDung: asText(row.ngayApDung),
    hlvTruoc: textOrNull(row.hlvTruoc),
    hlvSau: textOrNull(row.hlvSau),
    lichTruoc: parseSlots(row.lichTruoc),
    lichSau: parseSlots(row.lichSau),
    trangThai: asText(row.trangThai),
    nguoiTaoId: asText(row.nguoiTaoId),
    createdAt: timeText(row.createdAt),
    nguoiGoId: textOrNull(row.nguoiGoId),
    goLuc: row.goLuc == null ? null : timeText(row.goLuc),
  };
}

/** Every milestone of the classes, oldest first (by day, then by id). */
export async function readMilestones(
  query: Query,
  lopIds: readonly number[],
  options: {
    readonly activeOnly?: boolean;
    readonly loai?: MilestoneKind;
  } = {},
): Promise<Milestone[]> {
  if (lopIds.length === 0) return [];
  let select = query
    .selectFrom('eduLopMoc')
    .selectAll()
    .where('lopId', 'in', [...lopIds]);
  if (options.activeOnly)
    select = select.where('trangThai', '=', MILESTONE_ACTIVE);
  if (options.loai) select = select.where('loai', '=', options.loai);
  const rows = await select
    .orderBy('ngayApDung', 'asc')
    .orderBy('id', 'asc')
    .execute();
  return rows.map((row) => toMilestone(row as Record<string, unknown>));
}

/** The newest active milestone of one kind of a class: the only one that can be taken back. */
export function newestOf(
  milestones: readonly Milestone[],
  loai: MilestoneKind,
): Milestone | undefined {
  return milestones
    .filter((row) => row.loai === loai && row.trangThai === MILESTONE_ACTIVE)
    .at(-1);
}

/**
 * Who was the main coach of a class on a day, from its active coach milestones (oldest first) and the coach it has now:
 * on or after the newest milestone the class's own value (it may have changed since without a milestone, by the Lark
 * import); before it, the value after the last milestone on or before that day, or the value before the first one.
 */
export function coachOnDay(
  milestones: readonly Milestone[],
  current: string | null,
  ngay: string,
): string | null {
  const coach = milestones.filter(
    (row) => row.loai === 'hlv' && row.trangThai === MILESTONE_ACTIVE,
  );
  const last = coach.at(-1);
  if (!last || ngay >= last.ngayApDung) return current;
  const before = coach.filter((row) => row.ngayApDung <= ngay).at(-1);
  return before ? before.hlvSau : (coach[0]?.hlvTruoc ?? null);
}

/**
 * The coach of each class on a day, for code that names the coach of a past or future lesson that has none of its own
 * (a session created without a teacher, a session created later): never the class's coach of today.
 */
export async function coachTimeline(
  query: Query,
  lopIds: readonly number[],
): Promise<(lopId: number, ngay: string, current: unknown) => string | null> {
  const byClass = new Map<number, Milestone[]>();
  for (const row of await readMilestones(query, [...new Set(lopIds)], {
    activeOnly: true,
    loai: 'hlv',
  })) {
    const list = byClass.get(row.lopId) ?? [];
    list.push(row);
    byClass.set(row.lopId, list);
  }
  return (lopId, ngay, current) =>
    coachOnDay(byClass.get(lopId) ?? [], textOrNull(current), ngay);
}

/**
 * The weekly timetable of a class on a day, from its active timetable milestones (oldest first) and the slots it has
 * now, the same way as `coachOnDay`: on or after the newest milestone the class's own slots; before it, the slots after
 * the last milestone on or before that day, or the slots before the first one. A milestone dated far ahead therefore
 * leaves the days before it on the old timetable.
 */
export function slotsOnDay<T extends Slot>(
  milestones: readonly Milestone[],
  current: readonly T[],
  ngay: string,
): readonly (Slot & { readonly id?: number })[] {
  const timetable = milestones.filter(
    (row) => row.loai === 'lich' && row.trangThai === MILESTONE_ACTIVE,
  );
  const last = timetable.at(-1);
  if (!last || ngay >= last.ngayApDung) return current;
  const before = timetable.filter((row) => row.ngayApDung <= ngay).at(-1);
  return before ? before.lichSau : (timetable[0]?.lichTruoc ?? []);
}

/**
 * Puts a timetable on a class, keeping the slot rows that stay (an extra lesson of a student, V-06, and the sessions
 * already made point at a slot by id): a slot with the same weekday and times is kept, one on the same weekday takes
 * the new times, the rest are added or removed. A slot that a student's extra lesson still uses on or after `fromDay`
 * is not removed (`EDU_SLOT_HAS_EXTRA_LESSON`).
 */
export async function replaceSlots(
  query: Query,
  lopId: number,
  slots: readonly Slot[],
  fromDay: string,
): Promise<{ readonly problem?: string }> {
  const old = (
    await query
      .selectFrom('eduLopLich')
      .select(['id', 'thu', 'gioBatDau', 'gioKetThuc'])
      .where('lopId', '=', lopId)
      .orderBy('gioBatDau', 'asc')
      .orderBy('id', 'asc')
      .execute()
  ).map((row) => ({
    id: Number(row.id),
    thu: Number(row.thu),
    gioBatDau: asText(row.gioBatDau),
    gioKetThuc: asText(row.gioKetThuc),
  }));
  const wanted = sortSlots(slots);
  const kept = new Set<number>();
  const pending: Slot[] = [];
  for (const slot of wanted) {
    const same = old.find(
      (row) =>
        !kept.has(row.id) &&
        row.thu === slot.thu &&
        row.gioBatDau === slot.gioBatDau &&
        row.gioKetThuc === slot.gioKetThuc,
    );
    if (same) kept.add(same.id);
    else pending.push(slot);
  }
  const moves: { id: number; slot: Slot }[] = [];
  const added: Slot[] = [];
  for (const slot of pending) {
    const sameDay = old.find(
      (row) => !kept.has(row.id) && row.thu === slot.thu,
    );
    if (sameDay) {
      kept.add(sameDay.id);
      moves.push({ id: sameDay.id, slot });
    } else added.push(slot);
  }
  const removed = old.filter((row) => !kept.has(row.id)).map((row) => row.id);
  if (removed.length > 0) {
    const extras = await query
      .selectFrom('eduCaThem')
      .select(['lopLichId', 'denNgay'])
      .where('lopLichId', 'in', removed)
      .execute();
    if (
      extras.some(
        (row) => row.denNgay == null || asText(row.denNgay) >= fromDay,
      )
    )
      return { problem: 'EDU_SLOT_HAS_EXTRA_LESSON' };
    await query.deleteFrom('eduLopLich').where('id', 'in', removed).execute();
  }
  for (const move of moves)
    await query
      .updateTable('eduLopLich')
      .set({
        gioBatDau: move.slot.gioBatDau,
        gioKetThuc: move.slot.gioKetThuc,
      })
      .where('id', '=', move.id)
      .execute();
  for (const slot of added)
    await query
      .insertInto('eduLopLich')
      .values({ lopId, ...slot })
      .execute();
  return {};
}
