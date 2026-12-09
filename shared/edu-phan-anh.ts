/**
 * The vocabulary of complaints (D2-07), shared by the server (validation, the deadline) and the page, so a value is
 * spelled in one place.
 */
export const PHAN_ANH_KENH = ['goi', 'zalo', 'gap', 'email', 'khac'] as const;
/** Severity, lightest first. */
export const PHAN_ANH_MUC_DO = [
  'nhe',
  'trung_binh',
  'nghiem_trong',
  'rat_nghiem_trong',
] as const;
export const PHAN_ANH_TRANG_THAI = [
  'moi',
  'dang_xu_ly',
  'da_giai_quyet',
  'dong',
] as const;
export const PHAN_ANH_NGUYEN_NHAN = [
  'giang_day',
  'hoc_phi',
  'lich_hoc',
  'co_so_vat_chat',
  'thai_do',
  'khac',
] as const;

export type PhanAnhMucDo = (typeof PHAN_ANH_MUC_DO)[number];
export type PhanAnhTrangThai = (typeof PHAN_ANH_TRANG_THAI)[number];

/** Hours a complaint may stay unresolved, by severity. */
export const PHAN_ANH_SLA_GIO: Readonly<Record<PhanAnhMucDo, number>> = {
  rat_nghiem_trong: 48,
  nghiem_trong: 72,
  trung_binh: 120,
  nhe: 168,
};

export const PHAN_ANH_NOI_DUNG_MAX = 2000;
export const PHAN_ANH_CACH_GIAI_QUYET_MAX = 1000;
/** The states in which a complaint is still being worked. */
export const PHAN_ANH_MO = ['moi', 'dang_xu_ly'] as const;
