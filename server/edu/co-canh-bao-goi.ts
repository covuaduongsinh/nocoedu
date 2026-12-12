import { isActivePayment, VOIDED_PAYMENT } from './thanh-toan.js';

/**
 * Warning flags on one tuition package (E-04 of `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`).
 *
 * The audit page already says who is over their sessions or owes tuition. These three flags say that the *money of a
 * package looks wrong*: a payment that took the package past its price (Lark import, a payment typed by hand), a price
 * that does not match the sessions, a payment voided or sessions taken back. They only read and show; nothing here
 * writes, repairs or deletes a row.
 *
 * Everything in this file is pure (no database) so a test can name each rule. Only a package in effect (`hieu_luc`) is
 * judged: a voided package, or an opening balance replaced by the terms of Lark, is history, not a term to check.
 */
export const PACKAGE_FLAGS = [
  'thuVuotHocPhi',
  'giaGoiBatThuong',
  'coHoanHoacHuy',
] as const;
export type PackageFlag = (typeof PACKAGE_FLAGS)[number];

/** The ledger reasons that take sessions back from a package (a voided instalment, a voided package). */
export const PACKAGE_TAKE_BACK_REASONS: readonly string[] = [
  'huy_dot',
  'huy_goi',
  'dieu_chinh',
];

export interface FlagPackage {
  readonly id: number;
  readonly soBuoi: number;
  readonly donGia: number;
  readonly thanhTien: number;
  readonly trangThai: string;
  /** Tuition collected before the ledger (L3-3b): paid money with no payment row. */
  readonly daThuTruoc?: number;
}

export interface FlagPayment {
  readonly goiHocId: number | null;
  readonly soTien: number;
  /** The part of the receipt that paid for books: not tuition. */
  readonly tienSach?: number;
  readonly trangThai?: unknown;
}

export interface FlagLedgerRow {
  readonly goiHocId: number | null;
  readonly thayDoi: number;
  readonly lyDo: string;
}

export interface PackageFlags {
  readonly goiHocId: number;
  readonly flags: readonly PackageFlag[];
}

/** The status of a package in effect (a voided one is `da_huy`). */
const PACKAGE_IN_EFFECT = 'hieu_luc';

/**
 * A package with a unit price or a total of zero: the one rule "Dữ liệu cần bổ sung" (`du-lieu-thieu.ts`, group
 * `goiGiaBang0`) and the audit flag share, so the two lists never disagree about it.
 */
export function isZeroPriced(pack: {
  readonly donGia: number;
  readonly thanhTien: number;
}): boolean {
  return pack.donGia === 0 || pack.thanhTien === 0;
}

/**
 * A price is unusual when it is zero or negative, or is not the sessions times the unit price. The price list stores
 * `donGia = hocPhi / soBuoi` in a whole-number column, so a list price that does not divide evenly is off by up to half
 * a dong per session: that rounding is not a mismatch.
 */
export function isUnusualPrice(pack: FlagPackage): boolean {
  if (isZeroPriced(pack) || pack.thanhTien < 0 || pack.donGia < 0) return true;
  return Math.abs(pack.thanhTien - pack.soBuoi * pack.donGia) > pack.soBuoi / 2;
}

/**
 * The flags of every package in effect of one set of rows (one student, or many: rows name the package).
 * `ledger` may be `undefined` when the caller may not read the balance ledger: the take-back part is then left out of
 * the third flag (a payment voided still raises it); it is never treated as "no take-back".
 */
export function flagPackages(input: {
  readonly packages: readonly FlagPackage[];
  readonly payments: readonly FlagPayment[];
  readonly ledger?: readonly FlagLedgerRow[];
}): PackageFlags[] {
  const paid = new Map<number, number>();
  const voided = new Set<number>();
  for (const payment of input.payments) {
    if (payment.goiHocId === null) continue;
    if (isActivePayment(payment)) {
      const tuition = payment.soTien - (payment.tienSach ?? 0);
      paid.set(payment.goiHocId, (paid.get(payment.goiHocId) ?? 0) + tuition);
    } else if (payment.trangThai === VOIDED_PAYMENT) {
      voided.add(payment.goiHocId);
    }
  }
  const takenBack = new Set<number>();
  for (const row of input.ledger ?? []) {
    if (
      row.goiHocId !== null &&
      row.thayDoi < 0 &&
      PACKAGE_TAKE_BACK_REASONS.includes(row.lyDo)
    )
      takenBack.add(row.goiHocId);
  }

  const out: PackageFlags[] = [];
  for (const pack of input.packages) {
    if (pack.trangThai !== PACKAGE_IN_EFFECT) continue;
    const flags: PackageFlag[] = [];
    const collected = (paid.get(pack.id) ?? 0) + (pack.daThuTruoc ?? 0);
    if (collected > pack.thanhTien) flags.push('thuVuotHocPhi');
    if (isUnusualPrice(pack)) flags.push('giaGoiBatThuong');
    if (voided.has(pack.id) || takenBack.has(pack.id))
      flags.push('coHoanHoacHuy');
    if (flags.length > 0) out.push({ goiHocId: pack.id, flags });
  }
  return out;
}
