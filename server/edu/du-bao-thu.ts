import { addDays } from './thu-dot.js';
import { datesBetween, weekdayOf } from './so-du.js';

/**
 * The collection forecast and the expected run-out day of a student (D1-07), kept free of any database access.
 *
 * A student runs out on the day of the N-th session they will still attend, N being what they have left: the balance
 * plus the sessions of an instalment that waits for the balance to run out (`cho_cong`, L3-3a). The sessions to come are
 * the weekly timetable of the class (the same weekday numbers `/buoiHoc/taoTheoLich` uses) and the sessions already
 * created, minus the days of a holiday and the sessions postponed or cancelled. Counting starts after `today`; a
 * session of `today` is counted only when it exists and has not been marked yet.
 */

/** How far ahead the run-out day is looked for: half a year of weekly sessions. */
export const MAX_HORIZON_DAYS = 182;
/** The most weeks the forecast table covers. */
export const MAX_WEEKS = 12;

export interface Slot {
  /** `eduLopLich.thu`: 2 = Monday … 7 = Saturday, 8 = Sunday. */
  readonly thu: number;
  readonly gioBatDau: string;
}

export interface HolidayRange {
  readonly tuNgay: string;
  readonly denNgay: string;
}

export interface ExistingSession {
  readonly ngay: string;
  readonly gioBatDau: string;
  readonly trangThai: string;
}

const isCalledOff = (status: string): boolean =>
  status === 'hoan' || status === 'huy';

const onHoliday = (day: string, holidays: readonly HolidayRange[]): boolean =>
  holidays.some((h) => h.tuNgay <= day && day <= h.denNgay);

/**
 * The days (sorted, one per session) a class will meet from `today` to `until`: the timetable slots after today plus
 * the existing sessions from today on that are neither called off nor already marked, minus holidays. A session that
 * exists replaces the timetable slot of the same day and start time, so it is counted once; a postponed or cancelled
 * one removes its slot (its make-up, if any, is a session of its own).
 */
export function upcomingSessionDays(
  slots: readonly Slot[],
  existing: readonly ExistingSession[],
  holidays: readonly HolidayRange[],
  today: string,
  until: string,
): string[] {
  const key = (ngay: string, gio: string) => `${ngay}|${gio}`;
  const taken = new Set(existing.map((s) => key(s.ngay, s.gioBatDau)));
  const days: string[] = [];
  const tomorrow = addDays(today, 1);
  if (slots.length > 0 && tomorrow <= until) {
    for (const day of datesBetween(tomorrow, until)) {
      if (onHoliday(day, holidays)) continue;
      const weekday = weekdayOf(day);
      for (const slot of slots) {
        if (slot.thu === weekday && !taken.has(key(day, slot.gioBatDau)))
          days.push(day);
      }
    }
  }
  for (const session of existing) {
    if (session.ngay < today || session.ngay > until) continue;
    if (isCalledOff(session.trangThai)) continue;
    if (session.trangThai === 'da_diem_danh') continue;
    if (onHoliday(session.ngay, holidays)) continue;
    days.push(session.ngay);
  }
  return days.sort();
}

export type RunOut =
  /** Nothing left to attend: out already (balance and waiting instalments together are 0 or below). */
  | { readonly trangThai: 'qua_han'; readonly ngay: null }
  /** The class has no timetable and no session to come. */
  | { readonly trangThai: 'khong_lich'; readonly ngay: null }
  /** The run-out day is past the horizon. */
  | { readonly trangThai: 'xa'; readonly ngay: null }
  | { readonly trangThai: 'co_ngay'; readonly ngay: string };

/**
 * The day the student attends their last paid session. `left` is the balance plus the waiting instalments; `days` are
 * the sorted session days to come.
 */
export function runOutDay(left: number, days: readonly string[]): RunOut {
  if (left <= 0) return { trangThai: 'qua_han', ngay: null };
  if (days.length === 0) return { trangThai: 'khong_lich', ngay: null };
  const day = days[left - 1];
  return day === undefined
    ? { trangThai: 'xa', ngay: null }
    : { trangThai: 'co_ngay', ngay: day };
}

/** The Monday of the week a day falls in. */
export function weekStart(day: string): string {
  const weekday = weekdayOf(day);
  return addDays(day, -(weekday === 8 ? 6 : weekday - 2));
}

export interface WeekBucket {
  /** Monday of the week, `YYYY-MM-DD`. */
  readonly tuan: string;
  /** Students who run out in this week. */
  readonly soHocVien: number;
  /** Money expected from them; only the students whose next term has a known price. */
  readonly duKienThu: number;
  /** Students of the week with no known price (a Lark package of price 0, or no package). */
  readonly chuaCoGia: number;
}

export interface ForecastEntry {
  readonly ngay: string;
  /** The expected amount of the next unpaid term; `null` when unknown. */
  readonly soTien: number | null;
}

/**
 * Groups run-out days into the weeks from the week of `today`: week 0 holds today and everything before it that is
 * already known (none: a student out already is `qua_han`, listed apart), then one bucket per week up to `soTuan`.
 */
export function weeklyBuckets(
  entries: readonly ForecastEntry[],
  today: string,
  soTuan: number,
): WeekBucket[] {
  const first = weekStart(today);
  const buckets: WeekBucket[] = [];
  for (let i = 0; i < soTuan; i += 1) {
    const tuan = addDays(first, i * 7);
    const end = addDays(tuan, 6);
    const inWeek = entries.filter((e) => e.ngay >= tuan && e.ngay <= end);
    buckets.push({
      tuan,
      soHocVien: inWeek.length,
      duKienThu: inWeek.reduce((sum, e) => sum + (e.soTien ?? 0), 0),
      chuaCoGia: inWeek.filter((e) => e.soTien === null).length,
    });
  }
  return buckets;
}

export interface PricedPackageLike {
  readonly thanhTien: number;
  readonly tienSach: number;
  readonly chiaDot: boolean;
  /** Active payments of the package. */
  readonly daThu: number;
}

/**
 * The money of the next term the student has to pay, the way `/phieuBao/vietQr` reasons: while the latest package is
 * sold in instalments and not paid in full, the next term is the instalment still to collect (what it still owes);
 * otherwise it is the price of the latest package that has one. A package of price 0 suggests nothing: `null`.
 */
export function nextTermAmount(
  latest: PricedPackageLike | null,
  latestPriced: { readonly thanhTien: number } | null,
): number | null {
  if (latest !== null && latest.chiaDot) {
    const owed = latest.thanhTien + latest.tienSach - latest.daThu;
    if (owed > 0) return owed;
  }
  return latestPriced !== null && latestPriced.thanhTien > 0
    ? latestPriced.thanhTien
    : null;
}
