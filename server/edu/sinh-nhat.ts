import type { DatabaseManager } from '@nocobase/db';

import { SINH_NHAT_TEN_TOI_DA } from '../../shared/edu-sinh-nhat.js';
import { addDays } from './luat-nhac.js';
import { asText } from './names.js';

/**
 * Birthdays of the students (D2-11). Only the day and the month of the date of birth leave this file: nothing here
 * returns a birth year. Only students who are studying; a coach is never listed.
 */
const isLeap = (year: number): boolean =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/** The day a birth date is celebrated in `year`; a child born on 29 February celebrates on the 28th in other years. */
export function birthdayIn(birthDate: string, year: number): string | null {
  const match = /^\d{4}-(\d{2})-(\d{2})$/u.exec(birthDate);
  if (!match) return null;
  const month = match[1];
  const day =
    month === '02' && match[2] === '29' && !isLeap(year) ? '28' : match[2];
  return `${year}-${month}-${day}`;
}

/** The first birthday on or after `today`. */
export function nextBirthday(birthDate: string, today: string): string | null {
  const year = Number(today.slice(0, 4));
  const thisYear = birthdayIn(birthDate, year);
  if (!thisYear) return null;
  return thisYear >= today ? thisYear : birthdayIn(birthDate, year + 1);
}

/** The name a child is called by: the last word of the full name. */
export function callName(fullName: string): string {
  return fullName.trim().split(/\s+/u).at(-1) ?? '';
}

export interface Birthday {
  readonly hocVienId: number;
  readonly hoTen: string;
  readonly lopTen: string;
  readonly coSoId: number;
  /** The day it is celebrated this time, `YYYY-MM-DD`. */
  readonly ngay: string;
}

/** The studying students whose birthday falls in the `days` days starting at `from`, the soonest first. */
export async function findBirthdays(
  database: DatabaseManager,
  from: string,
  days: number,
): Promise<readonly Birthday[]> {
  const query = database.connection().query;
  const students = await query
    .selectFrom('eduHocVien')
    .select(['id', 'hoTen', 'lopId', 'coSoId', 'ngaySinh'])
    .where('trangThai', '=', 'dang_hoc')
    .where('ngaySinh', 'is not', null)
    .execute();
  const until = addDays(from, days - 1);
  const due = students.flatMap((row) => {
    const ngay = nextBirthday(asText(row.ngaySinh), from);
    return ngay && ngay <= until ? [{ row, ngay }] : [];
  });
  if (due.length === 0) return [];
  const classIds = [
    ...new Set(
      due.flatMap(({ row }) => (row.lopId == null ? [] : [Number(row.lopId)])),
    ),
  ];
  const classes =
    classIds.length > 0
      ? await query
          .selectFrom('eduLop')
          .select(['id', 'ten'])
          .where('id', 'in', classIds)
          .execute()
      : [];
  const classNames = new Map(
    classes.map((row) => [Number(row.id), asText(row.ten)]),
  );
  return due
    .map(({ row, ngay }) => ({
      hocVienId: Number(row.id),
      hoTen: asText(row.hoTen),
      lopTen: classNames.get(Number(row.lopId)) ?? '',
      coSoId: Number(row.coSoId),
      ngay,
    }))
    .sort((a, b) => a.ngay.localeCompare(b.ngay) || a.hocVienId - b.hocVienId);
}

/** "An (Lớp A1), Bình" and, past the limit, "+3": short names and classes only. */
export function birthdayNames(birthdays: readonly Birthday[]): string {
  const shown = birthdays
    .slice(0, SINH_NHAT_TEN_TOI_DA)
    .map((item) =>
      item.lopTen
        ? `${callName(item.hoTen)} (${item.lopTen})`
        : callName(item.hoTen),
    );
  const rest = birthdays.length - shown.length;
  return rest > 0 ? `${shown.join(', ')} +${rest}` : shown.join(', ');
}
