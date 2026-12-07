/** The statuses of a student, in the order they are offered. Every form, filter, export and check uses this list. */
export const HOC_VIEN_STATUSES = [
  'dang_hoc',
  'hoc_thu',
  'cho_xep_lop',
  'tam_nghi',
  'da_nghi',
] as const;

export type HocVienStatus = (typeof HOC_VIEN_STATUSES)[number];
