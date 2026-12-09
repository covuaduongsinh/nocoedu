/**
 * Revenue recognised by the session taught, and tuition collected for sessions not taught yet (D1-04b of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`). Pure: no database access, nothing stored. The sessions
 * of each package come from the first-in-first-out allocation of `phan-bo-goi.ts`; this file only prices them.
 *
 * - **The price of a session is worked out per instalment (U1).** The tuition of an instalment (never the book money,
 *   never a gift or waived books: they are no money received) is divided by the sessions that instalment unlocked, rounded
 *   down, and the remainder goes to the first sessions of that instalment, so the sessions of an instalment add up to its
 *   tuition to the dong. A 40-session package paid 3.000.000 for 20 and 2.500.000 for 20 has sessions of 150.000 first
 *   and 125.000 after.
 * - A package with no instalment rows (older data, or sold in one payment) is one instalment worth its `thanhTien`. A
 *   package of price 0 (Lark "unknown") and a positive manual adjustment are *without a price*: their sessions are
 *   counted, never valued.
 * - An instalment that unlocked no session (it only paid the books, or less than one session) hands its tuition to the
 *   next instalment that did, so no collected money drops out of the recognition.
 * - **The obligation of a package** is `max(0, tuition collected - value of the sessions already taught)`: it is worked
 *   out on the money collected, not on the price of the package, so a package paid in part never owes more than was
 *   paid. The money of an instalment still waiting for the balance to run out (`cho_cong`) is collected money and counts.
 *
 * This is not the basis of the coach's pay: that comes from the work done (L5).
 */

/** One instalment: its tuition and the sessions it unlocked. */
export interface Segment {
  readonly soBuoi: number;
  readonly hocPhi: number;
}

export interface PricedPackage {
  /** Sessions of the package, the capacity of the allocation. */
  readonly soBuoi: number;
  readonly segments: readonly Segment[];
  /** The package has no price at all (Lark "unknown", an adjustment): its sessions are counted, not valued. */
  readonly chuaRoGia: boolean;
}

/** The sessions of an instalment, priced: the tuition divided, the remainder on the first sessions. */
export function splitTuition(segment: Segment): number[] {
  if (segment.soBuoi <= 0) return [];
  const base = Math.floor(segment.hocPhi / segment.soBuoi);
  const rest = segment.hocPhi - base * segment.soBuoi;
  return Array.from({ length: segment.soBuoi }, (_, i) =>
    i < rest ? base + 1 : base,
  );
}

/**
 * The price of every session of a package, in the order the allocation takes them. Sessions beyond what the instalments
 * unlocked (an instalment not collected yet) are worth 0.
 */
export function sessionValues(pack: PricedPackage): number[] {
  const out: number[] = [];
  let carry = 0;
  for (const segment of pack.segments) {
    if (segment.soBuoi <= 0) {
      carry += segment.hocPhi;
      continue;
    }
    out.push(
      ...splitTuition({
        soBuoi: segment.soBuoi,
        hocPhi: segment.hocPhi + carry,
      }),
    );
    carry = 0;
  }
  while (out.length < pack.soBuoi) out.push(0);
  return out.slice(0, Math.max(pack.soBuoi, 0));
}

/** The instalments of a package as segments: voided ones are out, the rest in their order. */
export function segmentsOf(
  pack: {
    readonly chiaDot: boolean;
    readonly soBuoi: number;
    readonly thanhTien: number;
  },
  instalments: readonly {
    readonly soBuoi: number;
    readonly hocPhi: number;
    readonly trangThai: string;
  }[],
): { segments: Segment[]; chuaRoGia: boolean } {
  const live = instalments.filter((row) => row.trangThai !== 'da_huy');
  if (pack.chiaDot)
    return {
      segments: live.map((row) => ({ soBuoi: row.soBuoi, hocPhi: row.hocPhi })),
      chuaRoGia: false,
    };
  return pack.thanhTien > 0
    ? {
        segments: [{ soBuoi: pack.soBuoi, hocPhi: pack.thanhTien }],
        chuaRoGia: false,
      }
    : { segments: [], chuaRoGia: true };
}

/** One deduction of the allocation (`cacLanTru`): `soBuoi` sessions of one attendance row. */
export interface Take {
  readonly soBuoi: number;
}

export interface TakeValue {
  readonly soBuoi: number;
  /** The value of those sessions in dong; 0 for a package without a price. */
  readonly giaTri: number;
  /** The sessions have no price (`chuaRoGia` or not collected). */
  readonly soBuoiChuaCoGia: number;
}

/** The value of each deduction of a package, walking its sessions in order. */
export function valueOfTakes(
  pack: PricedPackage,
  takes: readonly Take[],
): TakeValue[] {
  const values = sessionValues(pack);
  const covered = pack.chuaRoGia
    ? 0
    : pack.segments.reduce((sum, row) => sum + Math.max(row.soBuoi, 0), 0);
  let index = 0;
  return takes.map((take) => {
    let giaTri = 0;
    let none = 0;
    for (let i = 0; i < take.soBuoi; i += 1) {
      giaTri += values[index + i] ?? 0;
      if (index + i >= covered) none += 1;
    }
    index += take.soBuoi;
    return { soBuoi: take.soBuoi, giaTri, soBuoiChuaCoGia: none };
  });
}

/** What a package still owes the parent in sessions' worth of tuition: never negative, never above what was collected. */
export const obligationOf = (collected: number, taughtValue: number): number =>
  Math.max(0, collected - taughtValue);
