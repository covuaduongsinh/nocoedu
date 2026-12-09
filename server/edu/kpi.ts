import { addDays, FREE_STATUSES, PRESENT_STATUSES } from './so-du.js';

/**
 * The retention figures of a month (D1-03a of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`), worked out
 * from the register alone; nothing is stored. A student is "present" in a month when the register shows a session they
 * sat and that counts toward a term: a trial or a gifted session is present but never paid, so it is left out.
 *
 * - **Active (dangHoc)** in month M: at least one such session in M.
 * - **New (moi)**: the first session ever falls in M. In the first month with data there is no "before", so every active
 *   student would look new: that month has no figure (`null`).
 * - **Left (roi)**: the last session of the student in M is followed by no session in the next 30 days. When fewer than
 *   30 days have passed since that session the student may still come back: counted apart as `chuaChot` (not settled).
 *   A student who goes quiet and returns later left in the month before the gap and is not new when they return.
 * - **Retention (giuChan)** = students active in M-1 and in M, over students active in M-1, as a percentage with one
 *   decimal; `null` for the first month and when nobody was active in M-1.
 *
 * Dates are the stored Vietnam calendar days (`YYYY-MM-DD`), so a month boundary never moves with a time zone.
 */
export const COUNTED_STATUSES: readonly string[] = PRESENT_STATUSES.filter(
  (status) => !(FREE_STATUSES as readonly string[]).includes(status),
);

/** Days of silence after the last session before a student counts as left. */
export const LEAVE_AFTER_DAYS = 30;
/** The longest span a report may ask for. */
export const MAX_KPI_MONTHS = 24;

/** One student in one month: the first and the last day of a counted session. */
export interface MonthlyPresence {
  readonly hocVienId: number;
  readonly thang: string;
  readonly dau: string;
  readonly cuoi: string;
}

export interface KpiMonth {
  readonly thang: string;
  readonly dangHoc: number;
  readonly moi: number | null;
  readonly roi: number;
  readonly chuaChot: number;
  readonly giuChan: number | null;
}

const nextMonth = (month: string): string => {
  const [year, number] = month.split('-').map(Number) as [number, number];
  return number === 12
    ? `${year + 1}-01`
    : `${year}-${String(number + 1).padStart(2, '0')}`;
};

/** Every month from `from` to `to`, both included. */
export function monthsFrom(from: string, to: string): string[] {
  const out: string[] = [];
  for (let month = from; month <= to; month = nextMonth(month)) out.push(month);
  return out;
}

const daysBetween = (from: string, to: string): number =>
  Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );

/** The figures of every month from the first one with data to the month of `today`. */
export function computeKpi(
  rows: readonly MonthlyPresence[],
  today: string,
): KpiMonth[] {
  if (rows.length === 0) return [];
  const byStudent = new Map<number, MonthlyPresence[]>();
  const active = new Map<string, Set<number>>();
  for (const row of rows) {
    const list = byStudent.get(row.hocVienId) ?? [];
    list.push(row);
    byStudent.set(row.hocVienId, list);
    const month = active.get(row.thang) ?? new Set<number>();
    month.add(row.hocVienId);
    active.set(row.thang, month);
  }
  const first = rows.reduce(
    (min, row) => (row.thang < min ? row.thang : min),
    rows[0].thang,
  );
  const months = monthsFrom(first, today.slice(0, 7));
  const fresh = new Map<string, number>();
  const left = new Map<string, number>();
  const pending = new Map<string, number>();
  const bump = (map: Map<string, number>, month: string) =>
    map.set(month, (map.get(month) ?? 0) + 1);
  for (const list of byStudent.values()) {
    list.sort((a, b) => a.thang.localeCompare(b.thang));
    bump(fresh, list[0].thang);
    list.forEach((row, index) => {
      const next = list[index + 1];
      if (next) {
        if (daysBetween(row.cuoi, next.dau) > LEAVE_AFTER_DAYS) {
          bump(left, row.thang);
        }
      } else if (row.cuoi <= addDays(today, -LEAVE_AFTER_DAYS)) {
        bump(left, row.thang);
      } else {
        bump(pending, row.thang);
      }
    });
  }
  return months.map((month, index) => {
    const now = active.get(month) ?? new Set<number>();
    const before = index > 0 ? active.get(months[index - 1]) : undefined;
    let kept = 0;
    for (const id of before ?? []) if (now.has(id)) kept += 1;
    return {
      thang: month,
      dangHoc: now.size,
      moi: index === 0 ? null : (fresh.get(month) ?? 0),
      roi: left.get(month) ?? 0,
      chuaChot: pending.get(month) ?? 0,
      giuChan:
        before && before.size > 0
          ? Math.round((kept / before.size) * 1000) / 10
          : null,
    };
  });
}
