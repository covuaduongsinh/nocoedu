import type { DatabaseManager } from '@nocobase/db';

import { asText } from './names.js';
import { weekdayOf } from './so-du.js';

/**
 * Fixed lessons besides the main class (V-06). The one place that answers "does this student belong to this lesson on
 * this day, other than through their class": the register, the coach's scope and later the forecast all ask here.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

export interface ExtraLesson {
  readonly id: number;
  readonly hocVienId: number;
  readonly lopId: number;
  readonly lopLichId: number;
  readonly thu: number;
  readonly gioBatDau: string;
  readonly tuNgay: string;
  /** The last day; `null` while the student still comes. */
  readonly denNgay: string | null;
}

/**
 * The extra lessons that have not ended before `from`, of some classes or of some students. A row whose timetable slot
 * is gone says nothing.
 */
export async function extraLessons(
  query: Query,
  where:
    | { readonly lopIds: readonly number[] }
    | { readonly hocVienIds: readonly number[] }
    | { readonly hocVienId: number },
  from: string,
): Promise<ExtraLesson[]> {
  if ('lopIds' in where && where.lopIds.length === 0) return [];
  if ('hocVienIds' in where && where.hocVienIds.length === 0) return [];
  const base = query
    .selectFrom('eduCaThem as extra')
    .innerJoin('eduLopLich as slot', 'slot.id', 'extra.lopLichId')
    .select([
      'extra.id as id',
      'extra.hocVienId as hocVienId',
      'extra.lopId as lopId',
      'extra.lopLichId as lopLichId',
      'extra.tuNgay as tuNgay',
      'extra.denNgay as denNgay',
      'slot.thu as thu',
      'slot.gioBatDau as gioBatDau',
    ]);
  const rows = await (
    'lopIds' in where
      ? base.where('extra.lopId', 'in', [...where.lopIds])
      : 'hocVienIds' in where
        ? base.where('extra.hocVienId', 'in', [...where.hocVienIds])
        : base.where('extra.hocVienId', '=', where.hocVienId)
  ).execute();
  return rows
    .map((row) => ({
      id: Number(row.id),
      hocVienId: Number(row.hocVienId),
      lopId: Number(row.lopId),
      lopLichId: Number(row.lopLichId),
      thu: Number(row.thu),
      gioBatDau: asText(row.gioBatDau),
      tuNgay: asText(row.tuNgay),
      denNgay: row.denNgay ? asText(row.denNgay) : null,
    }))
    .filter((row) => row.denNgay === null || row.denNgay >= from);
}

/** Whether the lesson on this day at this time is one of theirs. */
export const covers = (
  extra: ExtraLesson,
  ngay: string,
  gioBatDau: string,
): boolean =>
  extra.tuNgay <= ngay &&
  (extra.denNgay === null || ngay <= extra.denNgay) &&
  extra.thu === weekdayOf(ngay) &&
  extra.gioBatDau === gioBatDau;

/** The students who come to this lesson of a class as an extra, and are studying. */
export async function extraStudentsOfLesson(
  query: Query,
  lesson: {
    readonly lopId: number;
    readonly ngay: string;
    readonly gioBatDau: string;
  },
): Promise<number[]> {
  const found = (
    await extraLessons(query, { lopIds: [lesson.lopId] }, lesson.ngay)
  ).filter((row) => covers(row, lesson.ngay, lesson.gioBatDau));
  if (found.length === 0) return [];
  const studying = await query
    .selectFrom('eduHocVien')
    .select('id')
    .where('id', 'in', [...new Set(found.map((row) => row.hocVienId))])
    .where('trangThai', '=', 'dang_hoc')
    .execute();
  return studying.map((row) => Number(row.id));
}
