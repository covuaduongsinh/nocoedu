/**
 * Absence notices (V-09): a family says a child will miss one lesson. Used by the staff screens and, later, by the
 * parent portal, so both draw the same line between "in time" and "late".
 */
export const ABSENCE_NOTICE_HOURS = 2;

/** `ngay` is `YYYY-MM-DD` and `gioBatDau` is `HH:mm`, both on the club's clock (Vietnam, UTC+7). */
export function isNoticeOnTime(
  ngay: string,
  gioBatDau: string,
  toldAt: Date,
): boolean {
  const start = Date.parse(`${ngay}T${gioBatDau}:00+07:00`);
  return toldAt.getTime() <= start - ABSENCE_NOTICE_HOURS * 3_600_000;
}
