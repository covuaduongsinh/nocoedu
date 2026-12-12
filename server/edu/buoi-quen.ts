import type { DatabaseManager } from '@nocobase/db';

import { coachTimeline } from './moc-lop.js';
import { asText } from './names.js';
import { isHoliday } from './ngay-nghi.js';
import { todayVn } from './so-du.js';

/**
 * When a session counts as forgotten (V-08): nobody took, postponed or cancelled it and it ended 120 minutes ago, so a
 * coach still packing up is not told off. Holidays are the caller's to leave out. Times are those of Vietnam.
 */
export const FORGOTTEN_AFTER_MINUTES = 120;

/** How many of the oldest forgotten sessions a screen lists; the total is always the real one. */
export const FORGOTTEN_LIST = 50;

/** How many days ahead the coach screen shows. */
export const AHEAD_DAYS = 14;

interface Timed {
  readonly ngay?: unknown;
  readonly gioBatDau?: unknown;
  readonly gioKetThuc?: unknown;
}

const clock = (value: unknown): string | undefined =>
  typeof value === 'string' ? /^\d{2}:\d{2}/u.exec(value)?.[0] : undefined;

/** Without an end time the start stands in for it; without either, the whole day is given. */
export function isForgotten(session: Timed, now: Date): boolean {
  const day = typeof session.ngay === 'string' ? session.ngay.slice(0, 10) : '';
  const time = clock(session.gioKetThuc) ?? clock(session.gioBatDau);
  const end = time
    ? Date.parse(`${day}T${time}:00+07:00`)
    : Date.parse(`${day}T00:00:00+07:00`) + 86_400_000;
  return now.getTime() >= end + FORGOTTEN_AFTER_MINUTES * 60_000;
}

/** Oldest first: the one waiting longest is the first to fall out of memory. */
export const oldestFirst = (a: Timed, b: Timed): number =>
  `${String(a.ngay)} ${String(a.gioBatDau)}`.localeCompare(
    `${String(b.ngay)} ${String(b.gioBatDau)}`,
  );

type Query = ReturnType<DatabaseManager['connection']>['query'];

export interface Forgotten {
  readonly id: number;
  readonly coSoId: number;
  /** Who is expected to take it: the teacher of the session (or of the class when it names none) and the assistants. */
  readonly userIds: readonly string[];
}

/** Every forgotten session of the club, holidays aside: for the evening message. */
export async function allForgotten(
  q: Query,
  now: Date = new Date(),
): Promise<readonly Forgotten[]> {
  const open = (
    await q
      .selectFrom('eduBuoiHoc')
      .select(['id', 'lopId', 'ngay', 'gioBatDau', 'gioKetThuc', 'hlvId'])
      .where('trangThai', '=', 'du_kien')
      .where('ngay', '<=', todayVn(now))
      .execute()
  ).filter((row) => isForgotten(row, now));
  if (open.length === 0) return [];
  const classes = new Map(
    (
      await q.selectFrom('eduLop').select(['id', 'coSoId', 'hlvId']).execute()
    ).map((row) => [Number(row.id), row]),
  );
  // A session with no teacher of its own belongs to the main coach of its day (E-07), not to today's.
  const coachOn = await coachTimeline(q, [...classes.keys()]);
  const helpers = await q
    .selectFrom('eduBuoiHocGiaoVien')
    .select(['buoiHocId', 'userId'])
    .execute();
  const result: Forgotten[] = [];
  for (const row of open) {
    const lop = classes.get(Number(row.lopId));
    const coSoId = Number(lop?.coSoId);
    if (await isHoliday(q, asText(row.ngay).slice(0, 10), coSoId)) continue;
    const teacher =
      asText(row.hlvId) ||
      (coachOn(Number(row.lopId), asText(row.ngay).slice(0, 10), lop?.hlvId) ??
        '');
    result.push({
      id: Number(row.id),
      coSoId,
      userIds: [
        ...new Set(
          [
            teacher,
            ...helpers
              .filter((helper) => Number(helper.buoiHocId) === Number(row.id))
              .map((helper) => asText(helper.userId)),
          ].filter(Boolean),
        ),
      ],
    });
  }
  return result;
}
