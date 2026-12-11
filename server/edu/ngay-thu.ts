import { eduError } from '../routes/edu-support.js';
import { addDays } from './thu-dot.js';

/** How far back the day money was received may be, for anyone but the administrator (V-03). */
export const RECEIVED_DAYS_BACK = 7;

/**
 * The day money was received, as typed by a person taking it: never in the future, and at most seven days back unless
 * they are the administrator. A closed month is refused separately, for the administrator too. The Lark import and the
 * restore write rows themselves and are not held to this.
 */
export function assertReceivedDay(
  day: string,
  today: string,
  isAdmin: boolean,
): void {
  if (day > today)
    throw eduError(
      'INVALID_ARGUMENT',
      'EDU_RECEIVED_IN_FUTURE',
      'The day the money was received cannot be in the future.',
      'ngay',
    );
  if (!isAdmin && day < addDays(today, -RECEIVED_DAYS_BACK))
    throw eduError(
      'FAILED_PRECONDITION',
      'EDU_RECEIVED_TOO_OLD',
      'Only the administrator may date a payment more than seven days back.',
      'ngay',
    );
}
