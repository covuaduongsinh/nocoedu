/** Events (D2-10a): the words stored in the database, shared by the server and the pages. */
export const SU_KIEN_LOAI = [
  'khai_giang',
  'workshop',
  'giai_dau',
  'khac',
] as const;
export type SuKienLoai = (typeof SU_KIEN_LOAI)[number];

export const SU_KIEN_TRANG_THAI = ['mo', 'dong', 'huy'] as const;
export type SuKienTrangThai = (typeof SU_KIEN_TRANG_THAI)[number];

/** A registration: confirmed, waiting for a seat, arrived, cancelled. */
export const DANG_KY_XAC_NHAN = 'xac_nhan';
export const DANG_KY_CHO_SUAT = 'cho_suat';
export const DANG_KY_DA_DEN = 'da_den';
export const DANG_KY_HUY = 'huy';

export const SU_KIEN_SO_NGUOI_TOI_DA = 10;
export const SU_KIEN_SUC_CHUA_TOI_DA = 2000;
/** What replaces the name of a guest when the personal data is cleared a year after the event. */
export const KHACH_DA_AN = 'Khách (đã ẩn)';
