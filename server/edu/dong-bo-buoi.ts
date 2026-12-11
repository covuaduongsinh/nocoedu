import type { DatabaseConnection } from '@nocobase/db';

import { BOOKING_ACTIVE } from './danh-sach-buoi.js';
import { asText } from './names.js';
import { weekdayOf } from './so-du.js';

/**
 * After the timetable or the coach of a class changed (V-07, part 2): which of the sessions the night job already
 * created follow the change, and which a person has to look at. Only sessions made by the job (`nguonTao = 'may'`) that
 * are still empty are ever touched.
 */

export interface CoachChange {
  readonly cu: string | null;
  readonly moi: string | null;
}

interface Lesson {
  readonly id: number;
  readonly ngay: string;
  readonly gioBatDau: string;
}

export type BlockedReason =
  /** Postponed or cancelled: no new lesson is made at the new time either. */
  | 'nghi'
  /** Something is already written on it: marks, content, skills, a teacher, a trial or a booking. */
  | 'da_co_du_lieu'
  /** The class already has a lesson at the new time that day. */
  | 'trung_gio';

export interface SyncPlan {
  /** Sessions whose time or coach changes. */
  readonly sua: readonly (Lesson & {
    readonly set: {
      gioBatDau?: string;
      gioKetThuc?: string;
      hlvId?: string | null;
    };
  })[];
  /** Empty sessions of a lesson that is no longer on that weekday. */
  readonly bo: readonly Lesson[];
  readonly vuong: readonly (Lesson & { readonly lyDo: BlockedReason })[];
}

const CONTENT = [
  'keHoachDay',
  'kienThucMoi',
  'giaoBtvn',
  'keHoachBuoiSau',
] as const;

/** Whether anything at all hangs on a session, also what was written before the session existed. */
async function isEmpty(
  query: DatabaseConnection['query'],
  lopId: number,
  session: Record<string, unknown>,
): Promise<boolean> {
  const id = Number(session.id);
  if (CONTENT.some((field) => asText(session[field]) !== '')) return false;
  for (const table of [
    'eduDiemDanh',
    'eduBuoiHocKyNang',
    'eduBuoiHocGiaoVien',
  ]) {
    const row = await query
      .selectFrom(table)
      .select('id')
      .where('buoiHocId', '=', id)
      .limit(1)
      .executeTakeFirst();
    if (row) return false;
  }
  const booking = await query
    .selectFrom('eduDangKyBuoi')
    .select('id')
    .where('lopId', '=', lopId)
    .where('ngay', '=', asText(session.ngay))
    .where('gioBatDau', '=', asText(session.gioBatDau))
    .where('trangThai', '=', BOOKING_ACTIVE)
    .limit(1)
    .executeTakeFirst();
  if (booking) return false;
  const trials = await query
    .selectFrom('eduHocThu')
    .select(['gio', 'trangThai'])
    .where('lopId', '=', lopId)
    .where('ngay', '=', asText(session.ngay))
    .execute();
  // A trial with no time is for whatever the class has that day.
  return !trials.some(
    (trial) =>
      trial.trangThai !== 'huy' &&
      (asText(trial.gio) === '' ||
        asText(trial.gio) === asText(session.gioBatDau)),
  );
}

export async function planSync(
  query: DatabaseConnection['query'],
  input: {
    readonly lopId: number;
    readonly tuNgay: string;
    readonly hlv?: CoachChange | undefined;
  },
): Promise<SyncPlan> {
  const slots = new Map(
    (
      await query
        .selectFrom('eduLopLich')
        .select(['id', 'thu', 'gioBatDau', 'gioKetThuc'])
        .where('lopId', '=', input.lopId)
        .execute()
    ).map((slot) => [Number(slot.id), slot]),
  );
  const sessions = await query
    .selectFrom('eduBuoiHoc')
    .selectAll()
    .where('lopId', '=', input.lopId)
    .where('ngay', '>=', input.tuNgay)
    .orderBy('ngay', 'asc')
    .orderBy('gioBatDau', 'asc')
    .execute();
  const taken = new Set(
    sessions.map((row) => `${asText(row.ngay)}|${asText(row.gioBatDau)}`),
  );
  const sua: SyncPlan['sua'][number][] = [];
  const bo: Lesson[] = [];
  const vuong: SyncPlan['vuong'][number][] = [];

  for (const session of sessions) {
    if (session.nguonTao !== 'may') continue;
    const lesson: Lesson = {
      id: Number(session.id),
      ngay: asText(session.ngay),
      gioBatDau: asText(session.gioBatDau),
    };
    const slot = slots.get(Number(session.lopLichId));
    const gone = !slot || Number(slot.thu) !== weekdayOf(lesson.ngay);
    const set: SyncPlan['sua'][number]['set'] = {};
    if (slot && !gone) {
      if (asText(slot.gioBatDau) !== lesson.gioBatDau)
        set.gioBatDau = asText(slot.gioBatDau);
      if (asText(slot.gioKetThuc) !== asText(session.gioKetThuc))
        set.gioKetThuc = asText(slot.gioKetThuc);
    }
    // A coach somebody chose for this one lesson is not the old coach of the class: it stays.
    if (
      input.hlv &&
      input.hlv.cu !== input.hlv.moi &&
      (session.hlvId ?? null) === input.hlv.cu
    )
      set.hlvId = input.hlv.moi;
    if (!gone && Object.keys(set).length === 0) continue;

    if (session.trangThai === 'hoan' || session.trangThai === 'huy') {
      vuong.push({ ...lesson, lyDo: 'nghi' });
    } else if (
      session.trangThai !== 'du_kien' ||
      !(await isEmpty(query, input.lopId, session))
    ) {
      vuong.push({ ...lesson, lyDo: 'da_co_du_lieu' });
    } else if (gone) {
      bo.push(lesson);
    } else if (
      set.gioBatDau !== undefined &&
      taken.has(`${lesson.ngay}|${set.gioBatDau}`)
    ) {
      vuong.push({ ...lesson, lyDo: 'trung_gio' });
    } else {
      if (set.gioBatDau !== undefined)
        taken.add(`${lesson.ngay}|${set.gioBatDau}`);
      sua.push({ ...lesson, set });
    }
  }
  return { sua, bo, vuong };
}

/** Writes a plan, inside the transaction that made it. */
export async function applySync(
  query: DatabaseConnection['query'],
  plan: SyncPlan,
): Promise<void> {
  for (const lesson of plan.bo)
    await query
      .deleteFrom('eduBuoiHoc')
      .where('id', '=', lesson.id)
      .where('trangThai', '=', 'du_kien')
      .execute();
  for (const lesson of plan.sua)
    await query
      .updateTable('eduBuoiHoc')
      .set(lesson.set)
      .where('id', '=', lesson.id)
      .where('trangThai', '=', 'du_kien')
      .execute();
}
