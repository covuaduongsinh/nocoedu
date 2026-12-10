/** The types of the student file live with the server that answers it (`shared/edu-phieu-bao.ts`). */
export type {
  BookHandout,
  NoticeMark,
  Payment,
  Profile,
  SessionRow,
  Term,
} from '../../../../shared/edu-phieu-bao.js';

export const TABS = [
  'tong-quan',
  'buoi-hoc',
  'hoc-phi',
  'sach-quy',
  'kien-thuc',
  'nhan-xet',
  'phu-huynh',
] as const;
export type TabKey = (typeof TABS)[number];
