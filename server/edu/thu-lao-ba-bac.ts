import type { DatabaseManager } from '@nocobase/db';

import { coachTimeline } from './moc-lop.js';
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
 *
 * The substitute switch (E-06 PR2, `eduLop.thuLaoDayThayTheoLop`, off for every class unless the owner turns it on): a
 * substitute is the teacher of a session (`eduBuoiHoc.hlvId`) who is not the main coach of its class on that day
 * (`coachTimeline`, E-07). Switch off, the substitute is priced by their own three tiers, exactly as above. Switch on,
 * one more step comes between the class tier and the profile: when the substitute has no rate of their own for the
 * session or the class, the class milestone of the class's main coach in the main role (`chinh`) in force on that day
 * pays the session, at the `lop` tier with `dayThay`. So "the class has a rate for them or for the main role" reads:
 * their own class rate first (as with the switch off), else the main coach's class rate; neither set, their profile.
 * Assistants and second main teachers are never substitutes.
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
  /**
   * The main coach of the class on that day, given only for the teacher line of a substitute in a class whose
   * substitute switch is on (`substitutesOf`): their class rate in the main role pays the substitute (E-06 PR2).
   */
  readonly hlvLop?: string | null;
}

export interface PricedLine {
  /** `null` only at the profile tier, for an assistant with no rate. */
  readonly donGia: number | null;
  readonly bac: PayTier;
  /** Present (true) only when the class paid a substitute at its main coach's class rate (the switch is on). */
  readonly dayThay?: true;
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
  // The class rate of a coach, class and role on a day: the latest milestone not after it, when its amount is set.
  const classRateOn = (
    userId: string,
    lopId: number,
    vaiTro: RateRole,
    ngay: string,
  ): number | null => {
    let found: ClassRate | undefined;
    for (const rate of classes.get(classKey(userId, lopId, vaiTro)) ?? []) {
      if (rate.ngayApDung > ngay) break;
      found = rate;
    }
    return found?.soTien ?? null;
  };
  return {
    priceOf(line, profile) {
      const own = sessions.get(
        sessionKey(line.userId, line.buoiHocId, line.vaiTro),
      );
      if (own !== undefined) return { donGia: own, bac: 'buoi' };
      if (line.lopId !== null) {
        const mine = classRateOn(
          line.userId,
          line.lopId,
          line.vaiTro,
          line.ngay,
        );
        if (mine !== null) return { donGia: mine, bac: 'lop' };
        // The substitute switch is on: the class pays the substitute what it pays its main coach (E-06 PR2).
        if (
          line.vaiTro === 'chinh' &&
          line.hlvLop &&
          line.hlvLop !== line.userId
        ) {
          const main = classRateOn(line.hlvLop, line.lopId, 'chinh', line.ngay);
          if (main !== null) return { donGia: main, bac: 'lop', dayThay: true };
        }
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

export interface SessionOfClass {
  readonly id: number;
  readonly lopId: number | null;
  readonly hlvId: string | null;
  readonly ngay: string;
}

/**
 * The substitutes paid at the class rate (E-06 PR2): for each session given whose class has the substitute switch on
 * and whose teacher is not the main coach of the class on that day (E-07 `coachTimeline`), that main coach, by session
 * id. A session with no teacher, or of a class with no main coach on that day, has no substitute. Every class has the
 * switch off unless the owner turned it on, so this is usually empty and the pay is exactly PR1's.
 */
export async function substitutesOf(
  q: Query,
  sessions: readonly SessionOfClass[],
): Promise<Map<number, string>> {
  const result = new Map<number, string>();
  const lopIds = [
    ...new Set(
      sessions.flatMap((row) => (row.lopId === null ? [] : [row.lopId])),
    ),
  ];
  if (lopIds.length === 0) return result;
  const switched = await q
    .selectFrom('eduLop')
    .select(['id', 'hlvId'])
    .where('id', 'in', lopIds)
    .where('thuLaoDayThayTheoLop', '=', true)
    .execute();
  if (switched.length === 0) return result;
  const currentOf = new Map(switched.map((row) => [Number(row.id), row.hlvId]));
  const timeline = await coachTimeline(q, [...currentOf.keys()]);
  for (const row of sessions) {
    if (row.lopId === null || row.hlvId === null) continue;
    if (!currentOf.has(row.lopId)) continue;
    const main = timeline(
      row.lopId,
      row.ngay.slice(0, 10),
      currentOf.get(row.lopId),
    );
    if (main && main !== row.hlvId) result.set(row.id, main);
  }
  return result;
}

/**
 * The tier book for the sessions given (their ids), up to and including `denNgay`: the session rates of those
 * sessions, the class milestones up to that day, and the profile milestones (E-05), of every coach or of the ones given.
 * A caller that limits the coaches and prices substitutes adds the main coaches of `substitutesOf` to `userIds`.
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
