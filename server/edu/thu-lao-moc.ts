import type { DatabaseManager } from '@nocobase/db';

import { asText } from './names.js';

/**
 * Pay rates with a day they take effect from (E-05 of `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`).
 *
 * The rate of one session of a coach in a role is the milestone of `eduThuLaoMoc` for that coach and role with the
 * greatest `ngayApDung` not after the day of the session. With no such milestone the profile number is used, as before
 * the table existed (`eduHoSoGv.thuLaoMotBuoi` for a main coach, `thuLaoTroGiang` for an assistant, which may be unset),
 * so a coach with no milestone is paid exactly as before. A month that was closed never reads them: it reads the rates
 * frozen into `eduChamCong`.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

export type RateRole = 'chinh' | 'tro_giang';

/** What a profile says when no milestone applies. */
export interface ProfileRates {
  readonly thuLaoMotBuoi: number;
  readonly thuLaoTroGiang: number | null;
}

export interface Milestone {
  readonly userId: string;
  readonly vaiTro: RateRole;
  readonly ngayApDung: string;
  readonly soTien: number;
}

/** The last day of a `YYYY-MM` month. */
export function lastDayOf(thang: string): string {
  const [year, month] = thang.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

/** Looks up the rate of a coach in a role on a day. */
export interface RateBook {
  rateOn(
    userId: string,
    vaiTro: RateRole,
    ngay: string,
    profile: ProfileRates | undefined,
  ): number | null;
}

const keyOf = (userId: string, vaiTro: RateRole) => `${userId}|${vaiTro}`;

/** A rate book over the milestones given (any order). Pure, so it is tested without a database. */
export function rateBookOf(milestones: readonly Milestone[]): RateBook {
  const byKey = new Map<string, Milestone[]>();
  for (const milestone of milestones) {
    const key = keyOf(milestone.userId, milestone.vaiTro);
    byKey.set(key, [...(byKey.get(key) ?? []), milestone]);
  }
  for (const list of byKey.values())
    list.sort((a, b) => a.ngayApDung.localeCompare(b.ngayApDung));
  return {
    rateOn(userId, vaiTro, ngay, profile) {
      let found: Milestone | undefined;
      for (const milestone of byKey.get(keyOf(userId, vaiTro)) ?? []) {
        if (milestone.ngayApDung > ngay) break;
        found = milestone;
      }
      if (found) return found.soTien;
      if (!profile) return null;
      return vaiTro === 'tro_giang'
        ? profile.thuLaoTroGiang
        : profile.thuLaoMotBuoi;
    },
  };
}

/** The milestones that may apply up to and including `denNgay`, of every coach or of the ones given. */
export async function rateBookUpTo(
  q: Query,
  denNgay: string,
  userIds?: readonly string[],
): Promise<RateBook> {
  if (userIds && userIds.length === 0) return rateBookOf([]);
  const base = q
    .selectFrom('eduThuLaoMoc')
    .select(['userId', 'vaiTro', 'ngayApDung', 'soTien'])
    .where('ngayApDung', '<=', denNgay);
  const rows = await (
    userIds ? base.where('userId', 'in', [...userIds]) : base
  ).execute();
  return rateBookOf(
    rows.map((row) => ({
      userId: asText(row.userId),
      vaiTro: row.vaiTro === 'tro_giang' ? 'tro_giang' : 'chinh',
      ngayApDung: asText(row.ngayApDung).slice(0, 10),
      soTien: Number(row.soTien),
    })),
  );
}

/**
 * The first day a milestone may move pay: the first day of the first pay period (`WORK_START_MONTH` of `cham-cong.ts`),
 * the day the migration dates the first milestones from. Written out here so this module imports nothing of the pay.
 */
export const FIRST_PAID_DAY = '2027-01-01';

/** One stored milestone, as the history of a coach lists it. */
export interface StoredMilestone extends Milestone {
  readonly id: number;
  readonly nguoiGhiId: string | null;
  readonly ghiLuc: string;
}

/** Every milestone of a coach, oldest first within a role. */
export async function milestonesOf(
  q: Query,
  userId: string,
): Promise<StoredMilestone[]> {
  const rows = await q
    .selectFrom('eduThuLaoMoc')
    .select([
      'id',
      'userId',
      'vaiTro',
      'ngayApDung',
      'soTien',
      'nguoiGhiId',
      'ghiLuc',
    ])
    .where('userId', '=', userId)
    .orderBy('vaiTro')
    .orderBy('ngayApDung')
    .execute();
  return rows.map((row) => ({
    id: Number(row.id),
    userId: asText(row.userId),
    vaiTro: row.vaiTro === 'tro_giang' ? 'tro_giang' : 'chinh',
    ngayApDung: asText(row.ngayApDung).slice(0, 10),
    soTien: Number(row.soTien),
    nguoiGhiId: row.nguoiGhiId == null ? null : asText(row.nguoiGhiId),
    ghiLuc: new Date(row.ghiLuc as string | Date).toISOString(),
  }));
}

/**
 * Keeps `eduHoSoGv.thuLaoMotBuoi` / `thuLaoTroGiang` the current rate after the milestones of a coach changed (E-05 PR2):
 * the milestone of the role in force today. The column also prices the days before the first milestone of a role
 * (`rateBookOf`), so it is moved only when that first milestone is on or before `FIRST_PAID_DAY`: then no paid day
 * reads it any more. An assistant role that had no rate and got its first milestone later keeps the empty column, so
 * the assisted sessions before that day stay unpriced as they were. With no milestone in force today (all of them
 * later), the column is left as it is. A milestone dated after today reaches the column at the next change of that
 * coach's milestones; the screens read the current rate from the milestones, never from the column.
 */
export async function syncCurrentRates(
  q: Query,
  userId: string,
  today: string,
): Promise<void> {
  const all = await milestonesOf(q, userId);
  const set: Record<string, number> = {};
  for (const vaiTro of ['chinh', 'tro_giang'] as const) {
    const own = all.filter((m) => m.vaiTro === vaiTro);
    if (own.length === 0 || own[0].ngayApDung > FIRST_PAID_DAY) continue;
    const current = own.filter((m) => m.ngayApDung <= today).at(-1);
    if (!current) continue;
    set[vaiTro === 'chinh' ? 'thuLaoMotBuoi' : 'thuLaoTroGiang'] =
      current.soTien;
  }
  if (Object.keys(set).length === 0) return;
  await q
    .updateTable('eduHoSoGv')
    .set(set)
    .where('userId', '=', userId)
    .execute();
}
