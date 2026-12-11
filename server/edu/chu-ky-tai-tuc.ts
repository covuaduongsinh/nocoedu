import type { Queryable } from './balance.js';
import { asText } from './names.js';
import { latestPackageId, type PackageLike } from './phieu-bao.js';
import { chunksOf } from './read-all.js';
import { INSTALMENT_VOIDED } from './thu-dot.js';

/**
 * The renewal cycle of a student who is running out (V-12). The cycle is the package they are on: it ends by itself when
 * they pay, because the balance goes up or a newer package is sold.
 */
export interface RenewalCycle {
  /** The package of the cycle; `null` for a student without one in effect. */
  readonly goiHocId: number | null;
  /** The package is sold in instalments and not all of it is paid: the next instalment is due, not a renewal. */
  readonly dotChuaThu: boolean;
  /** The parent asked to go on (D4-05) and nobody has answered yet. */
  readonly yeuCauGiaHan: boolean;
}

/** The cycle of each student. The ids must be ones a student policy returned. */
export async function readRenewalCycles(
  connection: Queryable,
  studentIds: readonly number[],
): Promise<Map<number, RenewalCycle>> {
  const out = new Map<number, RenewalCycle>();
  const q = connection.query;
  for (const part of chunksOf([...new Set(studentIds)], 200)) {
    const packages = await q
      .selectFrom('eduGoiHoc')
      .select(['id', 'hocVienId', 'ngayMua', 'trangThai', 'soBuoi', 'chiaDot'])
      .where('hocVienId', 'in', part)
      .execute();
    const byStudent = new Map<number, PackageLike[]>();
    for (const row of packages) {
      const list = byStudent.get(Number(row.hocVienId)) ?? [];
      list.push(row);
      byStudent.set(Number(row.hocVienId), list);
    }
    const current = new Map(
      part.map((id) => [id, latestPackageId(byStudent.get(id) ?? [])]),
    );
    const split = packages.filter(
      (row) =>
        Boolean(row.chiaDot) &&
        current.get(Number(row.hocVienId)) === Number(row.id),
    );
    const paid = new Map<number, number>();
    if (split.length > 0) {
      const instalments = await q
        .selectFrom('eduDotThu')
        .select(['goiHocId', 'soBuoi', 'trangThai'])
        .where(
          'goiHocId',
          'in',
          split.map((row) => Number(row.id)),
        )
        .execute();
      for (const row of instalments)
        if (asText(row.trangThai) !== INSTALMENT_VOIDED)
          paid.set(
            Number(row.goiHocId),
            (paid.get(Number(row.goiHocId)) ?? 0) + Number(row.soBuoi),
          );
    }
    const unpaid = new Set(
      split
        .filter((row) => (paid.get(Number(row.id)) ?? 0) < Number(row.soBuoi))
        .map((row) => Number(row.hocVienId)),
    );
    const requests = await q
      .selectFrom('eduYeuCauGiaHan')
      .select(['hocVienId'])
      .where('hocVienId', 'in', part)
      .where('khoaMo', 'is not', null)
      .execute();
    const asked = new Set(requests.map((row) => Number(row.hocVienId)));
    for (const id of part)
      out.set(id, {
        goiHocId: current.get(id) ?? null,
        dotChuaThu: unpaid.has(id),
        yeuCauGiaHan: asked.has(id),
      });
  }
  return out;
}
