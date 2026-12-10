import { createHash } from 'node:crypto';

import {
  DANG_KY_CHO_SUAT,
  DANG_KY_DA_DEN,
  DANG_KY_XAC_NHAN,
} from '../../shared/edu-su-kien.js';
import { addDays } from './luat-nhac.js';

/** The rules of the events (D2-10a), with no database: seats, deadlines, the waiting list and what the public may read. */

/** The personal data of a guest is kept this long after the event (as for an admissions contact). */
export const GUEST_KEEP_DAYS = 365;

export interface EventWindow {
  readonly trangThai: string;
  readonly ngay: string;
  readonly hanDangKy: string | null;
  readonly hanKhach: string | null;
}

/** Whether somebody may still register today. Guests may have an earlier deadline of their own. */
export function isOpenFor(
  event: EventWindow,
  today: string,
  guest: boolean,
): boolean {
  if (event.trangThai !== 'mo' || today > event.ngay) return false;
  if (event.hanDangKy && today > event.hanDangKy) return false;
  return !(guest && event.hanKhach && today > event.hanKhach);
}

export interface Seat {
  readonly id: number;
  readonly soNguoi: number;
  readonly trangThai: string;
  /** The order of the queue. */
  readonly createdAt: number;
}

export const seatsTaken = (seats: readonly Seat[]): number =>
  seats
    .filter(
      (seat) =>
        seat.trangThai === DANG_KY_XAC_NHAN ||
        seat.trangThai === DANG_KY_DA_DEN,
    )
    .reduce((sum, seat) => sum + seat.soNguoi, 0);

/** A group is never split: it is confirmed whole or waits whole. */
export function placeFor(
  capacity: number,
  taken: number,
  soNguoi: number,
): typeof DANG_KY_XAC_NHAN | typeof DANG_KY_CHO_SUAT {
  return taken + soNguoi <= capacity ? DANG_KY_XAC_NHAN : DANG_KY_CHO_SUAT;
}

/** The waiting registrations that now fit, in the order they came; a group too large keeps waiting. */
export function promotable(capacity: number, seats: readonly Seat[]): number[] {
  let taken = seatsTaken(seats);
  const ids: number[] = [];
  const waiting = seats
    .filter((seat) => seat.trangThai === DANG_KY_CHO_SUAT)
    .sort((a, b) => a.createdAt - b.createdAt || a.id - b.id);
  for (const seat of waiting) {
    if (taken + seat.soNguoi > capacity) continue;
    taken += seat.soNguoi;
    ids.push(seat.id);
  }
  return ids;
}

/** One person registers once per event. A guest is known by phone and name, kept only as a digest. */
export const studentKey = (hocVienId: number): string => `hv:${hocVienId}`;
export const guestKey = (phone: string, name: string): string =>
  `k:${createHash('sha256')
    .update(`${phone}|${name.trim().toLocaleLowerCase('vi')}`)
    .digest('hex')
    .slice(0, 40)}`;

/** The name the public list shows: the initials of the family and middle names, then the call name. */
export function publicName(fullName: string): string {
  const words = fullName.trim().split(/\s+/u).filter(Boolean);
  const last = words.pop() ?? '';
  return [...words.map((word) => `${[...word][0]}.`), last].join(' ');
}

/** Events before this day have the personal data of their guests cleared. */
export const guestPurgeBefore = (today: string): string =>
  addDays(today, -GUEST_KEEP_DAYS);
