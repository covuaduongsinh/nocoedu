import { addDays } from './so-du.js';

/**
 * The renewal rate (D1-03b of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`), worked out from the
 * allocation of the sessions to the packages (`phan-bo-goi.ts`); nothing is stored.
 *
 * - **A package is used up (`dungHet`)** when the first-in-first-out allocation left it no session (`conLai` 0), and
 *   it is counted in the month of the day of its last session. Only a package that was bought (`mua`) and is in effect
 *   counts: a package loaded from Lark as a carried-over balance (`chuyen_so_du`), a manual adjustment and a cancelled
 *   package are no purchase decision of the parent.
 * - **Renewed (`taiTuc`)**: the next package bought by the same student (by day, then id) was bought no later than 30
 *   days after the last session of this one. A package bought before this one ran out counts: the parent was in time.
 *   The instalments of one package (U1) are one package, never a "next" package: the unit is the package row.
 * - **Not settled (`chuaChot`)**: not renewed yet, and the 30 days are not over. It may still be renewed, so it stays
 *   out of the rate until the window closes, the way the retention report keeps the students who may still come back.
 * - **Rate (`tiLe`)** = renewed / (used up - not settled), as a percentage with one decimal; `null` when nothing is
 *   settled.
 *
 * Dates are the stored Vietnam calendar days (`YYYY-MM-DD`), so a month boundary never moves with a time zone.
 */

/** Days after the last session within which a new package counts as a renewal. */
export const RENEW_WITHIN_DAYS = 30;

export interface PackageFact {
  readonly goiHocId: number;
  readonly hocVienId: number;
  readonly ngayMua: string;
  /** Tie-break for the same day: the id. */
  readonly thuTu: number;
  readonly loai: string;
  readonly hieuLuc: boolean;
  /** Sessions the package still has after the allocation. */
  readonly conLai: number;
  /** The day of the last session deducted from the package; `null` when it has none. */
  readonly ngayHet: string | null;
  /** The branch of the class of that last session, `0` when unknown. */
  readonly coSoId: number;
}

export interface RenewalCounts {
  readonly dungHet: number;
  readonly taiTuc: number;
  readonly chuaChot: number;
  readonly tiLe: number | null;
}

/** One used-up package with what became of it. */
export interface UsedUp {
  readonly thang: string;
  readonly coSoId: number;
  readonly ketQua: 'tai_tuc' | 'chua_chot' | 'roi';
}

/** Whether a package takes part: bought, in effect. */
const counts = (pack: PackageFact): boolean =>
  pack.hieuLuc && pack.loai === 'mua';

/** The used-up packages of every student and whether each was renewed. */
export function usedUpPackages(
  facts: readonly PackageFact[],
  today: string,
): UsedUp[] {
  const byStudent = new Map<number, PackageFact[]>();
  for (const pack of facts) {
    if (!counts(pack)) continue;
    const list = byStudent.get(pack.hocVienId) ?? [];
    list.push(pack);
    byStudent.set(pack.hocVienId, list);
  }
  const out: UsedUp[] = [];
  for (const list of byStudent.values()) {
    list.sort(
      (a, b) =>
        a.ngayMua.localeCompare(b.ngayMua) ||
        a.thuTu - b.thuTu ||
        a.goiHocId - b.goiHocId,
    );
    list.forEach((pack, index) => {
      if (pack.conLai > 0 || pack.ngayHet === null) return;
      const until = addDays(pack.ngayHet, RENEW_WITHIN_DAYS);
      const next = list[index + 1];
      const ketQua: UsedUp['ketQua'] =
        next && next.ngayMua <= until
          ? 'tai_tuc'
          : until >= today
            ? 'chua_chot'
            : 'roi';
      out.push({
        thang: pack.ngayHet.slice(0, 7),
        coSoId: pack.coSoId,
        ketQua,
      });
    });
  }
  return out;
}

/** The figures of a group of used-up packages. */
export function renewalCounts(rows: readonly UsedUp[]): RenewalCounts {
  const taiTuc = rows.filter((row) => row.ketQua === 'tai_tuc').length;
  const chuaChot = rows.filter((row) => row.ketQua === 'chua_chot').length;
  const settled = rows.length - chuaChot;
  return {
    dungHet: rows.length,
    taiTuc,
    chuaChot,
    tiLe: settled > 0 ? Math.round((taiTuc / settled) * 1000) / 10 : null,
  };
}
