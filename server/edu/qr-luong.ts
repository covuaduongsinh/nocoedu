import type { DatabaseManager } from '@nocobase/db';

import { asText } from './names.js';
import { normaliseHolder } from './tai-khoan-gv.js';

/**
 * The VietQR that pays a coach's salary into the account kept for them (E-09 PR2 of
 * `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`).
 *
 * Only the administrator sees it (decision of 13/12/2026): the code carries the whole account number, so it leaves the
 * server through `/kyLuong/maQr` alone, behind `edu.hoSoGv` `manage`, the permission that reads `eduTaiKhoanGv`.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

/** What a Vietnamese bank keeps of a transfer's content without cutting it. */
export const TRANSFER_CONTENT_MAX = 40;

/**
 * "LUONG <short name> <MMYYYY>": capitals, digits and single spaces, no diacritics, at most 40 characters. The short
 * name is the coach's (never a child's) and is cut first, so the word and the month always fit.
 */
export function salaryTransferContent(
  shortName: string,
  thang: string,
): string {
  const [year, month] = thang.split('-');
  const head = 'LUONG';
  const tail = `${month}${year}`;
  const room = TRANSFER_CONTENT_MAX - head.length - tail.length - 2;
  const name = normaliseHolder(shortName)
    .replace(/[^A-Z0-9 ]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, room)
    .trim();
  return name ? `${head} ${name} ${tail}` : `${head} ${tail}`;
}

/** The whole account of a coach, for the QR only; null when none is kept. */
export async function accountForTransfer(
  q: Query,
  userId: string,
): Promise<{
  readonly maNganHang: string;
  readonly soTaiKhoan: string;
  readonly tenChuTaiKhoan: string;
} | null> {
  const row = await q
    .selectFrom('eduTaiKhoanGv')
    .select(['maNganHang', 'soTaiKhoan', 'tenChuTaiKhoan'])
    .where('userId', '=', userId)
    .executeTakeFirst();
  return row
    ? {
        maNganHang: asText(row.maNganHang),
        soTaiKhoan: asText(row.soTaiKhoan),
        tenChuTaiKhoan: asText(row.tenChuTaiKhoan),
      }
    : null;
}

/** The coaches who have an account kept: who may get a QR button. Ids only. */
export async function coachesWithAccount(q: Query): Promise<string[]> {
  const rows = await q.selectFrom('eduTaiKhoanGv').select('userId').execute();
  return rows.map((row) => asText(row.userId)).sort();
}
