import {
  VIEC_DONE_DAYS,
  VIEC_OPEN_DAYS,
  type ViecFilter,
} from '../../shared/edu-viec.js';
import { addDays } from './so-du.js';

/**
 * The rules of the club's to-do list (E-01), without a database. A task hides itself when it is read: nothing runs in
 * the background and nothing is deleted.
 */
export interface ViecRow {
  readonly id: number;
  readonly trangThai: string;
  /** The Vietnam day the task was made, `YYYY-MM-DD`. */
  readonly ngayTao: string;
  /** The Vietnam day it was marked done, `YYYY-MM-DD`, or null while open. */
  readonly ngayXong: string | null;
  readonly hanXuLy: string | null;
}

/** An open task made more than `VIEC_OPEN_DAYS` days ago is past handling. */
export function isExpired(row: ViecRow, today: string): boolean {
  return row.trangThai === 'mo' && today > addDays(row.ngayTao, VIEC_OPEN_DAYS);
}

/** A done task is hidden from the "done" list `VIEC_DONE_DAYS` days after it was done. */
export function isDoneLongAgo(row: ViecRow, today: string): boolean {
  return (
    row.trangThai === 'xong' &&
    row.ngayXong != null &&
    today > addDays(row.ngayXong, VIEC_DONE_DAYS)
  );
}

/** An open task whose deadline has passed (the deadline day itself is not late). */
export function isLate(row: ViecRow, today: string): boolean {
  return row.trangThai === 'mo' && row.hanXuLy != null && today > row.hanXuLy;
}

/** Whether the task shows under a filter: `tat_ca` shows every task, the others leave the old ones out. */
export function showsIn(
  filter: ViecFilter,
  row: ViecRow,
  today: string,
): boolean {
  if (filter === 'tat_ca') return true;
  if (filter === 'chua_xong')
    return row.trangThai === 'mo' && !isExpired(row, today);
  return row.trangThai === 'xong' && !isDoneLongAgo(row, today);
}

/**
 * The order of a list: open tasks first (the nearest deadline first, those without one after, newest first), then
 * done tasks (the most recently done first).
 */
export function compareViec(
  a: ViecRow & { readonly createdAt: string },
  b: ViecRow & { readonly createdAt: string },
): number {
  if (a.trangThai !== b.trangThai) return a.trangThai === 'mo' ? -1 : 1;
  if (a.trangThai === 'mo') {
    const aHan = a.hanXuLy ?? '9999-12-31';
    const bHan = b.hanXuLy ?? '9999-12-31';
    if (aHan !== bHan) return aHan < bHan ? -1 : 1;
  } else {
    const aXong = a.ngayXong ?? '';
    const bXong = b.ngayXong ?? '';
    if (aXong !== bXong) return aXong > bXong ? -1 : 1;
  }
  if (a.createdAt !== b.createdAt) return a.createdAt > b.createdAt ? -1 : 1;
  return b.id - a.id;
}
