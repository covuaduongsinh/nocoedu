import type { DatabaseManager } from '@nocobase/db';

import { eduError } from '../routes/edu-support.js';
import { BOOKING_ACTIVE, BOOKING_MAKEUP } from './danh-sach-buoi.js';
import { asText } from './names.js';
import { isHoliday } from './ngay-nghi.js';
import { todayVn, weekdayOf } from './so-du.js';

/**
 * Who is already busy at a given time (E-02 of `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`). One check used by
 * every path that puts a coach or a student into a lesson: changing the teacher, adding an assistant, adding a make-up
 * student, the make-up session of a postponed one, and a weekly extra lesson.
 *
 * A lesson is a real session that is not postponed or cancelled, or, from today on, a slot of the weekly timetable of an
 * open class on a day with no session at that time yet and no holiday (sessions are created by the machine only from
 * 2027-01-01, and 14 days ahead). Times are `HH:mm` text; two lessons clash when one starts before the other ends, so a
 * lesson ending at 17:00 and one starting at 17:00 do not.
 *
 * A refusal names the times of the clash, never the class or the branch: the person arranging the lesson may not see the
 * other branch.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

export interface TimeRange {
  readonly gioBatDau: string;
  readonly gioKetThuc: string;
}

export interface Lesson extends TimeRange {
  readonly lopId: number;
  readonly ngay: string;
  /** The session, or null for a slot of the timetable that has no session yet. */
  readonly buoiHocId: number | null;
}

/** The lesson being arranged: it never clashes with itself. */
export interface Target extends TimeRange {
  readonly ngay: string;
  readonly lopId?: number;
  readonly buoiHocId?: number;
}

const CALLED_OFF = ['hoan', 'huy'];

/** Two time ranges overlap; touching ends do not. */
export const overlaps = (a: TimeRange, b: TimeRange): boolean =>
  a.gioBatDau < b.gioKetThuc && b.gioBatDau < a.gioKetThuc;

const isTarget = (lesson: Lesson, target: Target): boolean =>
  (target.buoiHocId != null && lesson.buoiHocId === target.buoiHocId) ||
  (target.lopId != null &&
    lesson.lopId === target.lopId &&
    lesson.gioBatDau === target.gioBatDau);

/** The first lesson that clashes with the target, if any. */
export function firstClash(
  lessons: readonly Lesson[],
  target: Target,
): Lesson | undefined {
  return [...lessons]
    .sort((a, b) => a.gioBatDau.localeCompare(b.gioBatDau))
    .find(
      (lesson) =>
        lesson.ngay === target.ngay &&
        !isTarget(lesson, target) &&
        overlaps(lesson, target),
    );
}

const sessionLesson = (row: Record<string, unknown>): Lesson => ({
  lopId: Number(row.lopId),
  ngay: asText(row.ngay),
  gioBatDau: asText(row.gioBatDau),
  gioKetThuc: asText(row.gioKetThuc),
  buoiHocId: Number(row.id),
});

/**
 * The slots of the timetable of some open classes on a day that have no session yet, as lessons. Only from today on: a
 * day that has passed is what its sessions say. A holiday of the branch (or of the whole center) has none.
 */
async function timetableLessons(
  query: Query,
  lopIds: readonly number[],
  ngay: string,
): Promise<Lesson[]> {
  if (lopIds.length === 0 || ngay < todayVn()) return [];
  const slots = await query
    .selectFrom('eduLopLich as slot')
    .innerJoin('eduLop as lop', 'lop.id', 'slot.lopId')
    .select([
      'slot.lopId as lopId',
      'slot.gioBatDau as gioBatDau',
      'slot.gioKetThuc as gioKetThuc',
      'lop.coSoId as coSoId',
    ])
    .where('slot.lopId', 'in', [...lopIds])
    .where('slot.thu', '=', weekdayOf(ngay))
    .where('lop.trangThai', '=', 'dang_mo')
    .execute();
  if (slots.length === 0) return [];
  // Any session of that class at that time, even a postponed one, replaces the slot.
  const taken = await query
    .selectFrom('eduBuoiHoc')
    .select(['lopId', 'gioBatDau'])
    .where('lopId', 'in', [...new Set(slots.map((s) => Number(s.lopId)))])
    .where('ngay', '=', ngay)
    .execute();
  const takenKeys = new Set(
    taken.map((row) => `${Number(row.lopId)}|${asText(row.gioBatDau)}`),
  );
  const holidays = new Map<number, boolean>();
  const lessons: Lesson[] = [];
  for (const slot of slots) {
    const lopId = Number(slot.lopId);
    if (takenKeys.has(`${lopId}|${asText(slot.gioBatDau)}`)) continue;
    const coSoId = Number(slot.coSoId);
    if (!holidays.has(coSoId))
      holidays.set(coSoId, await isHoliday(query, ngay, coSoId));
    if (holidays.get(coSoId)) continue;
    lessons.push({
      lopId,
      ngay,
      gioBatDau: asText(slot.gioBatDau),
      gioKetThuc: asText(slot.gioKetThuc),
      buoiHocId: null,
    });
  }
  return lessons;
}

/** The lessons a coach teaches on a day: main teacher, second teacher or assistant, or coach of the class. */
export async function coachLessons(
  query: Query,
  userId: string,
  ngay: string,
): Promise<Lesson[]> {
  const columns = [
    'buoi.id as id',
    'buoi.lopId as lopId',
    'buoi.ngay as ngay',
    'buoi.gioBatDau as gioBatDau',
    'buoi.gioKetThuc as gioKetThuc',
  ];
  const own = await query
    .selectFrom('eduBuoiHoc as buoi')
    .leftJoin('eduLop as lop', 'lop.id', 'buoi.lopId')
    .select(columns)
    .where('buoi.ngay', '=', ngay)
    .where('buoi.trangThai', 'not in', CALLED_OFF)
    .where((eb) =>
      eb.or([
        eb('buoi.hlvId', '=', userId),
        eb.and([eb('buoi.hlvId', 'is', null), eb('lop.hlvId', '=', userId)]),
      ]),
    )
    .execute();
  const helping = await query
    .selectFrom('eduBuoiHocGiaoVien as gv')
    .innerJoin('eduBuoiHoc as buoi', 'buoi.id', 'gv.buoiHocId')
    .select(columns)
    .where('gv.userId', '=', userId)
    .where('buoi.ngay', '=', ngay)
    .where('buoi.trangThai', 'not in', CALLED_OFF)
    .execute();
  const classes = await query
    .selectFrom('eduLop')
    .select('id')
    .where('hlvId', '=', userId)
    .execute();
  const byKey = new Map<string, Lesson>();
  for (const row of [...own, ...helping]) {
    const lesson = sessionLesson(row);
    byKey.set(`s${lesson.buoiHocId}`, lesson);
  }
  for (const lesson of await timetableLessons(
    query,
    classes.map((row) => Number(row.id)),
    ngay,
  ))
    byKey.set(`t${lesson.lopId}|${lesson.gioBatDau}`, lesson);
  return [...byKey.values()];
}

/** The lessons of some classes on a day (sessions not called off, then the timetable), keeping only some start times. */
async function classLessons(
  query: Query,
  lopIds: readonly number[],
  ngay: string,
): Promise<Lesson[]> {
  if (lopIds.length === 0) return [];
  const sessions = await query
    .selectFrom('eduBuoiHoc')
    .select(['id', 'lopId', 'ngay', 'gioBatDau', 'gioKetThuc'])
    .where('lopId', 'in', [...lopIds])
    .where('ngay', '=', ngay)
    .where('trangThai', 'not in', CALLED_OFF)
    .execute();
  return [
    ...sessions.map(sessionLesson),
    ...(await timetableLessons(query, lopIds, ngay)),
  ];
}

/**
 * The lessons a student attends on a day: their own class, a weekly extra lesson that covers the day, and a make-up
 * booking still in force.
 */
export async function studentLessons(
  query: Query,
  hocVienId: number,
  ngay: string,
): Promise<Lesson[]> {
  const student = await query
    .selectFrom('eduHocVien')
    .select('lopId')
    .where('id', '=', hocVienId)
    .executeTakeFirst();
  const lessons: Lesson[] = [];
  if (student?.lopId != null)
    lessons.push(...(await classLessons(query, [Number(student.lopId)], ngay)));

  // Lessons of other classes, each kept only at the start time the student comes.
  const wanted = new Set<string>();
  const extras = await query
    .selectFrom('eduCaThem as extra')
    .innerJoin('eduLopLich as slot', 'slot.id', 'extra.lopLichId')
    .select(['extra.lopId as lopId', 'slot.gioBatDau as gioBatDau'])
    .where('extra.hocVienId', '=', hocVienId)
    .where('extra.tuNgay', '<=', ngay)
    .where('slot.thu', '=', weekdayOf(ngay))
    .where((eb) =>
      eb.or([eb('extra.denNgay', 'is', null), eb('extra.denNgay', '>=', ngay)]),
    )
    .execute();
  const bookings = await query
    .selectFrom('eduDangKyBuoi')
    .select(['lopId', 'gioBatDau'])
    .where('hocVienId', '=', hocVienId)
    .where('ngay', '=', ngay)
    .where('loai', '=', BOOKING_MAKEUP)
    .where('trangThai', '=', BOOKING_ACTIVE)
    .execute();
  for (const row of [...extras, ...bookings])
    wanted.add(`${Number(row.lopId)}|${asText(row.gioBatDau)}`);
  const others = [
    ...new Set([...wanted].map((key) => Number(key.split('|')[0]))),
  ].filter((lopId) => lopId !== Number(student?.lopId));
  for (const lesson of await classLessons(query, others, ngay))
    if (wanted.has(`${lesson.lopId}|${lesson.gioBatDau}`)) lessons.push(lesson);
  return lessons;
}

const busyError = (
  reason: 'EDU_COACH_BUSY' | 'EDU_STUDENT_BUSY',
  clash: Lesson,
  field: string,
) => {
  const who = reason === 'EDU_COACH_BUSY' ? 'The coach' : 'The student';
  // The times of the clash only: never the class or the branch.
  return eduError(
    'FAILED_PRECONDITION',
    reason,
    `${who} has another lesson on ${clash.ngay} from ${clash.gioBatDau} to ${clash.gioKetThuc}.`,
    field,
    {
      ngay: clash.ngay,
      gioBatDau: clash.gioBatDau,
      gioKetThuc: clash.gioKetThuc,
    },
  );
};

/** Refuses with `EDU_COACH_BUSY` when the coach has another lesson at that time. */
export async function assertCoachFree(
  query: Query,
  userId: string,
  target: Target,
  field = 'hlvId',
): Promise<void> {
  const clash = firstClash(
    await coachLessons(query, userId, target.ngay),
    target,
  );
  if (clash) throw busyError('EDU_COACH_BUSY', clash, field);
}

/** Refuses with `EDU_STUDENT_BUSY` when the student has another lesson at that time. */
export async function assertStudentFree(
  query: Query,
  hocVienId: number,
  target: Target,
  field = 'hocVienId',
): Promise<void> {
  const clash = firstClash(
    await studentLessons(query, hocVienId, target.ngay),
    target,
  );
  if (clash) throw busyError('EDU_STUDENT_BUSY', clash, field);
}

/**
 * The coaches among some who are free at a lesson (E-02 PR2): what "change the teacher" and "add an assistant" offer,
 * so a busy coach is never a choice. The count of the others is shown, never who they are or where they teach.
 */
export async function freeCoaches(
  query: Query,
  userIds: readonly string[],
  target: Target,
): Promise<{ readonly free: string[]; readonly busy: number }> {
  const free: string[] = [];
  let busy = 0;
  for (const userId of userIds) {
    if (firstClash(await coachLessons(query, userId, target.ngay), target))
      busy += 1;
    else free.push(userId);
  }
  return { free, busy };
}

/** The student has no other lesson at that time. */
export async function isStudentFree(
  query: Query,
  hocVienId: number,
  target: Target,
): Promise<boolean> {
  return !firstClash(
    await studentLessons(query, hocVienId, target.ngay),
    target,
  );
}

/** A slot of the weekly timetable (`thu` as in `eduLopLich`). */
export interface WeeklySlot extends TimeRange {
  readonly id: number;
  readonly lopId: number;
  readonly thu: number;
}

/**
 * The first weekly slot that clashes with a new weekly extra lesson of a student: a slot of their own class or of
 * another extra lesson still running, on the same weekday at an overlapping time.
 */
export function firstWeeklyClash(
  slots: readonly WeeklySlot[],
  target: WeeklySlot,
): WeeklySlot | undefined {
  return slots.find(
    (slot) =>
      slot.id !== target.id &&
      slot.thu === target.thu &&
      overlaps(slot, target),
  );
}

/** Refuses a weekly extra lesson that clashes every week with a lesson the student already has. */
export async function assertStudentWeeklyFree(
  query: Query,
  hocVienId: number,
  target: WeeklySlot,
  from: string,
): Promise<void> {
  const columns = [
    'slot.id as id',
    'slot.lopId as lopId',
    'slot.thu as thu',
    'slot.gioBatDau as gioBatDau',
    'slot.gioKetThuc as gioKetThuc',
  ];
  const student = await query
    .selectFrom('eduHocVien')
    .select('lopId')
    .where('id', '=', hocVienId)
    .executeTakeFirst();
  const own =
    student?.lopId == null
      ? []
      : await query
          .selectFrom('eduLopLich as slot')
          .select(columns)
          .where('slot.lopId', '=', Number(student.lopId))
          .execute();
  const extras = await query
    .selectFrom('eduCaThem as extra')
    .innerJoin('eduLopLich as slot', 'slot.id', 'extra.lopLichId')
    .select(columns)
    .where('extra.hocVienId', '=', hocVienId)
    .where((eb) =>
      eb.or([eb('extra.denNgay', 'is', null), eb('extra.denNgay', '>=', from)]),
    )
    .execute();
  const slots = [...own, ...extras].map((row) => ({
    id: Number(row.id),
    lopId: Number(row.lopId),
    thu: Number(row.thu),
    gioBatDau: asText(row.gioBatDau),
    gioKetThuc: asText(row.gioKetThuc),
  }));
  const clash = firstWeeklyClash(slots, target);
  if (clash) {
    throw eduError(
      'FAILED_PRECONDITION',
      'EDU_STUDENT_BUSY',
      `The student already has a lesson every week from ${clash.gioBatDau} to ${clash.gioKetThuc} on that day.`,
      'lopLichId',
      {
        thu: clash.thu,
        gioBatDau: clash.gioBatDau,
        gioKetThuc: clash.gioKetThuc,
      },
    );
  }
}
