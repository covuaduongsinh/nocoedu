import { describe, expect, it } from 'vitest';

import {
  obligationOf,
  segmentsOf,
  sessionValues,
  splitTuition,
  valueOfTakes,
  type PricedPackage,
} from '../../server/edu/doanh-thu-ghi-nhan.js';

// D1-04b: how a session is priced and what a package still owes, as pure rules.

const sum = (values: readonly number[]) =>
  values.reduce((total, value) => total + value, 0);

describe('the price of the sessions of an instalment', () => {
  it('divides the tuition in whole dong and puts the remainder on the first sessions', () => {
    expect(splitTuition({ soBuoi: 3, hocPhi: 1_000_000 })).toEqual([
      333_334, 333_333, 333_333,
    ]);
    expect(splitTuition({ soBuoi: 20, hocPhi: 3_000_000 })).toEqual(
      Array(20).fill(150_000),
    );
    // The sessions of an instalment always add up to its tuition.
    for (const [soBuoi, hocPhi] of [
      [7, 1_234_567],
      [10, 999_999],
      [1, 5],
      [3, 2],
    ] as const)
      expect(sum(splitTuition({ soBuoi, hocPhi }))).toBe(hocPhi);
    expect(splitTuition({ soBuoi: 0, hocPhi: 500 })).toEqual([]);
  });

  it('prices a 40 paid in two instalments: 150.000 then 125.000 a session, 5.500.000 in all', () => {
    const pack: PricedPackage = {
      soBuoi: 40,
      segments: [
        { soBuoi: 20, hocPhi: 3_000_000 },
        { soBuoi: 20, hocPhi: 2_500_000 },
      ],
      chuaRoGia: false,
    };
    const values = sessionValues(pack);
    expect(values).toHaveLength(40);
    expect(values.slice(0, 20)).toEqual(Array(20).fill(150_000));
    expect(values.slice(20)).toEqual(Array(20).fill(125_000));
    expect(sum(values)).toBe(5_500_000);
    // Every session taught, one at a time: the recognised revenue is the whole price.
    expect(
      sum(
        valueOfTakes(
          pack,
          Array.from({ length: 40 }, () => ({ soBuoi: 1 })),
        ).map((take) => take.giaTri),
      ),
    ).toBe(5_500_000);
  });

  it('hands the tuition of an instalment that unlocked no session to the next one', () => {
    const values = sessionValues({
      soBuoi: 10,
      segments: [
        { soBuoi: 0, hocPhi: 50_000 },
        { soBuoi: 10, hocPhi: 950_000 },
      ],
      chuaRoGia: false,
    });
    expect(sum(values)).toBe(1_000_000);
  });

  it('values the sessions not collected yet at 0 and marks them as without a price', () => {
    const pack: PricedPackage = {
      soBuoi: 40,
      segments: [{ soBuoi: 20, hocPhi: 3_000_000 }],
      chuaRoGia: false,
    };
    const takes = valueOfTakes(
      pack,
      Array.from({ length: 22 }, () => ({ soBuoi: 1 })),
    );
    expect(sum(takes.map((take) => take.giaTri))).toBe(3_000_000);
    expect(sum(takes.map((take) => take.soBuoiChuaCoGia))).toBe(2);
  });

  it('counts the sessions of a package without a price and values none', () => {
    const lark = segmentsOf({ chiaDot: false, soBuoi: 20, thanhTien: 0 }, []);
    expect(lark).toEqual({ segments: [], chuaRoGia: true });
    const takes = valueOfTakes({ soBuoi: 20, ...lark }, [
      { soBuoi: 1 },
      { soBuoi: 2 },
    ]);
    expect(takes.map((take) => [take.soBuoi, take.giaTri])).toEqual([
      [1, 0],
      [2, 0],
    ]);
    expect(sum(takes.map((take) => take.soBuoiChuaCoGia))).toBe(3);
  });

  it('takes a package without instalment rows as one instalment worth its price', () => {
    expect(
      segmentsOf({ chiaDot: false, soBuoi: 20, thanhTien: 3_000_000 }, []),
    ).toEqual({
      segments: [{ soBuoi: 20, hocPhi: 3_000_000 }],
      chuaRoGia: false,
    });
    // A voided instalment is no instalment; the others keep their order.
    expect(
      segmentsOf({ chiaDot: true, soBuoi: 40, thanhTien: 5_500_000 }, [
        { soBuoi: 20, hocPhi: 3_000_000, trangThai: 'da_cong' },
        { soBuoi: 20, hocPhi: 2_500_000, trangThai: 'da_huy' },
      ]).segments,
    ).toEqual([{ soBuoi: 20, hocPhi: 3_000_000 }]);
  });

  it('values a take of two sessions as the two sessions it covers', () => {
    const pack: PricedPackage = {
      soBuoi: 4,
      segments: [{ soBuoi: 4, hocPhi: 1_000_001 }],
      chuaRoGia: false,
    };
    expect(sessionValues(pack)).toEqual([250_001, 250_000, 250_000, 250_000]);
    expect(
      valueOfTakes(pack, [{ soBuoi: 2 }, { soBuoi: 1 }]).map(
        (take) => take.giaTri,
      ),
    ).toEqual([500_001, 250_000]);
  });
});

describe('what a package still owes', () => {
  it('is the money collected less the value taught, never below 0 and never above what was collected', () => {
    expect(obligationOf(3_000_000, 1_200_000)).toBe(1_800_000);
    expect(obligationOf(500_000, 800_000)).toBe(0);
    expect(obligationOf(0, 0)).toBe(0);
    for (const [collected, taught] of [
      [100, 0],
      [100, 60],
      [100, 100],
      [100, 400],
    ] as const)
      expect(obligationOf(collected, taught)).toBeLessThanOrEqual(collected);
  });
});
