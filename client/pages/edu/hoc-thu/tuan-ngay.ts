/** Calendar arithmetic on `YYYY-MM-DD` text, in UTC so the browser's time zone never moves a day. */
export function addDaysTo(day: string, count: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** The Monday of the week of `day`. */
export function weekStart(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  return addDaysTo(day, -((date.getUTCDay() + 6) % 7));
}
