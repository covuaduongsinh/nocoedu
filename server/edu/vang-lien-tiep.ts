import { ABSENT_STATUSES, addDays, isPresentStatus } from './so-du.js';

/**
 * Who is drifting away (V-11), read from the attendance by day. A pure rule, shared by the care queue and the screens
 * that show the last lessons, so they never disagree.
 *
 * - A day counts once; present in any session of that day wins over an absence.
 * - Only rows that exist count. An absence read from the old Lark data is not trusted: shown grey, counted as neither.
 * - "In a row": the latest days of class all absent. Coming once ends it.
 * - "Not seen": 3 weeks since the last presence while the class was held at least 3 times. A holiday is no absence.
 */

export const MISSED_IN_A_ROW = 2;
export const NOT_SEEN_DAYS = 21;
export const NOT_SEEN_LESSONS = 3;
/** How far back the attendance is read. */
export const ATTENDANCE_LOOK_BACK_DAYS = 90;

export interface AttendanceMark {
  readonly ngay: string;
  readonly trangThai: string;
  readonly tuLark: boolean;
}

export interface AttendanceDay {
  readonly ngay: string;
  readonly loai: 'co_mat' | 'vang' | 'khong_ro';
}

export interface AttendanceSummary {
  /** Days of class missed one after another, up to today. */
  readonly vangLienTiep: number;
  /** The latest day missed. */
  readonly ngayVangCuoi: string | null;
  /** The day the student became "not seen", or null. */
  readonly lauKhongDen: string | null;
}

const absent = (status: string): boolean =>
  (ABSENT_STATUSES as readonly string[]).includes(status);

/** The days with a mark, oldest first; `limit` keeps the latest ones. */
export function recentDays(
  marks: readonly AttendanceMark[],
  limit = Number.POSITIVE_INFINITY,
): AttendanceDay[] {
  const days = new Map<string, AttendanceDay['loai']>();
  for (const mark of marks) {
    const seen = days.get(mark.ngay);
    if (isPresentStatus(mark.trangThai)) days.set(mark.ngay, 'co_mat');
    else if (!absent(mark.trangThai) || seen === 'co_mat') continue;
    else if (!mark.tuLark) days.set(mark.ngay, 'vang');
    else if (!seen) days.set(mark.ngay, 'khong_ro');
  }
  const all = [...days]
    .map(([ngay, loai]) => ({ ngay, loai }))
    .sort((a, b) => a.ngay.localeCompare(b.ngay));
  return all.slice(Math.max(0, all.length - limit));
}

/** `taught`: the days the student's class was held. */
export function summarizeAttendance(
  marks: readonly AttendanceMark[],
  taught: readonly string[],
  today: string,
): AttendanceSummary {
  const days = recentDays(marks.filter((m) => m.ngay <= today)).filter(
    (d) => d.loai !== 'khong_ro',
  );
  let vangLienTiep = 0;
  for (let at = days.length - 1; at >= 0 && days[at]?.loai === 'vang'; at -= 1)
    vangLienTiep += 1;
  const ngayVangCuoi =
    days.filter((d) => d.loai === 'vang').at(-1)?.ngay ?? null;
  const lastPresent = days.filter((d) => d.loai === 'co_mat').at(-1)?.ngay;
  let lauKhongDen: string | null = null;
  if (lastPresent) {
    const since = addDays(lastPresent, NOT_SEEN_DAYS);
    const lessons = new Set(
      taught.filter((day) => day > lastPresent && day <= today),
    );
    if (since <= today && lessons.size >= NOT_SEEN_LESSONS) lauKhongDen = since;
  }
  return { vangLienTiep, ngayVangCuoi, lauKhongDen };
}
