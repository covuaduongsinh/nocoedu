import type { DatabaseManager } from '@nocobase/db';

import { eduError } from '../routes/edu-support.js';
import { todayVn } from './so-du.js';

type Query = ReturnType<DatabaseManager['connection']>['query'];

/** Whether a day is a holiday for a branch: its own holidays and those of the whole center. */
export async function isHoliday(
  query: Query,
  ngay: string,
  coSoId: number,
): Promise<boolean> {
  const rows = await query
    .selectFrom('eduNgayNghi')
    .select('coSoId')
    .where('trangThai', '=', 'hieu_luc')
    .where('tuNgay', '<=', ngay)
    .where('denNgay', '>=', ngay)
    .execute();
  return rows.some(
    (row) => row.coSoId === null || Number(row.coSoId) === coSoId,
  );
}

/**
 * Postponing or cancelling a session and the holiday calendar open on this day (Vietnam time): until then the Lark
 * import still writes the attendance every week, and a closed session would not match what Lark says. The date can be
 * moved with `EDU_SCHEDULE_CHANGES_OPEN_FROM` (`YYYY-MM-DD`; tests set it far in the past).
 */
export const SCHEDULE_CHANGES_OPEN_FROM = '2027-01-01';

export function scheduleChangesOpenFrom(): string {
  const configured = process.env.EDU_SCHEDULE_CHANGES_OPEN_FROM?.trim();
  return configured && /^\d{4}-\d{2}-\d{2}$/u.test(configured)
    ? configured
    : SCHEDULE_CHANGES_OPEN_FROM;
}

export function assertScheduleChangesOpen(today: string = todayVn()): void {
  if (today < scheduleChangesOpenFrom()) {
    throw eduError(
      'FAILED_PRECONDITION',
      'EDU_SCHEDULE_CHANGES_NOT_OPEN',
      `Postponing, cancelling and the holiday calendar open on ${scheduleChangesOpenFrom()}.`,
    );
  }
}
