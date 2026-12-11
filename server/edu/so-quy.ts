import type { DatabaseManager } from '@nocobase/db';

import {
  BOOK_RECEIPT_PREFIX,
  RECEIPT_PREFIX,
  isActivePayment,
} from './thanh-toan.js';

/**
 * The cash book (L2-1 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`). Money is whole dong.
 *
 * Rules that never bend (section 4.1 of the plan):
 * - the ledger only ever grows: an entry is never edited or deleted, a wrong one is cancelled (with a reason) and a new
 *   one is made; the balance of a fund is its opening balance plus its entries, never a stored number;
 * - no entry is dated before `LEDGER_START` or before the day its fund started;
 * - the voucher number comes from a counter that never goes back: the next number is always above the highest number
 *   already in the ledger, so a restored backup continues after the numbers it holds;
 * - a payment of a student becomes a receipt (`thu`) exactly once, whatever the number of retries (the pair
 *   `nguon`/`nguonId` is unique);
 * - an entry that has a source is undone where it came from (the payment is voided), never cancelled in the ledger;
 * - an expense says which branch it is for (`coSoChiuChiId`, `null` = the club as a whole). Who may see an entry is
 *   still decided by `coSoId`, the branch of its fund.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

/** The first day of the ledger: nothing earlier is ever recorded in it. */
export const LEDGER_START = '2027-01-01';

export const FUND_KINDS = ['tien_mat', 'ngan_hang', 'vi'] as const;
export type FundKind = (typeof FUND_KINDS)[number];
export const FUND_STATUSES = ['hoat_dong', 'dong'] as const;

export const ENTRY_KINDS = ['thu', 'chi', 'chuyen'] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

/** The prefix of the voucher number of each kind of entry. */
export const VOUCHER_PREFIX: Readonly<Record<EntryKind, string>> = {
  thu: 'PT',
  chi: 'PC',
  chuyen: 'CQ',
};

/** The categories of an entry, per kind. A receipt from a student's payment is `hoc_phi`. */
export const CATEGORIES: Readonly<Record<EntryKind, readonly string[]>> = {
  thu: ['hoc_phi', 'sach', 'thu_khac'],
  chi: [
    'luong',
    'thue_mat_bang',
    'dien_nuoc',
    'van_phong_pham',
    'sach_vat_tu',
    'marketing',
    'chi_khac',
  ],
  chuyen: ['chuyen_quy'],
};

/** What generated an entry, when it was not typed by a person. */
export const SOURCE_PAYMENT = 'thanh_toan';
/** The book-money part of a payment: its own receipt, so the cash book shows "Tiền sách" apart from tuition. */
export const SOURCE_PAYMENT_BOOK = 'thanh_toan_sach';

/** Book money taken on its own (V-04), not as part of a package. */
export const SOURCE_BOOK_SALE = 'nop_sach';

/** The salary of a coach, paid through the payroll. */
export const SOURCE_PAYROLL = 'luong';
/**
 * The salary entry of one payout (V-02): its source id is the `eduChiLuong` row. The older `luong` entries, whose source
 * id is the pay period, keep their meaning; there could only ever be one per period.
 */
export const SOURCE_PAYOUT = 'chi_luong';
/** An advance on pay (V-24): its source id is the `eduUngLuong` row. Cancelled from the pay period only. */
export const SOURCE_ADVANCE = 'ung_luong';

export const MAX_AMOUNT = 1_000_000_000;
export const NOTE_MAX = 255;
export const REASON_MAX = 500;

export const isLedgerDate = (date: string): boolean => date >= LEDGER_START;
export const monthOf = (date: string): string => date.slice(0, 7);

const num = (value: unknown): number => Number(value);
const text = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'bigint'
      ? String(value)
      : '';

export interface Fund {
  readonly id: number;
  readonly ten: string;
  readonly loai: string;
  readonly coSoId: number | null;
  readonly soDuDau: number;
  readonly ngayBatDau: string;
  readonly trangThai: string;
}

export const fundOf = (row: Record<string, unknown>): Fund => ({
  id: num(row.id),
  ten: text(row.ten),
  loai: text(row.loai),
  coSoId:
    row.coSoId === null || row.coSoId === undefined ? null : num(row.coSoId),
  soDuDau: num(row.soDuDau),
  ngayBatDau: text(row.ngayBatDau),
  trangThai: text(row.trangThai),
});

/** The movement of one entry on the funds it touches: negative takes money out of `quyId`. */
export interface Movement {
  readonly loai: string;
  readonly quyId: number;
  readonly quyDenId: number | null;
  readonly soTien: number;
}

/** The change of a fund's balance caused by an entry (`0` when the entry does not touch the fund). */
export function effectOn(entry: Movement, fundId: number): number {
  if (entry.loai === 'thu') return entry.quyId === fundId ? entry.soTien : 0;
  if (entry.loai === 'chi') return entry.quyId === fundId ? -entry.soTien : 0;
  if (entry.loai === 'chuyen') {
    if (entry.quyId === fundId) return -entry.soTien;
    if (entry.quyDenId === fundId) return entry.soTien;
  }
  return 0;
}

/** Balances of the given funds: opening balance plus every entry that was not cancelled. */
export async function balancesOf(
  query: Query,
  funds: readonly Fund[],
): Promise<Map<number, number>> {
  const result = new Map(funds.map((fund) => [fund.id, fund.soDuDau]));
  if (!funds.length) return result;
  const ids = funds.map((fund) => fund.id);
  const rows = await query
    .selectFrom('eduSoQuy')
    .select(['id', 'loai', 'quyId', 'quyDenId', 'soTien', 'ngay'])
    .where('trangThai', '=', 'da_ghi')
    .where('quyId', 'in', ids)
    .execute();
  const received = await query
    .selectFrom('eduSoQuy')
    .select(['id', 'loai', 'quyId', 'quyDenId', 'soTien', 'ngay'])
    .where('trangThai', '=', 'da_ghi')
    .where('quyDenId', 'in', ids)
    .execute();
  const start = new Map(funds.map((fund) => [fund.id, fund.ngayBatDau]));
  // A transfer between two of these funds is in both lists: count each entry once.
  const entries = new Map<number, (typeof rows)[number]>();
  for (const row of [...rows, ...received]) entries.set(num(row.id), row);
  for (const row of entries.values()) {
    const movement: Movement = {
      loai: text(row.loai),
      quyId: num(row.quyId),
      quyDenId:
        row.quyDenId === null || row.quyDenId === undefined
          ? null
          : num(row.quyDenId),
      soTien: num(row.soTien),
    };
    for (const id of ids) {
      // An entry dated before the fund started is not part of its balance (it cannot be created, but a restore may hold one).
      if (text(row.ngay) < (start.get(id) ?? LEDGER_START)) continue;
      const delta = effectOn(movement, id);
      if (delta !== 0) result.set(id, (result.get(id) ?? 0) + delta);
    }
  }
  return result;
}

/**
 * Locks a fund row for the rest of the transaction and returns it, so that two entries on the same fund are checked
 * against its balance one after the other (a write to the row takes the lock on PostgreSQL; SQLite has one writer).
 */
export async function lockFund(
  query: Query,
  id: number,
): Promise<Fund | undefined> {
  const row = await query
    .selectFrom('eduQuy')
    .selectAll()
    .where('id', '=', id)
    .executeTakeFirst();
  if (!row) return undefined;
  const fund = fundOf(row);
  await query
    .updateTable('eduQuy')
    .set({ trangThai: fund.trangThai })
    .where('id', '=', id)
    .execute();
  return fund;
}

/** The balance of one fund now. */
export async function balanceOf(query: Query, fund: Fund): Promise<number> {
  return (await balancesOf(query, [fund])).get(fund.id) ?? fund.soDuDau;
}

/** Categories a person may pick for an entry of a kind: a receipt of tuition comes only from a payment. */
export const MANUAL_CATEGORIES: Readonly<Record<EntryKind, readonly string[]>> =
  {
    thu: ['sach', 'thu_khac'],
    chi: CATEGORIES.chi,
    chuyen: CATEGORIES.chuyen,
  };

// --- The voucher counter ----------------------------------------------------------------------------------------

/**
 * Makes sure each counter row exists. Runs on its own (not inside the transaction that writes an entry): a counter
 * row is only a lower bound, so creating it twice at once is harmless and a lost race is ignored.
 */
export async function ensureCounters(query: Query): Promise<void> {
  for (const khoa of [
    ...Object.values(VOUCHER_PREFIX),
    RECEIPT_PREFIX,
    BOOK_RECEIPT_PREFIX,
  ]) {
    const existing = await query
      .selectFrom('eduBoDem')
      .select('id')
      .where('khoa', '=', khoa)
      .executeTakeFirst();
    if (existing) continue;
    try {
      await query.insertInto('eduBoDem').values({ khoa, giaTri: 0 }).execute();
    } catch {
      // Another request made it first.
    }
  }
}

export interface Voucher {
  readonly tienTo: string;
  readonly soThuTu: number;
  readonly soChungTu: string;
}

export const voucherText = (tienTo: string, soThuTu: number): string =>
  `${tienTo}-${String(soThuTu).padStart(6, '0')}`;

/**
 * The next voucher number of a kind. Must run inside the transaction that inserts the entry: the counter row is locked
 * until that transaction ends, so two requests never get the same number, and a number taken by a transaction that
 * rolls back is simply never used. The number is always above the highest one in the ledger, so it never goes back,
 * not even after a restore (the counters are not part of a backup).
 */
export async function nextVoucher(
  query: Query,
  kind: EntryKind,
): Promise<Voucher> {
  const tienTo = VOUCHER_PREFIX[kind];
  // Take the row lock first (a write to the row), then read.
  await query
    .updateTable('eduBoDem')
    .set({ khoa: tienTo })
    .where('khoa', '=', tienTo)
    .execute();
  const counter = await query
    .selectFrom('eduBoDem')
    .select('giaTri')
    .where('khoa', '=', tienTo)
    .executeTakeFirst();
  if (!counter) throw new Error('The voucher counter is missing.');
  const used = await query
    .selectFrom('eduSoQuy')
    .select('soThuTu')
    .where('tienTo', '=', tienTo)
    .orderBy('soThuTu', 'desc')
    .limit(1)
    .executeTakeFirst();
  const soThuTu =
    Math.max(num(counter.giaTri), used ? num(used.soThuTu) : 0) + 1;
  await query
    .updateTable('eduBoDem')
    .set({ giaTri: soThuTu })
    .where('khoa', '=', tienTo)
    .execute();
  return { tienTo, soThuTu, soChungTu: voucherText(tienTo, soThuTu) };
}

// --- Writing an entry -------------------------------------------------------------------------------------------

export interface NewEntry {
  readonly quyId: number;
  readonly quyDenId?: number | null;
  readonly coSoId: number | null;
  readonly loai: EntryKind;
  readonly danhMuc: string;
  readonly soTien: number;
  readonly ngay: string;
  readonly nguon?: string | null;
  readonly nguonId?: number | null;
  /** Expenses only. Left out, it is the branch of the fund. */
  readonly coSoChiuChiId?: number | null;
  readonly ghiChu?: string | null;
  readonly nguoiTaoId: string | null;
}

/** Adds an entry with the next voucher number. Run it inside a transaction (see `nextVoucher`). */
export async function insertEntry(
  query: Query,
  entry: NewEntry,
): Promise<{ id: number } & Voucher> {
  const voucher = await nextVoucher(query, entry.loai);
  await query
    .insertInto('eduSoQuy')
    .values({
      quyId: entry.quyId,
      quyDenId: entry.quyDenId ?? null,
      coSoId: entry.coSoId,
      loai: entry.loai,
      danhMuc: entry.danhMuc,
      soTien: entry.soTien,
      ngay: entry.ngay,
      thang: monthOf(entry.ngay),
      nguon: entry.nguon ?? null,
      nguonId: entry.nguonId ?? null,
      coSoChiuChiId:
        entry.loai !== 'chi'
          ? null
          : entry.coSoChiuChiId === undefined
            ? entry.coSoId
            : entry.coSoChiuChiId,
      ghiChu: entry.ghiChu ?? null,
      tienTo: voucher.tienTo,
      soThuTu: voucher.soThuTu,
      soChungTu: voucher.soChungTu,
      trangThai: 'da_ghi',
      nguoiTaoId: entry.nguoiTaoId,
      createdAt: new Date(),
    })
    .execute();
  const row = await query
    .selectFrom('eduSoQuy')
    .select('id')
    .where('soChungTu', '=', voucher.soChungTu)
    .executeTakeFirstOrThrow();
  return { id: num(row.id), ...voucher };
}

// --- The month lock ---------------------------------------------------------------------------------------------

/** Whether the month (`YYYY-MM`) is closed: a row exists and was not reopened. */
export async function isMonthLocked(
  query: Query,
  thang: string,
): Promise<boolean> {
  const row = await query
    .selectFrom('eduKhoaThang')
    .select(['id', 'moLuc'])
    .where('thang', '=', thang)
    .executeTakeFirst();
  return row !== undefined && (row.moLuc === null || row.moLuc === undefined);
}

// --- Receipts generated from student payments -------------------------------------------------------------------

export interface PaymentRef {
  readonly id: number;
  readonly coSoId: number;
  readonly soTien: number;
  readonly hinhThuc: string;
  readonly ngay: string;
  /** The part of `soTien` that is book money (L3-3c); it is a receipt of its own, in the category `sach`. */
  readonly tienSach?: number;
}

/**
 * The fund a payment goes into: cash into the cash fund of the branch, a transfer into a bank fund (the branch's own
 * first, then a shared one). A fund that is closed, or that starts after the payment, is not used. `undefined` when
 * there is none: the payment simply has no receipt yet and the backfill screen picks it up once a fund exists.
 */
export async function fundForPayment(
  query: Query,
  payment: Pick<PaymentRef, 'coSoId' | 'hinhThuc' | 'ngay'>,
): Promise<Fund | undefined> {
  const kind: FundKind =
    payment.hinhThuc === 'tien_mat' ? 'tien_mat' : 'ngan_hang';
  const rows = await query
    .selectFrom('eduQuy')
    .selectAll()
    .where('loai', '=', kind)
    .where('trangThai', '=', 'hoat_dong')
    .orderBy('id')
    .execute();
  const usable = rows
    .map((row) => fundOf(row as Record<string, unknown>))
    .filter((fund) => fund.ngayBatDau <= payment.ngay);
  return (
    usable.find((fund) => fund.coSoId === payment.coSoId) ??
    (kind === 'ngan_hang'
      ? usable.find((fund) => fund.coSoId === null)
      : undefined)
  );
}

/** `before_ledger`, `month_locked` and `no_fund` say why no receipt was made (V-03). */
export type ReceiptOutcome =
  'created' | 'exists' | 'before_ledger' | 'month_locked' | 'no_fund';

/** Makes the receipt of one payment, once. Run it inside the transaction that holds the payment. */
export async function recordPaymentReceipt(
  query: Query,
  payment: PaymentRef,
  userId: string | null,
): Promise<ReceiptOutcome> {
  if (!isLedgerDate(payment.ngay)) return 'before_ledger';
  // A closed month takes no new entry. Taking money into it is refused by the caller; an old payment without a receipt
  // waits until the month is reopened and the backfill runs.
  if (await isMonthLocked(query, monthOf(payment.ngay))) return 'month_locked';
  const existing = await query
    .selectFrom('eduSoQuy')
    .select('id')
    .where('nguon', 'in', [SOURCE_PAYMENT, SOURCE_PAYMENT_BOOK])
    .where('nguonId', '=', payment.id)
    .executeTakeFirst();
  if (existing) return 'exists';
  const fund = await fundForPayment(query, payment);
  if (!fund) return 'no_fund';
  const book = Math.min(Math.max(0, payment.tienSach ?? 0), payment.soTien);
  const parts = [
    {
      nguon: SOURCE_PAYMENT,
      danhMuc: 'hoc_phi',
      soTien: payment.soTien - book,
    },
    { nguon: SOURCE_PAYMENT_BOOK, danhMuc: 'sach', soTien: book },
  ];
  for (const part of parts) {
    if (part.soTien <= 0) continue;
    await insertEntry(query, {
      quyId: fund.id,
      coSoId: payment.coSoId,
      loai: 'thu',
      danhMuc: part.danhMuc,
      soTien: part.soTien,
      ngay: payment.ngay,
      nguon: part.nguon,
      nguonId: payment.id,
      nguoiTaoId: userId,
    });
  }
  return 'created';
}

/** Makes the receipt of book money taken on its own, once; the same three ways as `recordPaymentReceipt`. */
export async function recordBookSaleReceipt(
  query: Query,
  sale: PaymentRef,
  userId: string | null,
): Promise<ReceiptOutcome> {
  if (!isLedgerDate(sale.ngay)) return 'before_ledger';
  if (await isMonthLocked(query, monthOf(sale.ngay))) return 'month_locked';
  const existing = await query
    .selectFrom('eduSoQuy')
    .select('id')
    .where('nguon', '=', SOURCE_BOOK_SALE)
    .where('nguonId', '=', sale.id)
    .executeTakeFirst();
  if (existing) return 'exists';
  const fund = await fundForPayment(query, sale);
  if (!fund) return 'no_fund';
  await insertEntry(query, {
    quyId: fund.id,
    coSoId: sale.coSoId,
    loai: 'thu',
    danhMuc: 'sach',
    soTien: sale.soTien,
    ngay: sale.ngay,
    nguon: SOURCE_BOOK_SALE,
    nguonId: sale.id,
    nguoiTaoId: userId,
  });
  return 'created';
}

/**
 * Book receipts with no entry in the cash book yet. Only the rows that have a number: the older ones, and those written
 * by an instalment or imported, never get one.
 */
export async function bookSalesWithoutReceipt(
  query: Query,
  coSoIds: readonly number[] | null,
  limit: number,
): Promise<PaymentRef[]> {
  if (coSoIds && !coSoIds.length) return [];
  let select = query
    .selectFrom('eduNopSach')
    .select(['id', 'coSoId', 'soTien', 'hinhThuc', 'ngay', 'trangThai'])
    .where('soPhieu', 'like', `${BOOK_RECEIPT_PREFIX}-%`)
    .where('ngay', '>=', LEDGER_START);
  if (coSoIds) select = select.where('coSoId', 'in', [...coSoIds]);
  const sales = await select.orderBy('id').execute();
  if (!sales.length) return [];
  const done = new Set(
    (
      await query
        .selectFrom('eduSoQuy')
        .select('nguonId')
        .where('nguon', '=', SOURCE_BOOK_SALE)
        .execute()
    ).map((row) => num(row.nguonId)),
  );
  return sales
    .filter((row) => text(row.trangThai) !== 'da_huy' && !done.has(num(row.id)))
    .slice(0, limit)
    .map((row) => ({
      id: num(row.id),
      coSoId: num(row.coSoId),
      soTien: num(row.soTien),
      hinhThuc: text(row.hinhThuc),
      ngay: text(row.ngay),
    }));
}

/**
 * Payments (from `LEDGER_START` on) that have no receipt yet, oldest first, optionally of some branches only. A voided
 * payment never gets one.
 */
export async function paymentsWithoutReceipt(
  query: Query,
  coSoIds: readonly number[] | null,
  limit: number,
): Promise<PaymentRef[]> {
  if (coSoIds && !coSoIds.length) return [];
  let select = query
    .selectFrom('eduThanhToan')
    .select([
      'id',
      'coSoId',
      'soTien',
      'tienSach',
      'hinhThuc',
      'ngay',
      'trangThai',
    ])
    .where('ngay', '>=', LEDGER_START);
  if (coSoIds) select = select.where('coSoId', 'in', [...coSoIds]);
  const payments = await select.orderBy('id').execute();
  if (!payments.length) return [];
  const done = new Set<number>();
  const receipts = await query
    .selectFrom('eduSoQuy')
    .select('nguonId')
    .where('nguon', 'in', [SOURCE_PAYMENT, SOURCE_PAYMENT_BOOK])
    .execute();
  for (const row of receipts) done.add(num(row.nguonId));
  return payments
    .filter((row) => isActivePayment(row) && !done.has(num(row.id)))
    .slice(0, limit)
    .map((row) => ({
      id: num(row.id),
      coSoId: num(row.coSoId),
      soTien: num(row.soTien),
      hinhThuc: text(row.hinhThuc),
      ngay: text(row.ngay),
      tienSach: num(row.tienSach ?? 0),
    }));
}

/** Why voiding the receipt of a payment was refused; the route turns the code into its API error. */
export class ReceiptRefusal extends Error {
  constructor(readonly code: 'EDU_MONTH_LOCKED' | 'EDU_CANCEL_WOULD_OVERDRAW') {
    super(code);
  }
}

/**
 * Cancels the cash-book receipt of a payment that is being voided (L3-2), in the transaction that voids it. Nothing
 * happens when the payment has no receipt. Refused when the receipt's month is closed, or when the fund no longer holds
 * the money (cancelling would leave it below zero): the same two rules as cancelling an entry by hand.
 */
export const cancelPaymentReceipt = (
  query: Query,
  paymentId: number,
  reason: string,
  userId: string,
): Promise<'cancelled' | 'none'> =>
  cancelEntries(
    query,
    [SOURCE_PAYMENT, SOURCE_PAYMENT_BOOK],
    paymentId,
    reason,
    userId,
  );

/** The same for book money taken on its own, when it is voided (V-04). */
export const cancelBookSaleReceipt = (
  query: Query,
  saleId: number,
  reason: string,
  userId: string,
): Promise<'cancelled' | 'none'> =>
  cancelEntries(query, [SOURCE_BOOK_SALE], saleId, reason, userId);

/**
 * Cancels the salary entry of a payout that is being cancelled (V-02), found by its own id so that it works for the old
 * `luong` entries too. Refused when its month is closed. The money goes back into the fund, so nothing can overdraw.
 */
export async function cancelPayoutEntry(
  query: Query,
  entryId: number,
  reason: string,
  userId: string,
): Promise<void> {
  const entry = await query
    .selectFrom('eduSoQuy')
    .select('thang')
    .where('id', '=', entryId)
    .where('trangThai', '=', 'da_ghi')
    .executeTakeFirst();
  if (!entry) return;
  if (await isMonthLocked(query, String(entry.thang)))
    throw new ReceiptRefusal('EDU_MONTH_LOCKED');
  await query
    .updateTable('eduSoQuy')
    .set({
      trangThai: 'da_huy',
      lyDoHuy: reason,
      huyBoiId: userId,
      huyLuc: new Date(),
    })
    .where('id', '=', entryId)
    .where('trangThai', '=', 'da_ghi')
    .execute();
}

async function cancelEntries(
  query: Query,
  sources: readonly string[],
  sourceId: number,
  reason: string,
  userId: string,
): Promise<'cancelled' | 'none'> {
  const entries = await query
    .selectFrom('eduSoQuy')
    .select(['id', 'quyId', 'thang', 'soTien'])
    .where('nguon', 'in', [...sources])
    .where('nguonId', '=', sourceId)
    .where('trangThai', '=', 'da_ghi')
    .execute();
  if (!entries.length) return 'none';
  // The tuition receipt and the book-money receipt of a payment are cancelled together or not at all.
  for (const entry of entries) {
    const fund = await lockFund(query, num(entry.quyId));
    if (await isMonthLocked(query, String(entry.thang)))
      throw new ReceiptRefusal('EDU_MONTH_LOCKED');
    if (fund && num(entry.soTien) > (await balanceOf(query, fund)))
      throw new ReceiptRefusal('EDU_CANCEL_WOULD_OVERDRAW');
    await query
      .updateTable('eduSoQuy')
      .set({
        trangThai: 'da_huy',
        lyDoHuy: reason,
        huyBoiId: userId,
        huyLuc: new Date(),
      })
      .where('id', '=', num(entry.id))
      .where('trangThai', '=', 'da_ghi')
      .execute();
  }
  return 'cancelled';
}
