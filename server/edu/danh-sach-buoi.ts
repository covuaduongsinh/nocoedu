import type { DatabaseManager } from '@nocobase/db';

import { isNoticeOnTime } from '../../shared/edu-bao-nghi.js';
import { extraStudentsOfLesson } from './ca-them.js';
import { trialStudentIds } from './hoc-thu.js';
import { asText } from './names.js';

/**
 * Who is on the register of one lesson (V-05). One list for both screens and for the save:
 *
 * - the students of the class who are studying;
 * - the students of another class for whom this is a fixed weekly lesson (V-06, `ca-them.ts`);
 * - the children who booked a trial that day;
 * - everybody who already has a line, even after moving class or leaving, so an old register stays whole;
 * - the students of the same branch booked into this lesson (`eduDangKyBuoi`, `hoc_bu`).
 *
 * Being on the list is what lets a coach mark a student they may not otherwise read: the caller must have been allowed
 * to open the lesson first, and gets only the name and the level of such a student.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

export const BOOKING_MAKEUP = 'hoc_bu';
export const BOOKING_ABSENCE = 'bao_nghi';
export const BOOKING_ACTIVE = 'hieu_luc';
export const BOOKING_WITHDRAWN = 'da_rut';

export interface LessonRef {
  readonly id: number;
  readonly lopId: number;
  readonly ngay: string;
  readonly gioBatDau: string;
}

export interface RosterEntry {
  readonly member: boolean;
  /** Comes every week besides their own class. */
  readonly extra: boolean;
  readonly trial: boolean;
  readonly marked: boolean;
  /** Booked into this lesson from another class. */
  readonly booked: boolean;
  /** The family said the child will not come (V-09): in time, late, or no notice. */
  readonly notice: 'dung_han' | 'muon' | null;
}

export async function rosterOf(
  query: Query,
  lesson: LessonRef,
): Promise<Map<number, RosterEntry>> {
  const members = await query
    .selectFrom('eduHocVien')
    .select('id')
    .where('lopId', '=', lesson.lopId)
    .where('trangThai', '=', 'dang_hoc')
    .execute();
  const trials = await trialStudentIds(query, lesson.lopId, lesson.ngay);
  const marked = await query
    .selectFrom('eduDiemDanh')
    .select('hocVienId')
    .where('buoiHocId', '=', lesson.id)
    .execute();
  const bookings = await query
    .selectFrom('eduDangKyBuoi')
    .select(['hocVienId', 'loai', 'baoLuc'])
    .where('lopId', '=', lesson.lopId)
    .where('ngay', '=', lesson.ngay)
    .where('gioBatDau', '=', lesson.gioBatDau)
    .where('trangThai', '=', BOOKING_ACTIVE)
    .execute();
  const roster = new Map<number, RosterEntry>();
  const add = (id: number, patch: Partial<RosterEntry>): void => {
    roster.set(id, {
      ...(roster.get(id) ?? {
        member: false,
        extra: false,
        trial: false,
        marked: false,
        booked: false,
        notice: null,
      }),
      ...patch,
    });
  };
  for (const row of members) add(Number(row.id), { member: true });
  for (const id of await extraStudentsOfLesson(query, lesson))
    add(id, { extra: true });
  for (const id of trials) add(id, { trial: true });
  for (const row of marked) add(Number(row.hocVienId), { marked: true });
  for (const row of bookings)
    if (row.loai === BOOKING_MAKEUP)
      add(Number(row.hocVienId), { booked: true });
  // A notice never puts anybody on the list: it only says something about a child who is on it.
  for (const row of bookings) {
    const id = Number(row.hocVienId);
    if (row.loai !== BOOKING_ABSENCE || !roster.has(id)) continue;
    add(id, {
      notice: isNoticeOnTime(
        lesson.ngay,
        lesson.gioBatDau,
        new Date(row.baoLuc as string | number | Date),
      )
        ? 'dung_han'
        : 'muon',
    });
  }
  return roster;
}

export const lessonRef = (row: Record<string, unknown>): LessonRef => ({
  id: Number(row.id),
  lopId: Number(row.lopId),
  ngay: asText(row.ngay).slice(0, 10),
  gioBatDau: asText(row.gioBatDau),
});
