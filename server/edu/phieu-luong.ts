import type { DatabaseManager } from '@nocobase/db';

import {
  linesToFreeze,
  workOfMonth,
  type CoachWork,
  type MonthWork,
  type WorkLine,
  type WorkRole,
} from './cham-cong.js';
import { docSo, docSoTien } from './doc-so-tien.js';
import { coachTimeline } from './moc-lop.js';
import { asText } from './names.js';
import { tierOf, type PayTier } from './thu-lao-ba-bac.js';

/**
 * The pay of a coach explained as a sentence, and the payslip (E-08 of
 * `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`). Display only: no number here is new, every one is the one the
 * pay table already shows (`workOfMonth`), broken down.
 *
 * The sentence of the sessions reads, term by term, from the session data and not from the pay lines:
 *
 *   sessions of the classes the coach is in charge of on the day of each session (E-07 milestones, `coachTimeline`)
 *   − postponed or cancelled − not taken yet − taken by somebody else − taken with nobody written down
 *   + taken by the coach in a class of somebody else (a substitute) + second main teacher + assistant
 *   = sessions counted (the pay lines of the coach: live for an open month, frozen for a closed one).
 *
 * A term of 0 is left out. Nothing is guessed: a session is only ever put under the term its own rows say. Because the
 * terms are counted apart from the lines, the two can differ (a closed month whose sessions were changed afterwards, a
 * bug): then the sentence is not shown at all and `khop` is false, the flag "cần kiểm" for the administrator.
 *
 * The money part groups the lines by role, rate and tier (E-06), then adds the headcount bonus, the manual rows and the
 * pay outside lessons; it must give the total of the pay table, or the same flag goes up.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

/** The terms of the sentence, in the order they are written. */
export const TERM_KINDS = [
  'lichLop',
  'hoanHuy',
  'chuaDiemDanh',
  'giaoNguoiKhac',
  'khongNguoiDay',
  'dayThay',
  'dongDay',
  'troGiang',
] as const;
export type TermKind = (typeof TERM_KINDS)[number];

/** Whether a term adds sessions (+1) or takes them away (−1). */
export const TERM_SIGN: Readonly<Record<TermKind, 1 | -1>> = {
  lichLop: 1,
  hoanHuy: -1,
  chuaDiemDanh: -1,
  giaoNguoiKhac: -1,
  khongNguoiDay: -1,
  dayThay: 1,
  dongDay: 1,
  troGiang: 1,
};

export interface Term {
  readonly loai: TermKind;
  readonly soBuoi: number;
}

export interface MoneyGroup {
  readonly vaiTro: WorkRole;
  readonly soBuoi: number;
  readonly donGia: number;
  readonly bac: PayTier;
  readonly thanhTien: number;
}

export interface ManualGroup {
  readonly vaiTro: WorkRole;
  readonly soBuoi: number;
  readonly donGia: number;
  readonly thanhTien: number;
}

export interface PayExplanation {
  /** False: the terms do not add up to the sessions counted, or the money not to the total. Nothing is shown then. */
  readonly khop: boolean;
  /** The terms that are not 0, in order; empty when `khop` is false. */
  readonly ve: readonly Term[];
  readonly soBuoiTinhCong: number;
  /** Lines grouped by role, rate and tier; empty when `khop` is false. */
  readonly tien: readonly MoneyGroup[];
  readonly chinhTay: readonly ManualGroup[];
  readonly thuong: number;
  readonly khoanThem: number;
  readonly tong: number;
}

/** The sum of the terms with their signs. */
export const sumOfTerms = (terms: Partial<Record<TermKind, number>>): number =>
  TERM_KINDS.reduce(
    (sum, kind) => sum + TERM_SIGN[kind] * (terms[kind] ?? 0),
    0,
  );

const ROLE_ORDER: Readonly<Record<WorkRole, number>> = {
  chinh: 0,
  tro_giang: 1,
};
const TIER_ORDER: Readonly<Record<PayTier, number>> = {
  buoi: 0,
  lop: 1,
  hoSo: 2,
};

/** Groups the lines of one coach by role, rate and tier. */
export function moneyGroupsOf(
  lines: readonly Pick<WorkLine, 'vaiTro' | 'donGia' | 'bac'>[],
): readonly MoneyGroup[] {
  const groups = new Map<
    string,
    { vaiTro: WorkRole; donGia: number; bac: PayTier; soBuoi: number }
  >();
  for (const line of lines) {
    const key = `${line.vaiTro}|${line.donGia}|${line.bac}`;
    const group = groups.get(key);
    if (group) group.soBuoi += 1;
    else
      groups.set(key, {
        vaiTro: line.vaiTro,
        donGia: line.donGia,
        bac: line.bac,
        soBuoi: 1,
      });
  }
  return [...groups.values()]
    .map((group) => ({ ...group, thanhTien: group.soBuoi * group.donGia }))
    .sort(
      (a, b) =>
        ROLE_ORDER[a.vaiTro] - ROLE_ORDER[b.vaiTro] ||
        TIER_ORDER[a.bac] - TIER_ORDER[b.bac] ||
        b.donGia - a.donGia,
    );
}

/**
 * The explanation of one coach from its parts (pure). `terms` are counted from the sessions, `lines` are the pay lines
 * of the coach, `row` the line of the pay table and `manual` the manual rows of the coach.
 */
export function explainCoach(input: {
  readonly terms: Partial<Record<TermKind, number>>;
  readonly lines: readonly Pick<WorkLine, 'vaiTro' | 'donGia' | 'bac'>[];
  readonly row: Pick<CoachWork, 'thuong' | 'khoanThem' | 'tong'>;
  readonly manual: readonly {
    readonly vaiTro: string;
    readonly soBuoi: number;
    readonly donGia: number;
  }[];
}): PayExplanation {
  const soBuoiTinhCong = input.lines.length;
  const tien = moneyGroupsOf(input.lines);
  const chinhTay = input.manual.map((row): ManualGroup => ({
    vaiTro: row.vaiTro === 'tro_giang' ? 'tro_giang' : 'chinh',
    soBuoi: row.soBuoi,
    donGia: row.donGia,
    thanhTien: row.soBuoi * row.donGia,
  }));
  const money =
    tien.reduce((sum, group) => sum + group.thanhTien, 0) +
    chinhTay.reduce((sum, row) => sum + row.thanhTien, 0) +
    input.row.thuong +
    input.row.khoanThem;
  const khop =
    sumOfTerms(input.terms) === soBuoiTinhCong && money === input.row.tong;
  return {
    khop,
    ve: khop
      ? TERM_KINDS.flatMap((loai) => {
          const soBuoi = input.terms[loai] ?? 0;
          return soBuoi === 0 ? [] : [{ loai, soBuoi }];
        })
      : [],
    soBuoiTinhCong,
    tien: khop ? tien : [],
    chinhTay: khop ? chinhTay : [],
    thuong: input.row.thuong,
    khoanThem: input.row.khoanThem,
    tong: input.row.tong,
  };
}

/** The lines frozen into `eduChamCong` when the month was closed (the same read as the pay, `cham-cong.ts`). */
async function frozenLines(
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
  }));
}

const OFF_STATUSES: readonly string[] = ['hoan', 'huy'];

/** The terms of every coach in `userIds` for a month, counted from the sessions, their classes and their teachers. */
export async function termsOfMonth(
  q: Query,
  thang: string,
  userIds: readonly string[],
): Promise<Map<string, Partial<Record<TermKind, number>>>> {
  const wanted = new Set(userIds);
  const terms = new Map<string, Partial<Record<TermKind, number>>>();
  const bump = (userId: string, kind: TermKind): void => {
    if (!wanted.has(userId)) return;
    const own = terms.get(userId) ?? {};
    own[kind] = (own[kind] ?? 0) + 1;
    terms.set(userId, own);
  };
  const sessions = await q
    .selectFrom('eduBuoiHoc')
    .select(['id', 'lopId', 'hlvId', 'ngay', 'trangThai'])
    .where('ngay', 'like', `${thang}-%`)
    .execute();
  const lopIds = [...new Set(sessions.map((row) => Number(row.lopId)))];
  const classes = lopIds.length
    ? await q
        .selectFrom('eduLop')
        .select(['id', 'hlvId'])
        .where('id', 'in', lopIds)
        .execute()
    : [];
  const currentCoach = new Map(
    classes.map((row) => [Number(row.id), row.hlvId]),
  );
  // The main coach of the class on the day of the session (E-07), never simply the coach of today.
  const coachOn = await coachTimeline(q, lopIds);
  const taken = new Map<number, string | null>();
  for (const row of sessions) {
    const status = asText(row.trangThai);
    const teacher = row.hlvId == null ? null : asText(row.hlvId);
    const lopId = Number(row.lopId);
    const coach = coachOn(
      lopId,
      asText(row.ngay).slice(0, 10),
      currentCoach.get(lopId),
    );
    const isTaken = status === 'da_diem_danh';
    if (isTaken) taken.set(Number(row.id), teacher);
    if (coach !== null) {
      bump(coach, 'lichLop');
      if (OFF_STATUSES.includes(status)) bump(coach, 'hoanHuy');
      else if (!isTaken) bump(coach, 'chuaDiemDanh');
      else if (teacher === null) bump(coach, 'khongNguoiDay');
      else if (teacher !== coach) bump(coach, 'giaoNguoiKhac');
    }
    if (isTaken && teacher !== null && teacher !== coach)
      bump(teacher, 'dayThay');
  }
  const others = await q
    .selectFrom('eduBuoiHocGiaoVien')
    .select(['buoiHocId', 'userId', 'vaiTro'])
    .where('ngay', 'like', `${thang}-%`)
    .execute();
  for (const row of others) {
    const buoiHocId = Number(row.buoiHocId);
    if (!taken.has(buoiHocId)) continue;
    const userId = asText(row.userId);
    if (row.vaiTro === 'tro_giang') bump(userId, 'troGiang');
    else if (row.vaiTro === 'chinh' && taken.get(buoiHocId) !== userId)
      bump(userId, 'dongDay');
  }
  return terms;
}

/** The explanation of every line of a pay table (`work`, from `workOfMonth`), by coach. */
export async function explainMonth(
  q: Query,
  work: MonthWork,
): Promise<Map<string, PayExplanation>> {
  const userIds = work.rows.map((row) => row.userId);
  const answer = new Map<string, PayExplanation>();
  if (userIds.length === 0) return answer;
  const lines = work.daKhoa
    ? await frozenLines(q, work.thang)
    : await linesToFreeze(q, work.thang);
  const terms = await termsOfMonth(q, work.thang, userIds);
  for (const row of work.rows)
    answer.set(
      row.userId,
      explainCoach({
        terms: terms.get(row.userId) ?? {},
        lines: lines.filter((line) => line.userId === row.userId),
        row,
        manual: work.chinhTay.filter((manual) => manual.userId === row.userId),
      }),
    );
  return answer;
}

/** The rows of a pay table, each with its explanation (`phepTinh`). */
export async function withExplanations(
  q: Query,
  work: MonthWork,
): Promise<readonly (CoachWork & { readonly phepTinh: PayExplanation })[]> {
  const explained = await explainMonth(q, work);
  return work.rows.map((row) => ({
    ...row,
    phepTinh: explained.get(row.userId) as PayExplanation,
  }));
}

/** The amount in Vietnamese words for the payslip; a negative total (manual rows only) is read "Âm …". */
export const amountInWords = (value: number): string =>
  value >= 0 ? docSoTien(value) : `Âm ${docSo(-value)} đồng`;

export interface Payslip {
  readonly thang: string;
  readonly daKhoa: boolean;
  readonly truocKyLuong: boolean;
  readonly userId: string;
  readonly ten: string;
  readonly soBuoiChinh: number;
  readonly soBuoiTroGiang: number;
  readonly chinhTayChinh: number;
  readonly chinhTayTroGiang: number;
  readonly phepTinh: PayExplanation;
  /** The pay outside lessons, kind and amount only (no note). */
  readonly khoanThem: readonly {
    readonly id: number;
    readonly loai: string;
    readonly soTien: number;
  }[];
  readonly tong: number;
  readonly bangChu: string;
}

/** The payslip of one coach for a month, or `undefined` when the coach has no profile. Same numbers as the pay table. */
export async function payslipOf(
  q: Query,
  thang: string,
  userId: string,
): Promise<Payslip | undefined> {
  const work = await workOfMonth(q, thang, userId);
  const row = work.rows[0];
  if (!row) return undefined;
  const explained = await explainMonth(q, work);
  return {
    thang,
    daKhoa: work.daKhoa,
    truocKyLuong: work.truocKyLuong,
    userId: row.userId,
    ten: row.ten,
    soBuoiChinh: row.soBuoiChinh,
    soBuoiTroGiang: row.soBuoiTroGiang,
    chinhTayChinh: row.chinhTayChinh,
    chinhTayTroGiang: row.chinhTayTroGiang,
    phepTinh: explained.get(row.userId) as PayExplanation,
    khoanThem: work.khoanThem.map((extra) => ({
      id: extra.id,
      loai: extra.loai,
      soTien: extra.soTien,
    })),
    tong: row.tong,
    bangChu: amountInWords(row.tong),
  };
}
