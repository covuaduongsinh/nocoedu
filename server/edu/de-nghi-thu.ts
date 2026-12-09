import type { Queryable } from './balance.js';

type Query = Queryable['query'];

/**
 * The demand to pay (D1-09a): the code `DN-YYYY-NNNNN` and the transfer note `HP <student code> <demand code>`.
 *
 * The note is the one convention for the three ways a parent pays by transfer: it always starts with `HP <student code>`,
 * so a bank line can be matched to a student even when the demand code is lost, and to one demand when it is kept
 * (D1-08). The codes are cut from a counter row per year that is locked until the transaction ends, so two demands never
 * share a number, and the number is always above the highest one in the table, so it never goes back after a restore
 * (the counters are not part of a backup).
 */
export const DEMAND_OPEN = 'mo';
export const DEMAND_PAID = 'da_thu';
export const DEMAND_VOIDED = 'da_huy';
export const DEMAND_EXPIRED = 'het_han';
export const DEMAND_STATUSES = [
  DEMAND_OPEN,
  DEMAND_PAID,
  DEMAND_VOIDED,
  DEMAND_EXPIRED,
] as const;

export const demandPrefix = (year: string): string => `DN-${year}`;
export const demandCode = (year: string, serial: number): string =>
  `${demandPrefix(year)}-${String(serial).padStart(5, '0')}`;

/** The transfer note: always starts with `HP <student code>`. */
export const transferNote = (studentCode: string, code: string): string =>
  `HP ${studentCode} ${code}`;

/**
 * Makes sure the counter row of a year exists. Runs on its own (not inside the transaction that writes a demand): a
 * counter row is only a lower bound, so creating it twice at once is harmless and a lost race is ignored.
 */
export async function ensureDemandCounter(
  query: Query,
  year: string,
): Promise<void> {
  const khoa = demandPrefix(year);
  const existing = await query
    .selectFrom('eduBoDem')
    .select('id')
    .where('khoa', '=', khoa)
    .executeTakeFirst();
  if (existing) return;
  try {
    await query.insertInto('eduBoDem').values({ khoa, giaTri: 0 }).execute();
  } catch {
    // Another request made it first.
  }
}

/** The next code of a year. Must run inside the transaction that inserts the demand. */
export async function nextDemandCode(
  query: Query,
  year: string,
): Promise<string> {
  const khoa = demandPrefix(year);
  // Take the row lock first (a write to the row), then read.
  await query
    .updateTable('eduBoDem')
    .set({ khoa })
    .where('khoa', '=', khoa)
    .execute();
  const counter = await query
    .selectFrom('eduBoDem')
    .select('giaTri')
    .where('khoa', '=', khoa)
    .executeTakeFirst();
  if (!counter) throw new Error('The demand counter is missing.');
  const last = await query
    .selectFrom('eduDeNghiThu')
    .select('ma')
    .where('ma', 'like', `${khoa}-%`)
    .orderBy('ma', 'desc')
    .limit(1)
    .executeTakeFirst();
  const used =
    last && typeof last.ma === 'string'
      ? Number(last.ma.slice(khoa.length + 1)) || 0
      : 0;
  const next = Math.max(Number(counter.giaTri), used) + 1;
  await query
    .updateTable('eduBoDem')
    .set({ giaTri: next })
    .where('khoa', '=', khoa)
    .execute();
  return demandCode(year, next);
}
