import { describe, expect, it } from 'vitest';

import {
  flagPackages,
  isUnusualPrice,
  isZeroPriced,
  type FlagPackage,
} from '../../server/edu/co-canh-bao-goi.js';

const pack = (over: Partial<FlagPackage> = {}): FlagPackage => ({
  id: 1,
  soBuoi: 12,
  donGia: 100_000,
  thanhTien: 1_200_000,
  trangThai: 'hieu_luc',
  ...over,
});

const flagsOf = (
  input: Parameters<typeof flagPackages>[0],
  goiHocId = 1,
): readonly string[] =>
  flagPackages(input).find((entry) => entry.goiHocId === goiHocId)?.flags ?? [];

describe('flagPackages (E-04)', () => {
  it('raises nothing for a package paid in full', () => {
    expect(
      flagPackages({
        packages: [pack()],
        payments: [
          { goiHocId: 1, soTien: 700_000 },
          { goiHocId: 1, soTien: 500_000 },
        ],
      }),
    ).toEqual([]);
  });

  it('raises nothing for a package nobody paid yet', () => {
    expect(flagPackages({ packages: [pack()], payments: [] })).toEqual([]);
  });

  it('flags a package that took more than its price', () => {
    expect(
      flagsOf({
        packages: [pack()],
        payments: [{ goiHocId: 1, soTien: 1_300_000 }],
      }),
    ).toEqual(['thuVuotHocPhi']);
  });

  it('does not count the book part of a receipt as tuition', () => {
    expect(
      flagsOf({
        packages: [pack()],
        payments: [{ goiHocId: 1, soTien: 1_250_000, tienSach: 50_000 }],
      }),
    ).toEqual([]);
  });

  it('counts tuition collected before the ledger', () => {
    expect(
      flagsOf({
        packages: [pack({ daThuTruoc: 1_000_000 })],
        payments: [{ goiHocId: 1, soTien: 500_000 }],
      }),
    ).toEqual(['thuVuotHocPhi']);
  });

  it('leaves a voided receipt out of the sum but flags the package', () => {
    expect(
      flagsOf({
        packages: [pack()],
        payments: [
          { goiHocId: 1, soTien: 1_200_000 },
          { goiHocId: 1, soTien: 1_200_000, trangThai: 'da_huy' },
        ],
      }),
    ).toEqual(['coHoanHoacHuy']);
  });

  it('ignores a payment that names no package', () => {
    expect(
      flagPackages({
        packages: [pack()],
        payments: [{ goiHocId: null, soTien: 9_000_000 }],
      }),
    ).toEqual([]);
  });

  it('flags a package with a zero price and a zero unit price', () => {
    expect(
      flagsOf({ packages: [pack({ thanhTien: 0 })], payments: [] }),
    ).toEqual(['giaGoiBatThuong']);
    expect(flagsOf({ packages: [pack({ donGia: 0 })], payments: [] })).toEqual([
      'giaGoiBatThuong',
    ]);
  });

  it('flags a negative price', () => {
    expect(
      flagsOf({ packages: [pack({ thanhTien: -1 })], payments: [] }),
    ).toContain('giaGoiBatThuong');
  });

  it('flags a total that is not sessions times unit price', () => {
    expect(
      flagsOf({ packages: [pack({ thanhTien: 1_000_000 })], payments: [] }),
    ).toEqual(['giaGoiBatThuong']);
  });

  it('accepts the rounding of a list price that does not divide evenly', () => {
    // 10,000,000 / 40 divides evenly; 1,000,000 / 12 = 83,333.33 is stored as 83,333 (12 x 83,333 = 999,996).
    expect(isUnusualPrice(pack({ thanhTien: 1_000_000, donGia: 83_333 }))).toBe(
      false,
    );
    expect(isUnusualPrice(pack({ thanhTien: 1_000_000, donGia: 83_000 }))).toBe(
      true,
    );
  });

  it('shares the zero-price rule with the missing-data report', () => {
    expect(isZeroPriced({ donGia: 0, thanhTien: 5 })).toBe(true);
    expect(isZeroPriced({ donGia: 5, thanhTien: 0 })).toBe(true);
    expect(isZeroPriced({ donGia: 5, thanhTien: 5 })).toBe(false);
  });

  it('flags sessions taken back from a package', () => {
    expect(
      flagsOf({
        packages: [pack()],
        payments: [],
        ledger: [{ goiHocId: 1, thayDoi: -6, lyDo: 'huy_dot' }],
      }),
    ).toEqual(['coHoanHoacHuy']);
  });

  it('does not flag a deduction for attendance or a credit', () => {
    expect(
      flagPackages({
        packages: [pack()],
        payments: [],
        ledger: [
          { goiHocId: 1, thayDoi: -1, lyDo: 'diem_danh' },
          { goiHocId: 1, thayDoi: 12, lyDo: 'mua_goi' },
        ],
      }),
    ).toEqual([]);
  });

  it('leaves the take-back out, not "none", when the ledger was not read', () => {
    expect(
      flagPackages({
        packages: [pack()],
        payments: [{ goiHocId: 1, soTien: 1_200_000, trangThai: 'da_huy' }],
      })[0]?.flags,
    ).toEqual(['coHoanHoacHuy']);
  });

  it('judges only packages in effect', () => {
    expect(
      flagPackages({
        packages: [pack({ trangThai: 'da_huy', thanhTien: 0 })],
        payments: [{ goiHocId: 1, soTien: 5_000_000 }],
      }),
    ).toEqual([]);
  });

  it('can raise all three flags on one package', () => {
    expect(
      flagsOf({
        packages: [pack({ thanhTien: 900_000 })],
        payments: [
          { goiHocId: 1, soTien: 1_000_000 },
          { goiHocId: 1, soTien: 100_000, trangThai: 'da_huy' },
        ],
      }),
    ).toEqual(['thuVuotHocPhi', 'giaGoiBatThuong', 'coHoanHoacHuy']);
  });
});
