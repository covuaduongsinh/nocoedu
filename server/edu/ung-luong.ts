import type { DatabaseManager } from '@nocobase/db';

import { asText } from './names.js';

/**
 * Advances on pay (V-24). What is still owed of an advance is its amount less what payouts in force have taken out of
 * it, so cancelling a payout gives the amount back by itself and nothing is ever taken twice.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

export interface OpenAdvance {
  readonly id: number;
  readonly userId: string;
  readonly conLai: number;
}

/** How much payouts in force have taken out of each of these advances. */
export async function takenFrom(
  q: Query,
  advanceIds: readonly number[],
): Promise<ReadonlyMap<number, number>> {
  const rows = await q
    .selectFrom('eduTruUng')
    .select(['ungLuongId', 'chiLuongId', 'soTien'])
    .where('ungLuongId', 'in', [...advanceIds])
    .execute();
  if (rows.length === 0) return new Map();
  const inForce = new Set(
    (
      await q
        .selectFrom('eduChiLuong')
        .select('id')
        .where('id', 'in', [
          ...new Set(rows.map((row) => Number(row.chiLuongId))),
        ])
        .where('trangThai', '=', 'hieu_luc')
        .execute()
    ).map((row) => Number(row.id)),
  );
  const taken = new Map<number, number>();
  for (const row of rows)
    if (inForce.has(Number(row.chiLuongId)))
      taken.set(
        Number(row.ungLuongId),
        (taken.get(Number(row.ungLuongId)) ?? 0) + Number(row.soTien),
      );
  return taken;
}

/** The advances with something still owed, oldest first; `until` leaves out those given after that day. */
export async function openAdvances(
  q: Query,
  filter: { readonly userId?: string; readonly until?: string } = {},
): Promise<readonly OpenAdvance[]> {
  let query = q
    .selectFrom('eduUngLuong')
    .select(['id', 'userId', 'soTien', 'ngay'])
    .where('trangThai', '=', 'hieu_luc')
    .orderBy('ngay')
    .orderBy('id');
  if (filter.userId) query = query.where('userId', '=', filter.userId);
  if (filter.until) query = query.where('ngay', '<=', filter.until);
  const advances = await query.execute();
  if (advances.length === 0) return [];
  const taken = await takenFrom(
    q,
    advances.map((row) => Number(row.id)),
  );
  return advances.flatMap((row) => {
    const conLai = Number(row.soTien) - (taken.get(Number(row.id)) ?? 0);
    return conLai > 0
      ? [{ id: Number(row.id), userId: asText(row.userId), conLai }]
      : [];
  });
}

/** Splits `pay` over the open advances, oldest first: never more than the pay, the rest waits for the next one. */
export function deductionsFor(
  advances: readonly OpenAdvance[],
  pay: number,
): readonly { readonly ungLuongId: number; readonly soTien: number }[] {
  const out = [];
  let left = pay;
  for (const advance of advances) {
    if (left <= 0) break;
    const soTien = Math.min(left, advance.conLai);
    out.push({ ungLuongId: advance.id, soTien });
    left -= soTien;
  }
  return out;
}

/**
 * Takes the lock on the profile of a coach for the rest of the transaction (a write that changes nothing), so that two
 * payouts, or a payout and a cancellation of an advance, run one after the other.
 */
export async function lockCoach(q: Query, userId: string): Promise<void> {
  await q
    .updateTable('eduHoSoGv')
    .set({ userId })
    .where('userId', '=', userId)
    .execute();
}

/** How much each of these payouts took out of advances. */
export async function deductedFrom(
  q: Query,
  payoutIds: readonly number[],
): Promise<ReadonlyMap<number, number>> {
  const total = new Map<number, number>();
  if (payoutIds.length === 0) return total;
  const rows = await q
    .selectFrom('eduTruUng')
    .select(['chiLuongId', 'soTien'])
    .where('chiLuongId', 'in', [...payoutIds])
    .execute();
  for (const row of rows)
    total.set(
      Number(row.chiLuongId),
      (total.get(Number(row.chiLuongId)) ?? 0) + Number(row.soTien),
    );
  return total;
}

/** What each coach still owes of the advances given, those who owe nothing left out. */
export function owedByCoach(
  advances: readonly OpenAdvance[],
): readonly { readonly userId: string; readonly conLai: number }[] {
  const owed = new Map<string, number>();
  for (const advance of advances)
    owed.set(advance.userId, (owed.get(advance.userId) ?? 0) + advance.conLai);
  return [...owed].map(([userId, conLai]) => ({ userId, conLai }));
}

/** The advances in force that still owe something, with their day and note, for the screen. */
export async function advanceList(q: Query) {
  const open = await openAdvances(q);
  if (open.length === 0) return [];
  const rows = await q
    .selectFrom('eduUngLuong')
    .select(['id', 'userId', 'soTien', 'ngay', 'ghiChu'])
    .where(
      'id',
      'in',
      open.map((item) => item.id),
    )
    .orderBy('id')
    .execute();
  const left = new Map(open.map((item) => [item.id, item.conLai]));
  return rows.map((row) => ({
    id: Number(row.id),
    userId: asText(row.userId),
    soTien: Number(row.soTien),
    conLai: left.get(Number(row.id)) ?? 0,
    ngay: asText(row.ngay),
    ghiChu: row.ghiChu == null ? null : asText(row.ghiChu),
  }));
}
