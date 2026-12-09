/**
 * Why a student leaves or pauses (D2-06). One list for the dialog, the server check and the reports.
 * `khong_dang_ky_sau_hoc_thu` is a trial that did not turn into a registration.
 */
export const LY_DO_NGHI = [
  'hoc_phi',
  'lich_hoc',
  'khong_tien_bo',
  'chuyen_cho_o',
  'suc_khoe',
  'het_hung_thu',
  'chuyen_noi_khac',
  'khong_dang_ky_sau_hoc_thu',
  'khac',
] as const;
export type LyDoNghi = (typeof LY_DO_NGHI)[number];

/** The statuses a student cannot be moved to without saying why. */
export const TRANG_THAI_CAN_LY_DO = ['tam_nghi', 'da_nghi'] as const;

export const TRANG_THAI_NGUON = [
  'giao_dien',
  'nhap',
  'lark',
  'he_thong',
] as const;
export type TrangThaiNguon = (typeof TRANG_THAI_NGUON)[number];

export const TRANG_THAI_GHI_CHU_MAX = 500;

export function needsReason(status: string): boolean {
  return (TRANG_THAI_CAN_LY_DO as readonly string[]).includes(status);
}
