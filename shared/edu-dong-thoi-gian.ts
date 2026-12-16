/** The kinds of event on the timeline of an admissions contact (G2), listed once for the server and the dialog. */
export const TIMELINE_KINDS = [
  'tao',
  'cham_soc',
  'hoc_thu',
  'viec',
  'trang_thai',
] as const;
export type TimelineKind = (typeof TIMELINE_KINDS)[number];
