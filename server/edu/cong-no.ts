import type { DatabaseManager } from '@nocobase/db';

import { asText } from './names.js';
import { chunksOf } from './read-all.js';
import { asBoolean } from './so-du.js';
import { ACTIVE_PAYMENT } from './thanh-toan.js';

/**
 * What a package owes (L3-3b). One definition for the debt list, the entry of "còn nợ" and the check of a payment:
 *
 * - **due** (`phaiThu`): the tuition, plus the book money for a package paid in instalments (`chiaDot`, L3-3a);
 * - **collected** (`daThu`): the payments in force, plus what was collected before the ledger (`daThuTruoc`);
 * - **owed** (`conNo`): due minus collected, never below 0.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];
type Queryable = { readonly query: Query };

export interface DebtOfPackage {
  readonly goiHocId: number;
  readonly phaiThu: number;
  readonly daThuTruoc: number;
  readonly daThuPhieu: number;
  readonly daThu: number;
  readonly conNo: number;
  readonly chiaDot: boolean;
  readonly tuLark: boolean;
}

export const owedOf = (due: number, collected: number): number =>
  Math.max(0, due - collected);

/** The debt of each package id given (the packages the caller's policy already returned). */
export async function debtsOf(
  connection: Queryable,
  packages: readonly { id: number; thanhTien: number }[],
): Promise<Map<number, DebtOfPackage>> {
  const out = new Map<number, DebtOfPackage>();
  for (const part of chunksOf(packages, 200)) {
    const ids = part.map((pack) => pack.id);
    const extras = await connection.query
      .selectFrom('eduGoiHoc')
      .select(['id', 'chiaDot', 'tienSach', 'daThuTruoc', 'ghiChu', 'loai'])
      .where('id', 'in', ids)
      .execute();
    const payments = await connection.query
      .selectFrom('eduThanhToan')
      .select(['goiHocId', 'soTien'])
      .where('goiHocId', 'in', ids)
      .where('trangThai', '=', ACTIVE_PAYMENT)
      .execute();
    const paid = new Map<number, number>();
    for (const row of payments)
      paid.set(
        Number(row.goiHocId),
        (paid.get(Number(row.goiHocId)) ?? 0) + Number(row.soTien || 0),
      );
    const tuition = new Map(part.map((pack) => [pack.id, pack.thanhTien]));
    for (const row of extras) {
      const id = Number(row.id);
      const chiaDot = asBoolean(row.chiaDot);
      const phaiThu =
        (tuition.get(id) ?? 0) + (chiaDot ? Number(row.tienSach || 0) : 0);
      const daThuTruoc = Number(row.daThuTruoc || 0);
      const daThuPhieu = paid.get(id) ?? 0;
      const daThu = daThuTruoc + daThuPhieu;
      out.set(id, {
        goiHocId: id,
        phaiThu,
        daThuTruoc,
        daThuPhieu,
        daThu,
        conNo: owedOf(phaiThu, daThu),
        chiaDot,
        tuLark:
          asText(row.ghiChu) === 'chuyen_tu_lark' && asText(row.loai) === 'mua',
      });
    }
  }
  return out;
}

/** What was collected before the ledger for one package (0 when nothing was entered). */
export async function priorPaidOf(
  connection: Queryable,
  goiHocId: number,
): Promise<number> {
  const row = await connection.query
    .selectFrom('eduGoiHoc')
    .select('daThuTruoc')
    .where('id', '=', goiHocId)
    .executeTakeFirst();
  return row ? Number(row.daThuTruoc || 0) : 0;
}
