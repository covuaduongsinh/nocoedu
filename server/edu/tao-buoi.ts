import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';

import { coachTimeline } from './moc-lop.js';
import { asText } from './names.js';
import { addDays, isCalendarDay, weekdayOf } from './so-du.js';

/**
 * The sessions of a class from its weekly timetable: the button (`/buoiHoc/taoTheoLich`) and the night job (V-07) ask
 * the same question here, so neither creates what the other already has.
 */

/** The night job creates nothing before this day: until then the sessions come from Lark and from the button. */
export const AUTOMATIC_FROM = '2027-01-01';
/** How many days ahead the night job looks, today included. */
export const DAYS_AHEAD = 14;

export interface PlannedSession {
  readonly ngay: string;
  readonly gioBatDau: string;
  readonly gioKetThuc: string;
  readonly lopLichId: number;
}

/**
 * The lessons of the timetable on `dates` (in order) that have no session yet. A session counts whatever its status:
 * one postponed or cancelled is never created again, and neither is a second one on the day for the same slot when the
 * time of the slot has changed since (V-07, part 2).
 */
export async function missingSessions(
  query: DatabaseConnection['query'],
  lopId: number,
  dates: readonly string[],
): Promise<PlannedSession[]> {
  const first = dates[0];
  const last = dates.at(-1);
  if (first === undefined || last === undefined) return [];
  const slots = await query
    .selectFrom('eduLopLich')
    .select(['id', 'thu', 'gioBatDau', 'gioKetThuc'])
    .where('lopId', '=', lopId)
    .orderBy('gioBatDau', 'asc')
    .execute();
  const existing = await query
    .selectFrom('eduBuoiHoc')
    .select(['ngay', 'gioBatDau', 'lopLichId'])
    .where('lopId', '=', lopId)
    .where('ngay', '>=', first)
    .where('ngay', '<=', last)
    .execute();
  const taken = new Set(
    existing.map((row) => `${asText(row.ngay)}|${asText(row.gioBatDau)}`),
  );
  const slotDone = new Set(
    existing.flatMap((row) =>
      row.lopLichId == null
        ? []
        : [`${asText(row.ngay)}|${Number(row.lopLichId)}`],
    ),
  );
  const planned: PlannedSession[] = [];
  for (const ngay of dates) {
    for (const slot of slots) {
      if (Number(slot.thu) !== weekdayOf(ngay)) continue;
      const gioBatDau = asText(slot.gioBatDau);
      const key = `${ngay}|${gioBatDau}`;
      if (taken.has(key) || slotDone.has(`${ngay}|${Number(slot.id)}`))
        continue;
      taken.add(key);
      planned.push({
        ngay,
        gioBatDau,
        gioKetThuc: asText(slot.gioKetThuc),
        lopLichId: Number(slot.id),
      });
    }
  }
  return planned;
}

/** The days the night job fills for a branch that switched it on from `from`. */
export function upcomingDays(today: string, from: unknown): string[] {
  if (!isCalendarDay(from)) return [];
  return Array.from({ length: DAYS_AHEAD }, (_, day) =>
    addDays(today, day),
  ).filter((day) => day >= from && day >= AUTOMATIC_FROM);
}

/**
 * Creates the missing lessons of one class on `dates`, inside the caller's transaction. The coach of each lesson is
 * the main coach of the class on that day (E-07): a change that applies from a later day leaves the days before it
 * with the coach before the change.
 */
export async function createMissing(
  query: DatabaseConnection['query'],
  lop: { readonly id: number; readonly hlvId: unknown },
  dates: readonly string[],
): Promise<number> {
  const planned = await missingSessions(query, lop.id, dates);
  const coachOn = planned.length
    ? await coachTimeline(query, [lop.id])
    : () => null;
  for (const session of planned) {
    await query
      .insertInto('eduBuoiHoc')
      .values({
        lopId: lop.id,
        ...session,
        hlvId: coachOn(lop.id, session.ngay, lop.hlvId),
        loai: 'thuong',
        trangThai: 'du_kien',
        nguonTao: 'may',
      })
      .execute();
  }
  return planned.length;
}

/**
 * The night job: for every open class of a branch that has it on, the lessons of the next 14 days. Holidays get their
 * session too, and the holiday rule treats it as it does one made by hand. One transaction per class: a class that fails
 * does not keep the others without lessons, and the next night tries it again.
 */
export async function createUpcomingSessions(
  database: DatabaseManager,
  today: string,
): Promise<{ created: number; failed: number[] }> {
  const classes = await database
    .connection()
    .query.selectFrom('eduLop as lop')
    .innerJoin('eduCoSo as coSo', 'coSo.id', 'lop.coSoId')
    .select([
      'lop.id as id',
      'lop.hlvId as hlvId',
      'coSo.tuTaoBuoiTuNgay as tuNgay',
    ])
    .where('lop.trangThai', '=', 'dang_mo')
    .execute();
  let created = 0;
  const failed: number[] = [];
  for (const lop of classes) {
    const dates = upcomingDays(today, lop.tuNgay);
    if (dates.length === 0) continue;
    const id = Number(lop.id);
    try {
      created += await database.transaction((connection) =>
        createMissing(connection.query, { id, hlvId: lop.hlvId }, dates),
      );
    } catch {
      failed.push(id);
    }
  }
  return { created, failed };
}
