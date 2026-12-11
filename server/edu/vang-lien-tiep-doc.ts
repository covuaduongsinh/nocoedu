import type { DatabaseConnection } from '@nocobase/db';

import { asText } from './names.js';
import { chunksOf } from './read-all.js';
import { addDays } from './so-du.js';
import {
  ATTENDANCE_LOOK_BACK_DAYS,
  summarizeAttendance,
  type AttendanceMark,
  type AttendanceSummary,
} from './vang-lien-tiep.js';

/** A mark with the id of its row, to check who may read it. */
export type StoredMark = AttendanceMark & { readonly id: number };

/** The marks of these students since `from`, by student. The caller has already decided who may see them. */
export async function readMarks(
  q: DatabaseConnection['query'],
  studentIds: readonly number[],
  from: string,
  to: string,
): Promise<Map<number, StoredMark[]>> {
  const marks = new Map<number, StoredMark[]>();
  for (const part of chunksOf([...studentIds], 400)) {
    const rows = await q
      .selectFrom('eduDiemDanh')
      .innerJoin('eduBuoiHoc', 'eduBuoiHoc.id', 'eduDiemDanh.buoiHocId')
      .select([
        'eduDiemDanh.id as id',
        'eduDiemDanh.hocVienId as hocVienId',
        'eduDiemDanh.trangThai as trangThai',
        'eduDiemDanh.externalId as externalId',
        'eduBuoiHoc.ngay as ngay',
      ])
      .where('eduDiemDanh.hocVienId', 'in', part)
      .where('eduBuoiHoc.ngay', '>=', from)
      .where('eduBuoiHoc.ngay', '<=', to)
      .execute();
    for (const row of rows) {
      const id = Number(row.hocVienId);
      const list = marks.get(id) ?? [];
      list.push({
        id: Number(row.id),
        ngay: asText(row.ngay),
        trangThai: asText(row.trangThai),
        tuLark: asText(row.externalId ?? '').startsWith('lark:'),
      });
      marks.set(id, list);
    }
  }
  return marks;
}

/** The attendance summary of each student, against the days their own class was held. */
export async function readAttendance(
  q: DatabaseConnection['query'],
  students: readonly { id: number; lopId: number | null }[],
  today: string,
): Promise<Map<number, AttendanceSummary>> {
  const from = addDays(today, -ATTENDANCE_LOOK_BACK_DAYS);
  const marks = await readMarks(
    q,
    students.map((s) => s.id),
    from,
    today,
  );
  const classes = [
    ...new Set(students.flatMap((s) => (s.lopId == null ? [] : [s.lopId]))),
  ];
  const taught = new Map<number, string[]>();
  for (const part of chunksOf(classes, 400)) {
    const rows = await q
      .selectFrom('eduBuoiHoc')
      .select(['lopId', 'ngay'])
      .where('lopId', 'in', part)
      .where('trangThai', '=', 'da_diem_danh')
      .where('ngay', '>=', from)
      .where('ngay', '<=', today)
      .execute();
    for (const row of rows) {
      const id = Number(row.lopId);
      const list = taught.get(id) ?? [];
      list.push(asText(row.ngay));
      taught.set(id, list);
    }
  }
  return new Map(
    students.map((s) => [
      s.id,
      summarizeAttendance(
        marks.get(s.id) ?? [],
        s.lopId == null ? [] : (taught.get(s.lopId) ?? []),
        today,
      ),
    ]),
  );
}
