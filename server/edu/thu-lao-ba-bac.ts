import type { DatabaseManager } from '@nocobase/db';

import { asText } from './names.js';
import {
  rateBookUpTo,
  type ProfileRates,
  type RateBook,
  type RateRole,
} from './thu-lao-moc.js';

/**
 * Pay of a class and of a session at its own rate (E-06 PR1 of `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`).
 *
 * The rate of one session of a coach in a role is chosen in three tiers, the first one set wins:
 *
 * 1. `buoi`: the rate of that coach for that session and role (`eduThuLaoBuoi`);
 * 2. `lop`: the class milestone of `eduThuLaoLop` for that coach, the class of the session and the role, with the greatest
 *    `ngayApDung` not after the day of the session, when its amount is set (an empty amount ends the class rate);
 * 3. `hoSo`: the profile rate in force on the day (E-05, `thu-lao-moc.ts`), which may be unset for an assistant.
 *
 * Empty means not set and falls to the next tier; 0 is a rate and pays 0. With no class or session rate every line is
 * the profile tier, so the pay is exactly what E-05 worked out. A closed month never reads these tables: it reads the
 * rate and the tier frozen into `eduChamCong`.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

export const PAY_TIERS = ['buoi', 'lop', 'hoSo'] as const;
export type PayTier = (typeof PAY_TIERS)[number];

/** A tier read back from a frozen line: an empty one was frozen before tiers existed, so it is the profile. */
export const tierOf = (value: unknown): PayTier =>
  value === 'buoi' || value === 'lop' ? value : 'hoSo';

export interface ClassRate {
  readonly userId: string;
  readonly lopId: number;
  readonly vaiTro: RateRole;
  readonly ngayApDung: string;
  /** `null` ends the class rate from that day. */
  readonly soTien: number | null;
}

export interface SessionRate {
  readonly userId: string;
  readonly buoiHocId: number;
  readonly vaiTro: RateRole;
  readonly soTien: number;
}

/** One line to price: a coach in a role on a session of a class, on a day. */
export interface LineKey {
  readonly userId: string;
  readonly vaiTro: RateRole;
  readonly buoiHocId: number;
  readonly lopId: number | null;
  readonly ngay: string;
}

export interface PricedLine {
  /** `null` only at the profile tier, for an assistant with no rate. */
  readonly donGia: number | null;
  readonly bac: PayTier;
}

export interface TierBook {
  priceOf(line: LineKey, profile: ProfileRates | undefined): PricedLine;
}

const classKey = (userId: string, lopId: number, vaiTro: RateRole) =>
  `${userId}|${lopId}|${vaiTro}`;
const sessionKey = (userId: string, buoiHocId: number, vaiTro: RateRole) =>
  `${userId}|${buoiHocId}|${vaiTro}`;

/** A tier book over the rates given (any order). Pure, so it is tested without a database. */
export function tierBookOf(
  profileBook: RateBook,
  classRates: readonly ClassRate[],
  sessionRates: readonly SessionRate[],
): TierBook {
  const sessions = new Map(
    sessionRates.map((rate) => [
      sessionKey(rate.userId, rate.buoiHocId, rate.vaiTro),
      rate.soTien,
    ]),
  );
  const classes = new Map<string, ClassRate[]>();
  for (const rate of classRates) {
    const key = classKey(rate.userId, rate.lopId, rate.vaiTro);
    classes.set(key, [...(classes.get(key) ?? []), rate]);
  }
  for (const list of classes.values())
    list.sort((a, b) => a.ngayApDung.localeCompare(b.ngayApDung));
  return {
    priceOf(line, profile) {
      const own = sessions.get(
        sessionKey(line.userId, line.buoiHocId, line.vaiTro),
      );
      if (own !== undefined) return { donGia: own, bac: 'buoi' };
      if (line.lopId !== null) {
        let found: ClassRate | undefined;
        for (const rate of classes.get(
          classKey(line.userId, line.lopId, line.vaiTro),
        ) ?? []) {
          if (rate.ngayApDung > line.ngay) break;
          found = rate;
        }
        if (found && found.soTien !== null)
          return { donGia: found.soTien, bac: 'lop' };
      }
      return {
        donGia: profileBook.rateOn(
          line.userId,
          line.vaiTro,
          line.ngay,
          profile,
        ),
        bac: 'hoSo',
      };
    },
  };
}

const roleOf = (value: unknown): RateRole =>
  value === 'tro_giang' ? 'tro_giang' : 'chinh';

/**
 * The tier book for the sessions given (their ids), up to and including `denNgay`: the session rates of those
 * sessions, the class milestones up to that day, and the profile milestones (E-05), of every coach or of the ones given.
 */
export async function tierBookFor(
  q: Query,
  buoiHocIds: readonly number[],
  denNgay: string,
  userIds?: readonly string[],
): Promise<TierBook> {
  const profileBook = await rateBookUpTo(q, denNgay, userIds);
  if (userIds && userIds.length === 0) return tierBookOf(profileBook, [], []);
  const classQuery = q
    .selectFrom('eduThuLaoLop')
    .select(['userId', 'lopId', 'vaiTro', 'ngayApDung', 'soTien'])
    .where('ngayApDung', '<=', denNgay);
  const classRows = await (
    userIds ? classQuery.where('userId', 'in', [...userIds]) : classQuery
  ).execute();
  const sessionRows = buoiHocIds.length
    ? await q
        .selectFrom('eduThuLaoBuoi')
        .select(['userId', 'buoiHocId', 'vaiTro', 'soTien'])
        .where('buoiHocId', 'in', [...new Set(buoiHocIds)])
        .execute()
    : [];
  return tierBookOf(
    profileBook,
    classRows.map((row) => ({
      userId: asText(row.userId),
      lopId: Number(row.lopId),
      vaiTro: roleOf(row.vaiTro),
      ngayApDung: asText(row.ngayApDung).slice(0, 10),
      soTien: row.soTien == null ? null : Number(row.soTien),
    })),
    sessionRows.map((row) => ({
      userId: asText(row.userId),
      buoiHocId: Number(row.buoiHocId),
      vaiTro: roleOf(row.vaiTro),
      soTien: Number(row.soTien),
    })),
  );
}
