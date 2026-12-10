/**
 * The states of an admissions contact (`eduLienHe.trangThai`), in the order of the pipeline. The one place that lists
 * them: the server (validation of a write and of an import, the reminders), the board and the table of the admissions
 * page all read this file, so a new state is added here and nowhere else (plus its words in
 * `client/locales/edu-copy-tuyen-sinh.ts`).
 */
export const LIEN_HE_STATUSES = [
  'moi',
  'dang_cham_soc',
  // A trial lesson is booked (D2-02a): still open, the family has not decided.
  'hen_hoc_thu',
  'da_chot',
  'khong_chot',
] as const;

export type LienHeStatus = (typeof LIEN_HE_STATUSES)[number];

/** A contact still being worked: it is reminded and shows on the home page; a closed one is not. */
export const LIEN_HE_OPEN_STATUSES = [
  'moi',
  'dang_cham_soc',
  'hen_hoc_thu',
] as const;

export const isLienHeStatus = (value: unknown): value is LienHeStatus =>
  typeof value === 'string' &&
  (LIEN_HE_STATUSES as readonly string[]).includes(value);

export const isOpenLienHe = (value: unknown): boolean =>
  typeof value === 'string' &&
  (LIEN_HE_OPEN_STATUSES as readonly string[]).includes(value);
