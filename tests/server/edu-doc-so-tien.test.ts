import { describe, expect, it } from 'vitest';

import { docSoTien } from '../../server/edu/doc-so-tien.js';

describe('docSoTien', () => {
  it('reads the amounts of the price list', () => {
    expect(docSoTien(0)).toBe('Không đồng');
    expect(docSoTien(200_000)).toBe('Hai trăm nghìn đồng');
    expect(docSoTien(1_500_000)).toBe('Một triệu năm trăm nghìn đồng');
    expect(docSoTien(3_000_000)).toBe('Ba triệu đồng');
    expect(docSoTien(5_500_000)).toBe('Năm triệu năm trăm nghìn đồng');
    expect(docSoTien(2_500_000)).toBe('Hai triệu năm trăm nghìn đồng');
  });

  it('uses linh, mốt, lăm and mười the way a receipt does', () => {
    expect(docSoTien(5)).toBe('Năm đồng');
    expect(docSoTien(10)).toBe('Mười đồng');
    expect(docSoTien(11)).toBe('Mười một đồng');
    expect(docSoTien(15)).toBe('Mười lăm đồng');
    expect(docSoTien(21)).toBe('Hai mươi mốt đồng');
    expect(docSoTien(25)).toBe('Hai mươi lăm đồng');
    expect(docSoTien(105)).toBe('Một trăm linh năm đồng');
    expect(docSoTien(1_005)).toBe('Một nghìn không trăm linh năm đồng');
    expect(docSoTien(1_000_050)).toBe('Một triệu không trăm năm mươi đồng');
    expect(docSoTien(2_015_000)).toBe(
      'Hai triệu không trăm mười lăm nghìn đồng',
    );
    expect(docSoTien(101_000)).toBe('Một trăm linh một nghìn đồng');
  });

  it('reads billions', () => {
    expect(docSoTien(1_000_000_000)).toBe('Một tỷ đồng');
    expect(docSoTien(1_000_000_005)).toBe('Một tỷ không trăm linh năm đồng');
    expect(docSoTien(2_500_000_000)).toBe('Hai tỷ năm trăm triệu đồng');
    expect(docSoTien(12_345_678_901)).toBe(
      'Mười hai tỷ ba trăm bốn mươi lăm triệu sáu trăm bảy mươi tám nghìn chín trăm linh một đồng',
    );
  });

  it('refuses what is not an amount', () => {
    expect(() => docSoTien(-1)).toThrow(RangeError);
    expect(() => docSoTien(1.5)).toThrow(RangeError);
    expect(() => docSoTien(Number.NaN)).toThrow(RangeError);
  });
});
