import { formatMoney } from './format.js';

/**
 * The words of a pay line (E-08), put together from the terms and money groups the server sends
 * (`server/edu/phieu-luong.ts`). Kept apart from the components of `./phieu-luong.tsx` so the page files only export
 * components.
 */

export type TermKind =
  | 'lichLop'
  | 'hoanHuy'
  | 'chuaDiemDanh'
  | 'giaoNguoiKhac'
  | 'khongNguoiDay'
  | 'dayThay'
  | 'dongDay'
  | 'troGiang';

const TAKES_AWAY: ReadonlySet<TermKind> = new Set([
  'hoanHuy',
  'chuaDiemDanh',
  'giaoNguoiKhac',
  'khongNguoiDay',
]);

export interface PayExplanation {
  readonly khop: boolean;
  readonly ve: readonly { readonly loai: TermKind; readonly soBuoi: number }[];
  readonly soBuoiTinhCong: number;
  readonly tien: readonly {
    readonly vaiTro: 'chinh' | 'tro_giang';
    readonly soBuoi: number;
    readonly donGia: number;
    readonly bac: 'buoi' | 'lop' | 'hoSo';
    readonly thanhTien: number;
  }[];
  readonly chinhTay: readonly {
    readonly vaiTro: 'chinh' | 'tro_giang';
    readonly soBuoi: number;
    readonly donGia: number;
    readonly thanhTien: number;
  }[];
  readonly thuong: number;
  readonly khoanThem: number;
  readonly tong: number;
}

export type Translate = (
  key: string,
  options?: Record<string, unknown>,
) => string;

export const moneyText = (t: Translate, value: number): string =>
  t('edu.common.money', { amount: formatMoney(value) });

/** "5 buổi theo lịch − 2 buổi hoãn hoặc hủy + 1 buổi dạy thay = 4 buổi tính công"; empty with nothing to say. */
export function sessionSentence(t: Translate, line: PayExplanation): string {
  if (!line.khop || line.ve.length === 0) return '';
  const parts = line.ve.map((term, index) => {
    const words = t(`edu.phieuLuong.ve.${term.loai}`, { n: term.soBuoi });
    if (index === 0) return TAKES_AWAY.has(term.loai) ? `− ${words}` : words;
    return `${TAKES_AWAY.has(term.loai) ? '−' : '+'} ${words}`;
  });
  return `${parts.join(' ')} = ${t('edu.phieuLuong.counted', {
    n: line.soBuoiTinhCong,
  })}`;
}

/** "3 buổi dạy chính × 150.000 đ (mức hồ sơ) + thưởng sĩ số 20.000 đ = 470.000 đ"; empty with no money at all. */
export function moneySentence(t: Translate, line: PayExplanation): string {
  if (!line.khop) return '';
  const parts = [
    ...line.tien.map((group) =>
      t('edu.phieuLuong.money.line', {
        n: group.soBuoi,
        role: t(`edu.phieuLuong.role.${group.vaiTro}`),
        rate: moneyText(t, group.donGia),
        tier: t(`edu.phieuLuong.tier.${group.bac}`),
      }),
    ),
    ...line.chinhTay.map((row) =>
      t('edu.phieuLuong.money.manual', {
        n: row.soBuoi,
        rate: moneyText(t, row.donGia),
      }),
    ),
    ...(line.thuong
      ? [t('edu.phieuLuong.money.bonus', { amount: moneyText(t, line.thuong) })]
      : []),
    ...(line.khoanThem
      ? [
          t('edu.phieuLuong.money.extra', {
            amount: moneyText(t, line.khoanThem),
          }),
        ]
      : []),
  ];
  if (parts.length === 0) return '';
  return `${parts.join(' + ')} = ${moneyText(t, line.tong)}`;
}
