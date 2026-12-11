import type { DatabaseManager } from '@nocobase/db';

import { isNoticeOnTime } from '../../shared/edu-bao-nghi.js';
import type { ParentLesson } from '../../shared/edu-cong-phu-huynh.js';
import { BOOKING_ABSENCE, BOOKING_ACTIVE } from './danh-sach-buoi.js';
import { asText } from './names.js';

/**
 * Absence notices written by a parent in the portal (V-18). They are the same rows the staff write (V-09), in
 * `eduDangKyBuoi`, with the same two hours: a later notice is still taken until the lesson starts, and counts as late.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

/** Says for each coming lesson whether the child was reported absent, or still can be. */
export async function withAbsenceNotices(
  query: Query,
  hocVienId: number,
  lopId: number,
  lessons: readonly Omit<ParentLesson, 'baoNghi'>[],
  canReport: boolean,
  now: Date,
): Promise<ParentLesson[]> {
  const written = new Map(
    (
      await query
        .selectFrom('eduDangKyBuoi')
        .select(['ngay', 'gioBatDau', 'baoLuc'])
        .where('hocVienId', '=', hocVienId)
        .where('lopId', '=', lopId)
        .where('loai', '=', BOOKING_ABSENCE)
        .where('trangThai', '=', BOOKING_ACTIVE)
        .execute()
    ).map((row) => [
      `${asText(row.ngay)} ${asText(row.gioBatDau)}`,
      new Date(row.baoLuc as string | number | Date),
    ]),
  );
  return lessons.map((lesson) => {
    const toldAt = written.get(`${lesson.ngay} ${lesson.gioBatDau}`);
    const started =
      now.getTime() >=
      Date.parse(`${lesson.ngay}T${lesson.gioBatDau}:00+07:00`);
    return {
      ...lesson,
      baoNghi: toldAt
        ? isNoticeOnTime(lesson.ngay, lesson.gioBatDau, toldAt)
          ? 'da_bao'
          : 'da_bao_muon'
        : canReport && lesson.trangThai === 'du_kien' && !started
          ? 'co_the'
          : null,
    };
  });
}

/** Writes the notice for one lesson of the child's class; a notice already in force is left as it is. */
export async function writeParentNotice(
  query: Query,
  input: {
    readonly hocVienId: number;
    readonly phuHuynhId: number;
    readonly ngay: string;
    readonly gioBatDau: string;
    readonly now: Date;
  },
): Promise<void> {
  const student = await query
    .selectFrom('eduHocVien')
    .select('lopId')
    .where('id', '=', input.hocVienId)
    .executeTakeFirstOrThrow();
  const lopId = Number(student.lopId);
  const existing = await query
    .selectFrom('eduDangKyBuoi')
    .select(['id', 'loai', 'trangThai'])
    .where('hocVienId', '=', input.hocVienId)
    .where('lopId', '=', lopId)
    .where('ngay', '=', input.ngay)
    .where('gioBatDau', '=', input.gioBatDau)
    .executeTakeFirst();
  if (
    existing?.loai === BOOKING_ABSENCE &&
    existing.trangThai === BOOKING_ACTIVE
  )
    return;
  const values = {
    loai: BOOKING_ABSENCE,
    trangThai: BOOKING_ACTIVE,
    baoLuc: input.now.toISOString(),
    // Not a user account: the parent record that sent it.
    nguoiTaoId: `ph:${input.phuHuynhId}`,
  };
  if (existing)
    await query
      .updateTable('eduDangKyBuoi')
      .set({ ...values, nguoiRutId: null, rutLuc: null })
      .where('id', '=', Number(existing.id))
      .execute();
  else
    await query
      .insertInto('eduDangKyBuoi')
      .values({
        ...values,
        hocVienId: input.hocVienId,
        lopId,
        ngay: input.ngay,
        gioBatDau: input.gioBatDau,
        createdAt: input.now.toISOString(),
      })
      .execute();
}
