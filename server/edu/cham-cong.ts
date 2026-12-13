import type { DatabaseManager } from '@nocobase/db';

import { eduError } from '../routes/edu-support.js';
import { asText } from './names.js';
import { PRESENT_STATUSES } from './so-du.js';
import {
  substitutesOf,
  tierBookFor,
  tierOf,
  type PayTier,
} from './thu-lao-ba-bac.js';
import { lastDayOf, rateBookUpTo } from './thu-lao-moc.js';

/**
 * The work and the pay of the coaches for a month (L5-1 and L5-2 of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * The work is not typed in by the coach: it is the sessions taught. A session counts once it was taken (its attendance
 * is `da_diem_danh`), so a postponed or cancelled session counts for nothing, and a make-up session is a session like any
 * other. The main teacher of a session is `eduBuoiHoc.hlvId` (or a second main teacher of `eduBuoiHocGiaoVien`); an
 * assistant is a `tro_giang` row there, paid at their own rate per session (`eduHoSoGv.thuLaoTroGiang`). Manual rows of
 * `eduChamCong` add or take sessions at the rate they were written with. Money is whole dong.
 *
 * The rate of each session is the one in force on its day (E-05, `server/edu/thu-lao-moc.ts`): the latest milestone of
 * `eduThuLaoMoc` not after the day, else the profile number. Every session is a line of its own, so a month whose rate
 * changed on the 16th pays the 1st to the 15th at the old rate and the rest at the new one, and closing it freezes each
 * line with its own rate.
 *
 * Before the profile come two tiers of its own (E-06, `server/edu/thu-lao-ba-bac.ts`): the rate of the session, else the
 * rate of its class, else the profile rate. Each line keeps the tier it was paid at (`bac`), frozen with its rate.
 *
 * The bonus (L5-2) belongs to the teacher of the session only: "from N students present, add X dong for that session",
 * the highest step reached, from the table in force for the month. An assistant and a second main teacher get none.
 *
 * An open month is worked out from the sessions now. A closed month (a row of `eduKyLuong` that was not reopened) is
 * read from the lines frozen into `eduChamCong` when it was closed (`nguon = tu_dong`), so it does not move.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

/** The first month the pay periods run from; the work of December is worked out as before, from the Lark data. */
export const WORK_START_MONTH = '2027-01';

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/u;

/** The reasons a manual row may have (decision of the plan: chosen from a list, never free text alone). */
export const MANUAL_REASONS = [
  'quen_cham',
  'giao_vien_nuoc_ngoai',
  'doi_soat',
  'khac',
] as const;
export type ManualReason = (typeof MANUAL_REASONS)[number];

export const ROLES = ['chinh', 'tro_giang'] as const;
export type WorkRole = (typeof ROLES)[number];

/** Work outside lessons that is paid on top (V-24). "Other" needs a note. */
export const EXTRA_KINDS = ['dan_giai', 'trong_tai', 'khac'] as const;
export type ExtraKind = (typeof EXTRA_KINDS)[number];
export const MAX_EXTRA_AMOUNT = 100_000_000;

export interface ExtraRow {
  readonly id: number;
  readonly userId: string;
  readonly loai: string;
  readonly soTien: number;
  readonly ghiChu: string | null;
  /** On a reversing row: the id of the row it reverses. */
  readonly daoNguocId: number | null;
  readonly createdAt: string;
}

/** The most sessions a manual row may add or take at once. */
export const MAX_MANUAL_SESSIONS = 31;

export interface CoachWork {
  readonly userId: string;
  readonly ten: string;
  readonly soBuoiChinh: number;
  readonly soBuoiTroGiang: number;
  readonly chinhTayChinh: number;
  readonly chinhTayTroGiang: number;
  /** The rate in force on the last day of the month (a month may pay some sessions at an earlier rate, E-05). */
  readonly donGiaChinh: number;
  /** `null` when no rate was set for the assistant: the sessions are counted and not priced. Last day of the month too. */
  readonly donGiaTroGiang: number | null;
  readonly tienChinh: number;
  readonly tienTroGiang: number;
  /** Money of the manual rows, at the rate of each row (it may be negative). */
  readonly tienChinhTay: number;
  /** The headcount bonus of the sessions this coach taught as the teacher of the session. */
  readonly thuong: number;
  /** Pay for work outside lessons (V-24). */
  readonly khoanThem: number;
  readonly tong: number;
}

export interface ManualRow {
  readonly id: number;
  readonly userId: string;
  readonly soBuoi: number;
  readonly vaiTro: string;
  readonly donGia: number;
  readonly lyDo: string;
  /** On a reversing row: the id of the row it reverses. */
  readonly daoNguocId: number | null;
  readonly ghiChu: string | null;
  readonly nguoiGhiId: string;
  readonly createdAt: string;
}

export interface MonthWork {
  readonly thang: string;
  /** True for a month before the pay periods start: shown for reference, worked out from Lark data elsewhere. */
  readonly truocKyLuong: boolean;
  /** True when the month was closed: its lines are the frozen ones. */
  readonly daKhoa: boolean;
  readonly rows: readonly CoachWork[];
  readonly chinhTay: readonly ManualRow[];
  readonly khoanThem: readonly ExtraRow[];
  readonly tong: number;
}

/** One session of one coach, with the rate and the bonus it is paid at. */
export interface WorkLine {
  readonly buoiHocId: number;
  readonly userId: string;
  readonly vaiTro: WorkRole;
  readonly soCoMat: number | null;
  readonly donGia: number;
  readonly thuong: number;
  /** The tier the rate came from (E-06): the session, the class or the profile. */
  readonly bac: PayTier;
  /** Present only on a substitute's line paid at the main coach's class rate (the class's switch is on, E-06 PR2). */
  readonly dayThay?: true;
}

export interface BonusStep {
  readonly tuHocVien: number;
  readonly tienMotBuoi: number;
}

const bump = (map: Map<string, number>, key: string, by = 1): void => {
  map.set(key, (map.get(key) ?? 0) + by);
};

const isoDate = (value: unknown): string =>
  value instanceof Date ? value.toISOString() : asText(value);

/** The bonus table in force for a month: the set with the latest `tuThang` not after it, steps from low to high. */
export async function bonusStepsOf(
  q: Query,
  thang: string,
): Promise<readonly BonusStep[]> {
  const rows = await q
    .selectFrom('eduBacThuong')
    .select(['tuThang', 'tuHocVien', 'tienMotBuoi'])
    .where('tuThang', '<=', thang)
    .execute();
  if (rows.length === 0) return [];
  const latest = rows.reduce(
    (best, row) => (asText(row.tuThang) > best ? asText(row.tuThang) : best),
    '',
  );
  return rows
    .filter((row) => asText(row.tuThang) === latest)
    .map((row) => ({
      tuHocVien: Number(row.tuHocVien),
      tienMotBuoi: Number(row.tienMotBuoi),
    }))
    .sort((a, b) => a.tuHocVien - b.tuHocVien);
}

/** The bonus of a session with `present` students: the highest step reached, 0 below the first. */
export function bonusFor(steps: readonly BonusStep[], present: number): number {
  let bonus = 0;
  for (const step of steps)
    if (present >= step.tuHocVien) bonus = step.tienMotBuoi;
  return bonus;
}

/**
 * Takes the lock on the row of a period for the rest of the transaction (a write that changes nothing), so that paying,
 * reopening and closing again of one month run one after the other. Nothing to lock before the month was first closed.
 */
export async function lockPeriod(q: Query, thang: string): Promise<void> {
  await q
    .updateTable('eduKyLuong')
    .set({ thang })
    .where('thang', '=', thang)
    .execute();
}

/** Whether the month is closed: it has a row that was not reopened. */
export async function closedPeriodOf(
  q: Query,
  thang: string,
): Promise<{ id: number; tongTien: number } | undefined> {
  const row = await q
    .selectFrom('eduKyLuong')
    .select(['id', 'tongTien'])
    .where('thang', '=', thang)
    .where('moLuc', 'is', null)
    .executeTakeFirst();
  return row
    ? { id: Number(row.id), tongTien: Number(row.tongTien) }
    : undefined;
}

interface Profile {
  readonly userId: string;
  readonly ten: string;
  readonly thuLaoMotBuoi: number;
  readonly thuLaoTroGiang: number | null;
}

async function profilesOf(
  q: Query,
  onlyUserId?: string,
): Promise<readonly Profile[]> {
  const profileQuery = q
    .selectFrom('eduHoSoGv')
    .select(['userId', 'tenVietTat', 'thuLaoMotBuoi', 'thuLaoTroGiang'])
    .orderBy('id');
  const profiles = await (
    onlyUserId ? profileQuery.where('userId', '=', onlyUserId) : profileQuery
  ).execute();
  const ids = profiles.map((p) => asText(p.userId));
  const users = ids.length
    ? await q
        .selectFrom('user')
        .select(['id', 'name'])
        .where('id', 'in', ids)
        .execute()
    : [];
  const names = new Map(users.map((u) => [asText(u.id), asText(u.name)]));
  return profiles.map((p) => ({
    userId: asText(p.userId),
    ten: asText(p.tenVietTat) || (names.get(asText(p.userId)) ?? ''),
    thuLaoMotBuoi: Number(p.thuLaoMotBuoi),
    thuLaoTroGiang: p.thuLaoTroGiang == null ? null : Number(p.thuLaoTroGiang),
  }));
}

/**
 * The sessions of the month taken so far, one line per coach per session, each priced at the rate in force on the day
 * of the session (a milestone, else the profile) and the bonus table of the month.
 */
export async function liveLinesOf(
  q: Query,
  thang: string,
  profiles: readonly Profile[],
): Promise<readonly WorkLine[]> {
  const sessions = await q
    .selectFrom('eduBuoiHoc')
    .select(['id', 'lopId', 'hlvId', 'ngay'])
    .where('ngay', 'like', `${thang}-%`)
    .where('trangThai', '=', 'da_diem_danh')
    .execute();
  const ids = sessions.map((row) => Number(row.id));
  // Students who sat in each session: the headcount of the bonus.
  const present = new Map<number, number>();
  if (ids.length > 0) {
    const marks = await q
      .selectFrom('eduDiemDanh')
      .select(['buoiHocId', 'trangThai'])
      .where('buoiHocId', 'in', ids)
      .execute();
    for (const mark of marks)
      if (
        (PRESENT_STATUSES as readonly string[]).includes(asText(mark.trangThai))
      )
        present.set(
          Number(mark.buoiHocId),
          (present.get(Number(mark.buoiHocId)) ?? 0) + 1,
        );
  }
  const steps = await bonusStepsOf(q, thang);
  const rateOf = new Map(profiles.map((p) => [p.userId, p]));
  // The session, else the class, else the profile in force on the day (E-06 over E-05).
  const book = await tierBookFor(q, ids, lastDayOf(thang));
  // A substitute in a class whose switch is on may be paid the class rate of its main coach (E-06 PR2).
  const substitutes = await substitutesOf(
    q,
    sessions.map((row) => ({
      id: Number(row.id),
      lopId: row.lopId == null ? null : Number(row.lopId),
      hlvId: row.hlvId == null ? null : asText(row.hlvId),
      ngay: asText(row.ngay),
    })),
  );
  const dayOf = new Map(
    sessions.map((row) => [Number(row.id), asText(row.ngay).slice(0, 10)]),
  );
  const classOf = new Map(
    sessions.map((row) => [
      Number(row.id),
      row.lopId == null ? null : Number(row.lopId),
    ]),
  );
  const rate = (
    userId: string,
    vaiTro: WorkRole,
    buoiHocId: number,
    profile: Profile,
    hlvLop?: string,
  ): { donGia: number; bac: PayTier; dayThay?: true } => {
    const priced = book.priceOf(
      {
        userId,
        vaiTro,
        buoiHocId,
        lopId: classOf.get(buoiHocId) ?? null,
        ngay: dayOf.get(buoiHocId) ?? '',
        hlvLop,
      },
      profile,
    );
    return {
      donGia: priced.donGia ?? 0,
      bac: priced.bac,
      ...(priced.dayThay ? { dayThay: true as const } : {}),
    };
  };
  const lines: WorkLine[] = [];
  const teacherOf = new Map<number, string>();
  for (const row of sessions) {
    if (row.hlvId == null) continue;
    const userId = asText(row.hlvId);
    const buoiHocId = Number(row.id);
    teacherOf.set(buoiHocId, userId);
    const profile = rateOf.get(userId);
    if (!profile) continue;
    const soCoMat = present.get(buoiHocId) ?? 0;
    lines.push({
      buoiHocId,
      userId,
      vaiTro: 'chinh',
      soCoMat,
      ...rate(userId, 'chinh', buoiHocId, profile, substitutes.get(buoiHocId)),
      thuong: bonusFor(steps, soCoMat),
    });
  }
  const takenIds = new Set(ids);
  const others = await q
    .selectFrom('eduBuoiHocGiaoVien')
    .select(['buoiHocId', 'userId', 'vaiTro'])
    .where('ngay', 'like', `${thang}-%`)
    .execute();
  for (const row of others) {
    const buoiHocId = Number(row.buoiHocId);
    if (!takenIds.has(buoiHocId)) continue;
    const userId = asText(row.userId);
    const profile = rateOf.get(userId);
    if (!profile) continue;
    if (row.vaiTro === 'tro_giang') {
      lines.push({
        buoiHocId,
        userId,
        vaiTro: 'tro_giang',
        soCoMat: null,
        ...rate(userId, 'tro_giang', buoiHocId, profile),
        thuong: 0,
      });
      // A second main teacher of the same session is paid as a main teacher (once, never the teacher twice), no bonus.
    } else if (row.vaiTro === 'chinh' && teacherOf.get(buoiHocId) !== userId) {
      lines.push({
        buoiHocId,
        userId,
        vaiTro: 'chinh',
        soCoMat: null,
        ...rate(userId, 'chinh', buoiHocId, profile),
        thuong: 0,
      });
    }
  }
  return lines;
}

/** The lines frozen when the month was closed. */
async function frozenLinesOf(
  q: Query,
  thang: string,
): Promise<readonly WorkLine[]> {
  const rows = await q
    .selectFrom('eduChamCong')
    .select([
      'buoiHocId',
      'userId',
      'vaiTro',
      'donGia',
      'soCoMat',
      'thuong',
      'bac',
      'dayThay',
    ])
    .where('thang', '=', thang)
    .where('nguon', '=', 'tu_dong')
    .execute();
  return rows.map((row) => ({
    buoiHocId: Number(row.buoiHocId),
    userId: asText(row.userId),
    vaiTro: row.vaiTro === 'tro_giang' ? 'tro_giang' : 'chinh',
    soCoMat: row.soCoMat == null ? null : Number(row.soCoMat),
    donGia: Number(row.donGia),
    thuong: Number(row.thuong ?? 0),
    bac: tierOf(row.bac),
    ...(row.dayThay === true || Number(row.dayThay) === 1
      ? { dayThay: true as const }
      : {}),
  }));
}

/** The lines to freeze when a month is closed: what an open month would be paid now, each at the rate of its day. */
export async function linesToFreeze(
  q: Query,
  thang: string,
): Promise<readonly WorkLine[]> {
  return liveLinesOf(q, thang, await profilesOf(q));
}

/** The lines the pay of a month is worked out from: the frozen ones once closed, the sessions taken so far before. */
async function linesOfMonth(
  q: Query,
  thang: string,
  closed: boolean,
): Promise<readonly WorkLine[]> {
  return closed
    ? frozenLinesOf(q, thang)
    : liveLinesOf(q, thang, await profilesOf(q));
}

export interface MyLesson {
  readonly buoiHocId: number;
  readonly ngay: string;
  readonly gioBatDau: string;
  readonly lop: string;
  readonly vaiTro: WorkRole;
}

/** The sessions of one coach that count in a month, from the same lines as the pay, with no money in them (V-08). */
export async function myLessonsOfMonth(
  q: Query,
  thang: string,
  userId: string,
): Promise<readonly MyLesson[]> {
  const closed = await closedPeriodOf(q, thang);
  const lines = (await linesOfMonth(q, thang, closed !== undefined)).filter(
    (line) => line.userId === userId,
  );
  if (lines.length === 0) return [];
  const sessions = await q
    .selectFrom('eduBuoiHoc')
    .select(['id', 'lopId', 'ngay', 'gioBatDau'])
    .where('id', 'in', [...new Set(lines.map((line) => line.buoiHocId))])
    .execute();
  const classes = await q
    .selectFrom('eduLop')
    .select(['id', 'ten'])
    .where('id', 'in', [...new Set(sessions.map((row) => Number(row.lopId)))])
    .execute();
  const nameOf = new Map(
    classes.map((row) => [Number(row.id), asText(row.ten)]),
  );
  const sessionOf = new Map(sessions.map((row) => [Number(row.id), row]));
  return lines
    .map((line) => {
      const session = sessionOf.get(line.buoiHocId);
      return {
        buoiHocId: line.buoiHocId,
        ngay: asText(session?.ngay).slice(0, 10),
        gioBatDau: asText(session?.gioBatDau),
        lop: nameOf.get(Number(session?.lopId)) ?? '',
        vaiTro: line.vaiTro,
      };
    })
    .sort((a, b) =>
      `${a.ngay} ${a.gioBatDau}`.localeCompare(`${b.ngay} ${b.gioBatDau}`),
    );
}

export interface PayLine extends MyLesson {
  readonly lopId: number | null;
  readonly donGia: number;
  readonly bac: PayTier;
  /** True when a substitute was paid the main coach's class rate (the class's switch is on, E-06 PR2). */
  readonly dayThay: boolean;
  /** The rate of this session written for the coach and role (E-06), with its reason; `null` when none. */
  readonly mucBuoi: { readonly soTien: number; readonly lyDo: string } | null;
}

/**
 * The lines of one coach in a month with the rate and the tier each is paid at (E-06): the frozen ones once the month
 * is closed, the sessions taken so far before. Only for who may read the pay (`edu.luong`), never for a coach.
 */
export async function payLinesOfMonth(
  q: Query,
  thang: string,
  userId: string,
): Promise<{ daKhoa: boolean; lines: readonly PayLine[] }> {
  const closed = await closedPeriodOf(q, thang);
  const lines = (await linesOfMonth(q, thang, closed !== undefined)).filter(
    (line) => line.userId === userId,
  );
  if (lines.length === 0) return { daKhoa: closed !== undefined, lines: [] };
  const ids = [...new Set(lines.map((line) => line.buoiHocId))];
  const sessions = await q
    .selectFrom('eduBuoiHoc')
    .select(['id', 'lopId', 'ngay', 'gioBatDau'])
    .where('id', 'in', ids)
    .execute();
  const lopIds = [
    ...new Set(
      sessions.flatMap((row) => (row.lopId == null ? [] : [Number(row.lopId)])),
    ),
  ];
  const classes = lopIds.length
    ? await q
        .selectFrom('eduLop')
        .select(['id', 'ten'])
        .where('id', 'in', lopIds)
        .execute()
    : [];
  const own = await q
    .selectFrom('eduThuLaoBuoi')
    .select(['buoiHocId', 'vaiTro', 'soTien', 'lyDo'])
    .where('userId', '=', userId)
    .where('buoiHocId', 'in', ids)
    .execute();
  const ownOf = new Map(
    own.map((row) => [
      `${Number(row.buoiHocId)}|${asText(row.vaiTro)}`,
      { soTien: Number(row.soTien), lyDo: asText(row.lyDo) },
    ]),
  );
  const nameOf = new Map(
    classes.map((row) => [Number(row.id), asText(row.ten)]),
  );
  const sessionOf = new Map(sessions.map((row) => [Number(row.id), row]));
  return {
    daKhoa: closed !== undefined,
    lines: lines
      .map((line) => {
        const session = sessionOf.get(line.buoiHocId);
        const lopId = session?.lopId == null ? null : Number(session.lopId);
        return {
          buoiHocId: line.buoiHocId,
          ngay: asText(session?.ngay).slice(0, 10),
          gioBatDau: asText(session?.gioBatDau),
          lopId,
          lop: lopId === null ? '' : (nameOf.get(lopId) ?? ''),
          vaiTro: line.vaiTro,
          donGia: line.donGia,
          bac: line.bac,
          dayThay: line.dayThay === true,
          mucBuoi: ownOf.get(`${line.buoiHocId}|${line.vaiTro}`) ?? null,
        };
      })
      .sort((a, b) =>
        `${a.ngay} ${a.gioBatDau}`.localeCompare(`${b.ngay} ${b.gioBatDau}`),
      ),
  };
}

/** The work of a month for every coach with a profile, or for one coach (`onlyUserId`). */
export async function workOfMonth(
  q: Query,
  thang: string,
  onlyUserId?: string,
): Promise<MonthWork> {
  const profiles = await profilesOf(q, onlyUserId);
  const closed = await closedPeriodOf(q, thang);
  const allLines = await linesOfMonth(q, thang, closed !== undefined);
  const wanted = new Set(profiles.map((p) => p.userId));
  const lines = allLines.filter((line) => wanted.has(line.userId));
  const mainCount = new Map<string, number>();
  const assistCount = new Map<string, number>();
  const mainMoney = new Map<string, number>();
  const assistMoney = new Map<string, number>();
  const bonus = new Map<string, number>();
  for (const line of lines) {
    if (line.vaiTro === 'tro_giang') {
      bump(assistCount, line.userId);
      bump(assistMoney, line.userId, line.donGia);
    } else {
      bump(mainCount, line.userId);
      bump(mainMoney, line.userId, line.donGia);
      bump(bonus, line.userId, line.thuong);
    }
  }
  const manualQuery = q
    .selectFrom('eduChamCong')
    .select([
      'id',
      'userId',
      'soBuoi',
      'vaiTro',
      'donGia',
      'lyDo',
      'daoNguocId',
      'ghiChu',
      'nguoiGhiId',
      'createdAt',
    ])
    .where('thang', '=', thang)
    .where('nguon', '=', 'chinh_tay')
    .orderBy('id');
  const manual = await (
    onlyUserId ? manualQuery.where('userId', '=', onlyUserId) : manualQuery
  ).execute();
  const manualSessions = new Map<string, number>();
  const manualAssistant = new Map<string, number>();
  const manualMoney = new Map<string, number>();
  for (const row of manual) {
    const userId = asText(row.userId);
    const soBuoi = Number(row.soBuoi);
    bump(
      row.vaiTro === 'tro_giang' ? manualAssistant : manualSessions,
      userId,
      soBuoi,
    );
    bump(manualMoney, userId, soBuoi * Number(row.donGia));
  }
  // Added only while the month is open, so a closed month reads the same rows it was closed with.
  const extraQuery = q
    .selectFrom('eduKhoanLuong')
    .select([
      'id',
      'userId',
      'loai',
      'soTien',
      'ghiChu',
      'daoNguocId',
      'createdAt',
    ])
    .where('thang', '=', thang)
    .orderBy('id');
  const extras = await (
    onlyUserId ? extraQuery.where('userId', '=', onlyUserId) : extraQuery
  ).execute();
  const extraMoney = new Map<string, number>();
  for (const row of extras)
    bump(extraMoney, asText(row.userId), Number(row.soTien));
  const monthEnd = lastDayOf(thang);
  const book = await rateBookUpTo(
    q,
    monthEnd,
    profiles.map((p) => p.userId),
  );
  const rows: CoachWork[] = profiles.map((p) => {
    const tienChinh = mainMoney.get(p.userId) ?? 0;
    const tienTroGiang = assistMoney.get(p.userId) ?? 0;
    const tienChinhTay = manualMoney.get(p.userId) ?? 0;
    const thuong = bonus.get(p.userId) ?? 0;
    const khoanThem = extraMoney.get(p.userId) ?? 0;
    return {
      userId: p.userId,
      ten: p.ten,
      soBuoiChinh: mainCount.get(p.userId) ?? 0,
      soBuoiTroGiang: assistCount.get(p.userId) ?? 0,
      chinhTayChinh: manualSessions.get(p.userId) ?? 0,
      chinhTayTroGiang: manualAssistant.get(p.userId) ?? 0,
      donGiaChinh: book.rateOn(p.userId, 'chinh', monthEnd, p) ?? 0,
      donGiaTroGiang: book.rateOn(p.userId, 'tro_giang', monthEnd, p),
      tienChinh,
      tienTroGiang,
      tienChinhTay,
      thuong,
      khoanThem,
      tong: tienChinh + tienTroGiang + tienChinhTay + thuong + khoanThem,
    };
  });
  return {
    thang,
    truocKyLuong: thang < WORK_START_MONTH,
    daKhoa: closed !== undefined,
    rows,
    chinhTay: manual.map((row) => ({
      id: Number(row.id),
      userId: asText(row.userId),
      soBuoi: Number(row.soBuoi),
      vaiTro: asText(row.vaiTro),
      donGia: Number(row.donGia),
      lyDo: asText(row.lyDo),
      daoNguocId: row.daoNguocId == null ? null : Number(row.daoNguocId),
      ghiChu: row.ghiChu == null ? null : asText(row.ghiChu),
      nguoiGhiId: asText(row.nguoiGhiId),
      createdAt: isoDate(row.createdAt),
    })),
    khoanThem: extras.map((row) => ({
      id: Number(row.id),
      userId: asText(row.userId),
      loai: asText(row.loai),
      soTien: Number(row.soTien),
      ghiChu: row.ghiChu == null ? null : asText(row.ghiChu),
      daoNguocId: row.daoNguocId == null ? null : Number(row.daoNguocId),
      createdAt: isoDate(row.createdAt),
    })),
    tong: rows.reduce((sum, row) => sum + row.tong, 0),
  };
}

/**
 * Refuses a change to the work or the attendance of a closed month: `dateOrMonth` is a day (`YYYY-MM-DD`) or a month
 * (`YYYY-MM`). Every write that moves what a coach is paid for goes through here.
 */
export async function assertPeriodOpen(
  q: Query,
  dateOrMonth: string,
): Promise<void> {
  if ((await closedPeriodOf(q, dateOrMonth.slice(0, 7))) !== undefined)
    throw eduError(
      'FAILED_PRECONDITION',
      'EDU_PAY_PERIOD_LOCKED',
      'The pay period of this month is closed.',
    );
}
