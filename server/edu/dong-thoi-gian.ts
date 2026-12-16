/**
 * The timeline of an admissions contact (G2, M14): the events of the care log, the trial lessons, the tasks and the
 * changes of status of one contact, merged into one list, newest first. Pure: the route reads each source through the
 * rights of the caller and hands the rows here.
 */
import {
  TIMELINE_KINDS,
  type TimelineKind,
} from '../../shared/edu-dong-thoi-gian.js';

export { TIMELINE_KINDS, type TimelineKind };

export interface TimelineEvent {
  readonly khoa: string;
  readonly loai: TimelineKind;
  /** The Vietnam day, `YYYY-MM-DD`. */
  readonly ngay: string;
  readonly gio: string | null;
  /** Orders events of the same day: the moment the row was written (milliseconds), 0 when unknown. */
  readonly thuTu: number;
  readonly chiTiet: Readonly<Record<string, string | number | null>>;
}

/** Newest first: the later day, then the later moment, then the larger key so the order never wobbles. */
export function compareEvents(a: TimelineEvent, b: TimelineEvent): number {
  return (
    b.ngay.localeCompare(a.ngay) ||
    b.thuTu - a.thuTu ||
    b.khoa.localeCompare(a.khoa)
  );
}

export function mergeTimeline(
  sources: readonly (readonly TimelineEvent[])[],
  kind?: TimelineKind,
): {
  readonly events: TimelineEvent[];
  readonly counts: Record<TimelineKind, number>;
} {
  const all = sources.flat();
  const counts = Object.fromEntries(
    TIMELINE_KINDS.map((k) => [k, all.filter((e) => e.loai === k).length]),
  ) as Record<TimelineKind, number>;
  const events = all
    .filter((event) => (kind ? event.loai === kind : true))
    .sort(compareEvents);
  return { events, counts };
}

/** The moment of a stored date-time (a `Date` or an ISO string) in milliseconds, 0 when it is neither. */
export function momentOf(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}
