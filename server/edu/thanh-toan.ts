import type { DatabaseManager } from '@nocobase/db';

/**
 * The state of a payment (`eduThanhToan.trangThai`, L3-2). A payment is `hieu_luc` until an administrator voids it
 * (`da_huy`, with a reason); a voided payment is never counted as money received. `ACTIVE_PAYMENT` and `isActivePayment`
 * are the single place every sum of payments goes through: the amount paid of a package, the revenue report, the
 * reconciliation, the 360° file, the tuition lists. `tests/server/edu-thanh-toan-huy.test.ts` lists every reader of
 * `eduThanhToan` so a new one cannot forget it.
 */
export const ACTIVE_PAYMENT = 'hieu_luc';
export const VOIDED_PAYMENT = 'da_huy';

/** A row without the column (an older read) counts as active. */
export const isActivePayment = (row: { trangThai?: unknown }): boolean =>
  row.trangThai === undefined ||
  row.trangThai === null ||
  row.trangThai === ACTIVE_PAYMENT;

// --- The receipt number ----------------------------------------------------------------------------------------

type Query = ReturnType<DatabaseManager['connection']>['query'];

/** The prefix of the receipt number of a tuition payment: `BL-000001`. Its counter row is `eduBoDem` `BL`. */
export const RECEIPT_PREFIX = 'BL';
/** Book money taken on its own (V-04) has its own run of numbers. */
export const BOOK_RECEIPT_PREFIX = 'NS';

const receiptText = (n: number): string =>
  `${RECEIPT_PREFIX}-${String(n).padStart(6, '0')}`;

/**
 * The next receipt number. Must run inside the transaction that writes the payment: the counter row is locked until it
 * ends, so two payments at once never get the same number. The number is always above the highest one already on a
 * payment, so it never goes back, not even after a restore (the counters are not part of a backup).
 */
export async function nextReceiptNumber(query: Query): Promise<string> {
  return receiptText(await nextNumber(query, RECEIPT_PREFIX, 'eduThanhToan'));
}

/** The next number of a book receipt (`NS-000001`), with the same guarantees. */
export async function nextBookReceiptNumber(query: Query): Promise<string> {
  const next = await nextNumber(query, BOOK_RECEIPT_PREFIX, 'eduNopSach');
  return `${BOOK_RECEIPT_PREFIX}-${String(next).padStart(6, '0')}`;
}

async function nextNumber(
  query: Query,
  prefix: string,
  table: 'eduThanhToan' | 'eduNopSach',
): Promise<number> {
  await query
    .updateTable('eduBoDem')
    .set({ khoa: prefix })
    .where('khoa', '=', prefix)
    .execute();
  const counter = await query
    .selectFrom('eduBoDem')
    .select('giaTri')
    .where('khoa', '=', prefix)
    .executeTakeFirst();
  if (!counter) throw new Error('The receipt counter is missing.');
  const last = await query
    .selectFrom(table)
    .select('soPhieu')
    .where('soPhieu', 'like', `${prefix}-%`)
    .orderBy('soPhieu', 'desc')
    .limit(1)
    .executeTakeFirst();
  const used =
    last && typeof last.soPhieu === 'string'
      ? Number(last.soPhieu.slice(prefix.length + 1)) || 0
      : 0;
  const next = Math.max(Number(counter.giaTri), used) + 1;
  await query
    .updateTable('eduBoDem')
    .set({ giaTri: next })
    .where('khoa', '=', prefix)
    .execute();
  return next;
}
