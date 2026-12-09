/**
 * Manual adjustment of the sessions of a student (D1-01). The rules that do not touch the database live here so a test
 * can name them; the route `server/routes/edu-dieu-chinh.ts` applies them inside one transaction.
 *
 * A ledger row is an adjustment when its reason is `dieu_chinh` and it belongs to no package. It is never edited or
 * deleted: a mistake is undone by a second row of the opposite sign that names the first (`daoNguocId`), and the pair
 * takes no part in the first-in-first-out allocation (`fromLedger` in `phan-bo-goi.ts`).
 */
export const ADJUSTMENT_REASON = 'dieu_chinh';

/** Why the balance is changed: a gift, a mistake of the register, matching the Lark sheet after the last import, other. */
export const ADJUSTMENT_KINDS = [
  'tang_buoi',
  'sua_nham',
  'khop_lark',
  'khac',
] as const;
export type AdjustmentKind = (typeof ADJUSTMENT_KINDS)[number];

/** The most sessions one adjustment adds or takes; a bigger change is several adjustments, each with its own reason. */
export const MAX_ADJUSTMENT = 100;

/** The shortest and longest reason a person types. */
export const REASON_LENGTH = { min: 5, max: 500 } as const;

export interface AdjustableRow {
  readonly lyDo?: unknown;
  readonly goiHocId?: unknown;
  readonly daoNguocId?: unknown;
}

/** An adjustment that was not itself a reversal: the only kind of row that may be reversed. */
export function isReversible(row: AdjustableRow): boolean {
  return (
    row.lyDo === ADJUSTMENT_REASON &&
    (row.goiHocId === null || row.goiHocId === undefined) &&
    (row.daoNguocId === null || row.daoNguocId === undefined)
  );
}

/** The balance after an adjustment of `change` sessions. A debt (below 0) is allowed: the answer says so. */
export function balanceAfter(before: number, change: number): number {
  return before + change;
}
