import type { DatabaseManager } from '@nocobase/db';

import { eduError } from '../routes/edu-support.js';
import { assertPeriodOpen, lockPeriod } from './cham-cong.js';
import { asText } from './names.js';
import {
  FIRST_PAID_DAY,
  milestonesOf,
  syncCurrentRates,
  type RateRole,
  type StoredMilestone,
} from './thu-lao-moc.js';

/**
 * Writing pay-rate milestones (E-05 PR2 of `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`): the only path that
 * changes a coach's rate. The record API of `eduHoSoGv` no longer writes `thuLaoMotBuoi`, and `thuLaoTroGiang` has no
 * route of its own any more. Apart from `thu-lao-moc.ts` because it needs the closed-month check of `cham-cong.ts`,
 * which itself reads the rate book.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

/** What a new milestone says. */
export interface NewMilestone {
  readonly userId: string;
  readonly vaiTro: RateRole;
  readonly ngayApDung: string;
  readonly soTien: number;
  readonly nguoiGhiId: string;
}

const refused = (reason: string, message: string, field?: string) =>
  eduError('FAILED_PRECONDITION', reason, message, field);

/**
 * Adds a milestone (E-05 PR2), inside the caller's transaction. Refused when the coach has no profile, when the day is
 * not after the latest milestone of the coach and role (so the past is never rewritten, and a mistake is undone by
 * removing the latest), or when the month of the day is closed (so no closed month is ever priced again: it reads the
 * rates frozen into `eduChamCong`, and only a month that is open can be moved).
 *
 * The first milestone of a role whose profile holds a rate, dated after `FIRST_PAID_DAY`, first writes the milestone the
 * migration would have written for a profile made after it: the profile rate from `FIRST_PAID_DAY`. Without it the days
 * before the new milestone would be priced by the profile column, which then follows the current rate.
 */
export async function addMilestone(
  q: Query,
  input: NewMilestone,
  today: string,
): Promise<StoredMilestone> {
  const profile = await q
    .selectFrom('eduHoSoGv')
    .select(['thuLaoMotBuoi', 'thuLaoTroGiang'])
    .where('userId', '=', input.userId)
    .executeTakeFirst();
  if (!profile)
    throw eduError(
      'NOT_FOUND',
      'EDU_COACH_PROFILE_NOT_FOUND',
      'The coach has no profile.',
      'userId',
    );
  await lockPeriod(q, input.ngayApDung.slice(0, 7));
  await assertPeriodOpen(q, input.ngayApDung);
  const own = (await milestonesOf(q, input.userId)).filter(
    (m) => m.vaiTro === input.vaiTro,
  );
  const latest = own.at(-1);
  if (latest && input.ngayApDung <= latest.ngayApDung)
    throw refused(
      'EDU_RATE_NOT_AFTER_LATEST',
      'The day must be after the latest milestone of this role.',
      'ngayApDung',
    );
  const stored =
    input.vaiTro === 'tro_giang'
      ? profile.thuLaoTroGiang
      : profile.thuLaoMotBuoi;
  const ghiLuc = new Date();
  if (!latest && stored != null && input.ngayApDung > FIRST_PAID_DAY)
    await q
      .insertInto('eduThuLaoMoc')
      .values({
        userId: input.userId,
        vaiTro: input.vaiTro,
        ngayApDung: FIRST_PAID_DAY,
        soTien: Number(stored),
        nguoiGhiId: null,
        ghiLuc,
      })
      .execute();
  await q
    .insertInto('eduThuLaoMoc')
    .values({
      userId: input.userId,
      vaiTro: input.vaiTro,
      ngayApDung: input.ngayApDung,
      soTien: input.soTien,
      nguoiGhiId: input.nguoiGhiId,
      ghiLuc,
    })
    .execute();
  await syncCurrentRates(q, input.userId, today);
  const added = (await milestonesOf(q, input.userId)).find(
    (m) => m.vaiTro === input.vaiTro && m.ngayApDung === input.ngayApDung,
  );
  if (!added) throw new Error('The milestone was not written.');
  return added;
}

/**
 * Removes a milestone (E-05 PR2), inside the caller's transaction: only the latest of its coach and role, only when its
 * month is open, and never the only one of the role (the rate a role starts from is changed by a new milestone).
 */
export async function removeLatestMilestone(
  q: Query,
  id: number,
  today: string,
): Promise<StoredMilestone> {
  const row = await q
    .selectFrom('eduThuLaoMoc')
    .select(['userId'])
    .where('id', '=', id)
    .executeTakeFirst();
  if (!row)
    throw eduError(
      'NOT_FOUND',
      'EDU_RATE_MILESTONE_NOT_FOUND',
      'Milestone not found.',
      'id',
    );
  const userId = asText(row.userId);
  const all = await milestonesOf(q, userId);
  const target = all.find((m) => m.id === id);
  if (!target)
    throw eduError(
      'NOT_FOUND',
      'EDU_RATE_MILESTONE_NOT_FOUND',
      'Milestone not found.',
      'id',
    );
  const own = all.filter((m) => m.vaiTro === target.vaiTro);
  if (own.at(-1)?.id !== id)
    throw refused(
      'EDU_RATE_NOT_LATEST',
      'Only the latest milestone of a role may be removed.',
      'id',
    );
  if (own.length === 1)
    throw refused(
      'EDU_RATE_ONLY_MILESTONE',
      'The only milestone of a role is not removed: add a new one instead.',
      'id',
    );
  await lockPeriod(q, target.ngayApDung.slice(0, 7));
  await assertPeriodOpen(q, target.ngayApDung);
  await q.deleteFrom('eduThuLaoMoc').where('id', '=', id).execute();
  await syncCurrentRates(q, userId, today);
  return target;
}
