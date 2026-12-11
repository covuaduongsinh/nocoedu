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
