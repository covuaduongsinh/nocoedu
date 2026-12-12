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
