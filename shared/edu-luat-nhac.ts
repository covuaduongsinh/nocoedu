/**
 * The reminder kinds the administrator can configure (D2-08) and the rules a value must follow, shared by the server
 * (validation, the dispatch) and the settings page, so a rule is spelled in one place.
 */
export const NHAC_LOAI = [
  'tuyen_sinh',
  'hoc_phi',
  'sinh_nhat',
  'phan_anh',
  'diem_danh_quen',
  'tin_thu_hai',
] as const;
export type NhacLoai = (typeof NHAC_LOAI)[number];

/** At most this many days before the due day, and this many days in a list. */
export const NHAC_MOC_MAX_NGAY = 30;
export const NHAC_MOC_MAX_SO = 5;
/** The permission sets an administrator may add as recipients, besides the managers of each branch. */
export const NHAC_NGUOI_NHAN = [
  'edu_quan_tri',
  'edu_ke_toan',
  'edu_quan_ly_co_so',
] as const;

/** `'1,0'` -> `[1, 0]`; anything that is not a whole number of 0-30 is dropped, repeats too, the largest first. */
export function parseMoc(value: string | null | undefined): number[] {
  const days = (value ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => /^\d{1,2}$/.test(part))
    .map(Number)
    .filter((day) => day <= NHAC_MOC_MAX_NGAY);
  return [...new Set(days)].sort((a, b) => b - a).slice(0, NHAC_MOC_MAX_SO);
}

export const formatMoc = (days: readonly number[]): string => days.join(',');
