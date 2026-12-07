/** The statuses of a student, in the order they are offered. Every form, filter, export and check uses this list. */
export const HOC_VIEN_STATUSES = [
  'dang_hoc',
  'hoc_thu',
  'cho_xep_lop',
  'tam_nghi',
  'da_nghi',
] as const;

export type HocVienStatus = (typeof HOC_VIEN_STATUSES)[number];

/**
 * The status a student has once they are given a class: one who was waiting for a class is now studying. The register
 * and the list of fees to collect only take studying students. Every other status is a person's decision and is kept.
 */
export function statusWithClass<T extends string>(
  trangThai: T,
  lopId: number | null | undefined,
): T | 'dang_hoc' {
  return trangThai === 'cho_xep_lop' && lopId != null ? 'dang_hoc' : trangThai;
}
