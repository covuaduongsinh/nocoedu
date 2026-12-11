/**
 * The vocabulary of the care log (D2-01), shared by the server (validation) and the client (the quick-log dialog and
 * the timeline), so a value is spelled in one place.
 */
export const TUONG_TAC_KENH = [
  'goi',
  'zalo',
  'tin_nhan',
  'gap',
  'email',
] as const;
export const TUONG_TAC_CHIEU = ['di', 'den'] as const;
export const TUONG_TAC_KET_QUA = [
  'lien_lac_duoc',
  'khong_nghe',
  /** A message was sent and nobody has answered yet: the family has not been reached. */
  'da_nhan',
  'hen_lai',
  'tu_choi',
] as const;
export const TUONG_TAC_LOAI = [
  'cham_soc',
  'nhac_phi',
  'khao_sat',
  'khac',
] as const;

export type TuongTacKenh = (typeof TUONG_TAC_KENH)[number];
export type TuongTacChieu = (typeof TUONG_TAC_CHIEU)[number];
export type TuongTacKetQua = (typeof TUONG_TAC_KET_QUA)[number];
export type TuongTacLoai = (typeof TUONG_TAC_LOAI)[number];

/** What a family says about going on when the sessions run out (V-12). */
export const Y_DINH_TAI_TUC = [
  'se_dong',
  'can_nhac',
  'khong_hoc_tiep',
] as const;
export type YDinhTaiTuc = (typeof Y_DINH_TAI_TUC)[number];

/** Longest note: it is personal data, so it stays short. */
export const TUONG_TAC_NOI_DUNG_MAX = 1000;
