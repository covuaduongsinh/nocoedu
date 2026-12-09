import type { DatabaseManager } from '@nocobase/db';

import { balanceOf, moveBalance } from './balance.js';
import { asText } from './names.js';
import { todayVn } from './so-du.js';
import { ACTIVE_PAYMENT } from './thanh-toan.js';

/**
 * Tuition paid in instalments (L3-3a). The one place that knows how a payment on a package sold "in instalments"
 * (`eduGoiHoc.chiaDot`) becomes sessions:
 *
 * - the first money of a package pays the book money first (`tienSach` of the package, a snapshot of the price list),
 *   the rest is tuition; the sessions an instalment unlocks are its tuition divided by the unit price, rounded down,
 *   and the instalment that pays the last of the package gets every session that is left;
 * - an instalment is credited to the balance at once when it is the first one, or when the balance is already 0 or
 *   below (the debt of sessions is paid off by the credit); otherwise it waits (`cho_cong`) and `moveBalance` credits it
 *   when attendance runs the balance out (`creditNextInstalment`).
 *
 * The trial session of a new student is not modelled in the schema, so the first instalment is credited when it is
 * collected.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];
type Queryable = { readonly query: Query };

export const INSTALMENT_WAITING = 'cho_cong';
export const INSTALMENT_CREDITED = 'da_cong';
export const INSTALMENT_VOIDED = 'da_huy';
/** L4-1: the sessions of an instalment that was still waiting when a freeze ran out; they are never credited. */
export const INSTALMENT_LOST = 'het_han';

export interface InstalmentPackage {
  readonly soBuoi: number;
  readonly donGia: number;
  readonly thanhTien: number;
  /** The book money of the package; empty for a package sold before the price list. */
  readonly tienSach: number;
  /**
   * The 40-session package (L3-4) has a fixed first instalment: exactly `soTien` of money, which unlocks exactly
   * `soBuoi` sessions (not what the unit price would give). Empty for every other package.
   */
  readonly dotDau?: { readonly soTien: number; readonly soBuoi: number };
}

/** The first instalment of the 40-session package: 3.000.000 dong, 20 sessions (decision of 07/12/2026). */
export const GOI_40_SESSIONS = 40;
export const GOI_40_FIRST = { soTien: 3_000_000, soBuoi: 20 } as const;

/** A package has a fixed first instalment when it carries a deadline for the second (only the 40 does). */
export const isForty = (pack: {
  readonly soNgayHanNop: number | null;
}): boolean => pack.soNgayHanNop !== null;

/** Adds `days` to a `YYYY-MM-DD` day. */
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export interface InstalmentSplit {
  readonly soTien: number;
  readonly hocPhi: number;
  readonly tienSach: number;
  readonly soBuoi: number;
  /** What the package still owes after this payment. */
  readonly conNo: number;
  /** The payment finishes the package. */
  readonly cuoi: boolean;
}

/** What the whole package costs: the tuition and the book money. */
export const totalDueOf = (pack: InstalmentPackage): number =>
  pack.thanhTien + pack.tienSach;

/**
 * Splits a payment into book money, tuition and sessions. `paid`, `bookPaid` and `allocated` are what the earlier
 * (not voided) instalments of the package already hold.
 */
export function splitInstalment(
  pack: InstalmentPackage,
  already: { paid: number; bookPaid: number; allocated: number },
  amount: number,
): InstalmentSplit {
  const remaining = totalDueOf(pack) - already.paid;
  const book = Math.min(Math.max(0, pack.tienSach - already.bookPaid), amount);
  const tuition = amount - book;
  const cuoi = amount === remaining;
  const left = Math.max(0, pack.soBuoi - already.allocated);
  const isFirst = already.paid === 0 && already.allocated === 0;
  const sessions = cuoi
    ? left
    : pack.dotDau && isFirst
      ? Math.min(left, pack.dotDau.soBuoi)
      : pack.donGia > 0
        ? Math.min(left, Math.floor(tuition / pack.donGia))
        : 0;
  return {
    soTien: amount,
    hocPhi: tuition,
    tienSach: book,
    soBuoi: sessions,
    conNo: remaining - amount,
    cuoi,
  };
}

/** The key of the book-money row a payment wrote (`eduNopSach.externalId`); its reversal adds `:huy`. */
export const bookPaymentKey = (paymentId: number, reversal = false): string =>
  `thanhToan:${paymentId}${reversal ? ':huy' : ''}`;

/** The instalments of a package, in order (voided ones included, marked): the only reader of the table. */
export async function dotThuCuaGoi(
  connection: Queryable,
  goiHocId: number,
): Promise<
  readonly {
    id: number;
    thuTu: number;
    soBuoi: number;
    hocPhi: number;
    tienSach: number;
    thanhToanId: number | null;
    trangThai: string;
    ngayCong: string | null;
  }[]
> {
  const rows = await connection.query
    .selectFrom('eduDotThu')
    .select([
      'id',
      'thuTu',
      'soBuoi',
      'hocPhi',
      'tienSach',
      'thanhToanId',
      'trangThai',
      'ngayCong',
    ])
    .where('goiHocId', '=', goiHocId)
    .orderBy('thuTu')
    .execute();
  return rows.map((row) => ({
    id: Number(row.id),
    thuTu: Number(row.thuTu),
    soBuoi: Number(row.soBuoi),
    hocPhi: Number(row.hocPhi),
    tienSach: Number(row.tienSach),
    thanhToanId: row.thanhToanId == null ? null : Number(row.thanhToanId),
    trangThai: asText(row.trangThai),
    ngayCong: row.ngayCong == null ? null : asText(row.ngayCong),
  }));
}

/** What the earlier instalments of a package that still count hold, and the money of the payments that count. */
export async function instalmentTotals(
  connection: Queryable,
  goiHocId: number,
): Promise<{ paid: number; bookPaid: number; allocated: number }> {
  const instalments = (await dotThuCuaGoi(connection, goiHocId)).filter(
    (row) => row.trangThai !== INSTALMENT_VOIDED,
  );
  const payments = await connection.query
    .selectFrom('eduThanhToan')
    .select('soTien')
    .where('goiHocId', '=', goiHocId)
    .where('trangThai', '=', ACTIVE_PAYMENT)
    .execute();
  return {
    paid: payments.reduce((sum, row) => sum + Number(row.soTien || 0), 0),
    bookPaid: instalments.reduce((sum, row) => sum + row.tienSach, 0),
    allocated: instalments.reduce((sum, row) => sum + row.soBuoi, 0),
  };
}

/**
 * Writes the instalment of a payment that was just recorded and credits its sessions when the rules say so. Returns the
 * state it was left in and the balance afterwards.
 */
export async function writeInstalment(
  connection: Queryable,
  change: {
    goiHocId: number;
    hocVienId: number;
    thanhToanId: number;
    split: InstalmentSplit;
    userId: string;
  },
): Promise<{
  thuTu: number;
  trangThai: string;
  soBuoiConLai: number;
  choCong: number;
}> {
  const last = await connection.query
    .selectFrom('eduDotThu')
    .select('thuTu')
    .where('goiHocId', '=', change.goiHocId)
    .orderBy('thuTu', 'desc')
    .limit(1)
    .executeTakeFirst();
  const thuTu = last ? Number(last.thuTu) + 1 : 1;
  const before = await balanceOf(connection, change.hocVienId);
  // The first instalment, or any instalment while the balance is used up, goes onto the balance now.
  const creditNow = change.split.soBuoi === 0 || thuTu === 1 || before <= 0;
  await connection.query
    .insertInto('eduDotThu')
    .values({
      goiHocId: change.goiHocId,
      thuTu,
      soBuoi: change.split.soBuoi,
      hocPhi: change.split.hocPhi,
      tienSach: change.split.tienSach,
      thanhToanId: change.thanhToanId,
      trangThai: creditNow ? INSTALMENT_CREDITED : INSTALMENT_WAITING,
      ngayCong: creditNow ? todayVn() : null,
      createdAt: new Date(),
    })
    .execute();
  if (change.split.tienSach > 0) {
    // The book money of the payment is the parent's book money (L3-3c): it goes to the book fund like the money paid
    // through `/nopSach/ghi`. The key ties the row to the payment, so it is written once and its reversal is too.
    const student = await connection.query
      .selectFrom('eduHocVien')
      .select('coSoId')
      .where('id', '=', change.hocVienId)
      .executeTakeFirstOrThrow();
    await connection.query
      .insertInto('eduNopSach')
      .values({
        hocVienId: change.hocVienId,
        coSoId: Number(student.coSoId),
        ngay: todayVn(),
        soTien: change.split.tienSach,
        nguoiTaoId: change.userId,
        externalId: bookPaymentKey(change.thanhToanId),
        createdAt: new Date(),
      })
      .execute();
  }
  let after = before;
  if (creditNow && change.split.soBuoi > 0) {
    after = before + change.split.soBuoi;
    await moveBalance(connection, {
      hocVienId: change.hocVienId,
      before,
      after,
      reason: 'cong_dot',
      goiHocId: change.goiHocId,
      userId: change.userId,
    });
  }
  return {
    thuTu,
    trangThai: creditNow ? INSTALMENT_CREDITED : INSTALMENT_WAITING,
    soBuoiConLai: after,
    choCong: creditNow ? 0 : change.split.soBuoi,
  };
}

/** Why voiding the instalment of a payment was refused. */
export class InstalmentRefusal extends Error {
  constructor(readonly code: 'EDU_VOID_LATEST_INSTALMENT_FIRST') {
    super(code);
  }
}

/**
 * Takes back the instalment of a payment that is being voided: one that waits leaves the queue, one that was credited
 * gives its sessions back (the balance may go below 0: the caller warns). Only the latest instalment of a package may
 * be voided, so the sessions of the earlier ones stay as they were. Nothing happens for a payment with no instalment.
 */
export async function cancelInstalmentOfPayment(
  connection: Queryable,
  paymentId: number,
  userId: string,
): Promise<{ soDuAm: boolean } | 'none'> {
  const row = await connection.query
    .selectFrom('eduDotThu')
    .select(['id', 'goiHocId', 'thuTu', 'soBuoi', 'tienSach', 'trangThai'])
    .where('thanhToanId', '=', paymentId)
    .executeTakeFirst();
  if (!row || asText(row.trangThai) === INSTALMENT_VOIDED) return 'none';
  const later = await connection.query
    .selectFrom('eduDotThu')
    .select('id')
    .where('goiHocId', '=', Number(row.goiHocId))
    .where('thuTu', '>', Number(row.thuTu))
    .where('trangThai', '!=', INSTALMENT_VOIDED)
    .executeTakeFirst();
  if (later) throw new InstalmentRefusal('EDU_VOID_LATEST_INSTALMENT_FIRST');
  const wasCredited = asText(row.trangThai) === INSTALMENT_CREDITED;
  await connection.query
    .updateTable('eduDotThu')
    .set({ trangThai: INSTALMENT_VOIDED })
    .where('id', '=', Number(row.id))
    .execute();
  // The deadline of the second instalment of a 40 starts with the first one: with none left, it starts over.
  const stillCounts = await connection.query
    .selectFrom('eduDotThu')
    .select('id')
    .where('goiHocId', '=', Number(row.goiHocId))
    .where('trangThai', '!=', INSTALMENT_VOIDED)
    .executeTakeFirst();
  if (!stillCounts)
    await connection.query
      .updateTable('eduGoiHoc')
      .set({ hanNopDot2: null })
      .where('id', '=', Number(row.goiHocId))
      .execute();
  const bookRow = await connection.query
    .selectFrom('eduNopSach')
    .select(['hocVienId', 'coSoId', 'soTien'])
    .where('externalId', '=', bookPaymentKey(paymentId))
    .executeTakeFirst();
  if (bookRow) {
    // The ledger only grows: the book money is taken back by a row of the opposite sign, not by deleting the first.
    await connection.query
      .insertInto('eduNopSach')
      .values({
        hocVienId: Number(bookRow.hocVienId),
        coSoId: Number(bookRow.coSoId),
        ngay: todayVn(),
        soTien: -Number(bookRow.soTien),
        nguoiTaoId: userId,
        externalId: bookPaymentKey(paymentId, true),
        createdAt: new Date(),
      })
      .execute();
  }
  const sessions = Number(row.soBuoi);
  if (!wasCredited || sessions === 0) return { soDuAm: false };
  const pack = await connection.query
    .selectFrom('eduGoiHoc')
    .select('hocVienId')
    .where('id', '=', Number(row.goiHocId))
    .executeTakeFirstOrThrow();
  const hocVienId = Number(pack.hocVienId);
  const before = await balanceOf(connection, hocVienId);
  const after = before - sessions;
  await moveBalance(connection, {
    hocVienId,
    before,
    after,
    reason: 'huy_dot',
    goiHocId: Number(row.goiHocId),
    userId,
  });
  return { soDuAm: after < 0 };
}

/** The sessions of a student that wait for the balance to run out, summed over the packages. */
export async function waitingSessions(
  connection: Queryable,
  hocVienId: number,
): Promise<number> {
  const packages = await connection.query
    .selectFrom('eduGoiHoc')
    .select('id')
    .where('hocVienId', '=', hocVienId)
    .where('chiaDot', '=', true)
    .execute();
  if (packages.length === 0) return 0;
  const rows = await connection.query
    .selectFrom('eduDotThu')
    .select('soBuoi')
    .where(
      'goiHocId',
      'in',
      packages.map((row) => Number(row.id)),
    )
    .where('trangThai', '=', INSTALMENT_WAITING)
    .execute();
  return rows.reduce((sum, row) => sum + Number(row.soBuoi), 0);
}
