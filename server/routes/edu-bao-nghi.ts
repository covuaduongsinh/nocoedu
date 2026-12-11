import { describeAudit } from '@nocobase/audit';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { isNoticeOnTime } from '../../shared/edu-bao-nghi.js';
import { covers, extraLessons } from '../edu/ca-them.js';
import {
  BOOKING_ABSENCE,
  BOOKING_ACTIVE,
  BOOKING_WITHDRAWN,
} from '../edu/danh-sach-buoi.js';
import { asText } from '../edu/names.js';
import { isHoliday } from '../edu/ngay-nghi.js';
import { addDays, datesBetween, todayVn, weekdayOf } from '../edu/so-du.js';
import {
  currentUserId,
  eduError,
  needs,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * Absence notices (V-09): a family writes on Zalo that the child will miss one lesson, and a person puts it here. The
 * lesson may not have been created yet: a notice names the student, the class, the day and the time.
 *
 * - `POST /hocVien/baoNghi/xem {hocVienId}` the coming lessons of the student (their class and their extra lessons,
 *   V-06) and the notices written.
 * - `POST /hocVien/baoNghi/ghi {hocVienId, lopId?, ngay, gioBatDau, baoLuc?}` writes one; `lopId` is their class when
 *   left out. `baoLuc` is when the family told the club (now when left out); it decides whether the notice is in time.
 * - `POST /hocVien/baoNghi/rut {id}` takes it back, until the register of that lesson is taken.
 *
 * No approval step and nothing moves a balance: the register does that.
 */
const Id = z.coerce.number().int().positive();
const StudentInput = z.object({ hocVienId: Id });
const NoticeInput = StudentInput.extend({
  lopId: Id.optional(),
  ngay: z.iso.date(),
  gioBatDau: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/u),
  baoLuc: z.iso.datetime({ offset: true }).optional(),
});
const WithdrawInput = z.object({ id: Id });

/** How far back and ahead a notice may name a lesson. */
const DAYS_BACK = 7;
const DAYS_AHEAD = 30;

const declare = (summary: string, operationId: string) =>
  describeRoute({
    tags: ['NocoEdu'],
    summary,
    operationId,
    responses: {
      '200': dataResponse(z.object({}).passthrough()),
      ...apiErrorResponses,
    },
  });

const calledOff = (status: unknown): boolean =>
  status === 'hoan' || status === 'huy';

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();
    const query = () => database.connection().query;

    for (const path of [
      '/hocVien/baoNghi/xem',
      '/hocVien/baoNghi/ghi',
      '/hocVien/baoNghi/rut',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );
    }

    /** The student, read inside the caller's scope. */
    const openStudent = async (c: Context<EduEnv>, hocVienId: number) => {
      const policy = await requiredPolicy(
        c,
        'edu.hocVien',
        'view',
        'eduHocVien',
      );
      const student = await database
        .repository('eduHocVien')
        .withPolicy(policy)
        .findOne({ filter: { id: hocVienId } });
      if (!student)
        throw eduError(
          'NOT_FOUND',
          'EDU_STUDENT_NOT_FOUND',
          'Student not found.',
        );
      return student;
    };

    /** The lessons of a class in a window: those already created, and those the timetable will create. */
    const lessonsOf = async (lopId: number) => {
      const from = addDays(todayVn(), -DAYS_BACK);
      const to = addDays(todayVn(), DAYS_AHEAD);
      const lop = await query()
        .selectFrom('eduLop')
        .select(['coSoId'])
        .where('id', '=', lopId)
        .executeTakeFirstOrThrow();
      const sessions = await query()
        .selectFrom('eduBuoiHoc')
        .select(['ngay', 'gioBatDau', 'trangThai'])
        .where('lopId', '=', lopId)
        .where('ngay', '>=', from)
        .where('ngay', '<=', to)
        .execute();
      const slots = await query()
        .selectFrom('eduLopLich')
        .select(['thu', 'gioBatDau'])
        .where('lopId', '=', lopId)
        .execute();
      const lessons = new Map<
        string,
        { ngay: string; gioBatDau: string; marked: boolean; off: boolean }
      >();
      for (const row of sessions) {
        const ngay = asText(row.ngay).slice(0, 10);
        const gioBatDau = asText(row.gioBatDau);
        lessons.set(`${ngay} ${gioBatDau}`, {
          ngay,
          gioBatDau,
          marked: row.trangThai === 'da_diem_danh',
          off: calledOff(row.trangThai),
        });
      }
      for (const ngay of datesBetween(from, to)) {
        const thu = weekdayOf(ngay);
        for (const slot of slots) {
          const gioBatDau = asText(slot.gioBatDau);
          const key = `${ngay} ${gioBatDau}`;
          if (Number(slot.thu) !== thu || lessons.has(key)) continue;
          lessons.set(key, {
            ngay,
            gioBatDau,
            marked: false,
            off: await isHoliday(query(), ngay, Number(lop.coSoId)),
          });
        }
      }
      return lessons;
    };

    /** The lessons a student may say they will miss: those of their class and their extra lessons. */
    const lessonsOfStudent = async (hocVienId: number, lopId: number) => {
      const extras = (
        await extraLessons(
          query(),
          { hocVienId },
          addDays(todayVn(), -DAYS_BACK),
        )
      ).filter((extra) => extra.lopId !== lopId);
      const classIds = [
        ...new Set([
          ...(lopId ? [lopId] : []),
          ...extras.map((extra) => extra.lopId),
        ]),
      ];
      const found = [];
      for (const classId of classIds)
        for (const lesson of (await lessonsOf(classId)).values())
          if (
            classId === lopId ||
            extras.some(
              (extra) =>
                extra.lopId === classId &&
                covers(extra, lesson.ngay, lesson.gioBatDau),
            )
          )
            found.push({ ...lesson, lopId: classId });
      return found;
    };
    const keyOf = (row: {
      lopId: number;
      ngay: string;
      gioBatDau: string;
    }): string => `${row.ngay} ${row.gioBatDau} ${row.lopId}`;
    const classNames = async (
      ids: readonly number[],
    ): Promise<Map<number, string>> =>
      new Map(
        ids.length === 0
          ? []
          : (
              await query()
                .selectFrom('eduLop')
                .select(['id', 'ten'])
                .where('id', 'in', [...new Set(ids)])
                .execute()
            ).map((row) => [Number(row.id), asText(row.ten)]),
      );

    const isMarked = async (
      lopId: number,
      ngay: string,
      gioBatDau: string,
    ): Promise<boolean> =>
      Boolean(
        await query()
          .selectFrom('eduBuoiHoc')
          .select('id')
          .where('lopId', '=', lopId)
          .where('ngay', '=', ngay)
          .where('gioBatDau', '=', gioBatDau)
          .where('trangThai', '=', 'da_diem_danh')
          .executeTakeFirst(),
      );
    const alreadyMarked = () =>
      eduError(
        'FAILED_PRECONDITION',
        'EDU_ALREADY_MARKED',
        'The register of this lesson has been taken.',
      );

    router.post(
      '/hocVien/baoNghi/xem',
      declare('The absence notices of a student', 'studentAbsenceNotices'),
      needs('edu.diemDanh', 'record'),
      apiValidator('json', StudentInput),
      async (c) => {
        const student = await openStudent(c, c.req.valid('json').hocVienId);
        const lessons = await lessonsOfStudent(
          Number(student.id),
          Number(student.lopId) || 0,
        );
        const rows = await query()
          .selectFrom('eduDangKyBuoi')
          .select(['id', 'lopId', 'ngay', 'gioBatDau', 'baoLuc'])
          .where('hocVienId', '=', Number(student.id))
          .where('loai', '=', BOOKING_ABSENCE)
          .where('trangThai', '=', BOOKING_ACTIVE)
          .where('ngay', '>=', addDays(todayVn(), -DAYS_BACK))
          .orderBy('ngay', 'asc')
          .orderBy('gioBatDau', 'asc')
          .execute();
        const names = await classNames([
          ...lessons.map((lesson) => lesson.lopId),
          ...rows.map((row) => Number(row.lopId)),
        ]);
        const baoNghi = [];
        for (const row of rows) {
          const ngay = asText(row.ngay);
          const gioBatDau = asText(row.gioBatDau);
          baoNghi.push({
            id: Number(row.id),
            lopId: Number(row.lopId),
            lop: names.get(Number(row.lopId)) ?? '',
            ngay,
            gioBatDau,
            dungHan: isNoticeOnTime(
              ngay,
              gioBatDau,
              new Date(row.baoLuc as string | number | Date),
            ),
            rutDuoc: !(await isMarked(Number(row.lopId), ngay, gioBatDau)),
          });
        }
        const written = new Set(baoNghi.map(keyOf));
        return c.json({
          data: {
            buoi: lessons
              .filter(
                (lesson) =>
                  !lesson.marked && !lesson.off && !written.has(keyOf(lesson)),
              )
              .sort((a, b) => keyOf(a).localeCompare(keyOf(b)))
              .map((lesson) => ({
                lopId: lesson.lopId,
                lop: names.get(lesson.lopId) ?? '',
                ngay: lesson.ngay,
                gioBatDau: lesson.gioBatDau,
              })),
            baoNghi,
          },
        });
      },
    );

    router.post(
      '/hocVien/baoNghi/ghi',
      declare('Write that a student will miss a lesson', 'writeAbsenceNotice'),
      describeAudit({ resource: 'eduDangKyBuoi', action: 'writeAbsence' }),
      needs('edu.diemDanh', 'record'),
      apiValidator('json', NoticeInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const student = await openStudent(c, input.hocVienId);
        const mainClass = Number(student.lopId) || 0;
        const lopId = input.lopId ?? mainClass;
        if (student.trangThai !== 'dang_hoc' || !lopId)
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_STUDENT_NOT_STUDYING',
            'The student is not studying.',
            'hocVienId',
          );
        const now = new Date();
        const toldAt = input.baoLuc ? new Date(input.baoLuc) : now;
        // A few minutes of difference between the clocks of a phone and the server are not "the future".
        if (toldAt.getTime() > now.getTime() + 5 * 60_000)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_NOTICE_IN_FUTURE',
            'The time the family told the club cannot be in the future.',
            'baoLuc',
          );
        if (await isMarked(lopId, input.ngay, input.gioBatDau))
          throw alreadyMarked();
        const lesson = (
          await lessonsOfStudent(input.hocVienId, mainClass)
        ).find((row) => keyOf(row) === keyOf({ ...input, lopId }));
        if (!lesson || lesson.off)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_NO_LESSON',
            'The class has no lesson at this time.',
            'ngay',
          );
        const values = {
          loai: BOOKING_ABSENCE,
          trangThai: BOOKING_ACTIVE,
          baoLuc: toldAt.toISOString(),
          nguoiTaoId: userId,
        };
        const find = () =>
          query()
            .selectFrom('eduDangKyBuoi')
            .select('id')
            .where('hocVienId', '=', input.hocVienId)
            .where('lopId', '=', lopId)
            .where('ngay', '=', input.ngay)
            .where('gioBatDau', '=', input.gioBatDau)
            .executeTakeFirst();
        const existing = await find();
        if (existing)
          await query()
            .updateTable('eduDangKyBuoi')
            .set({ ...values, nguoiRutId: null, rutLuc: null })
            .where('id', '=', Number(existing.id))
            .execute();
        else
          await query()
            .insertInto('eduDangKyBuoi')
            .values({
              ...values,
              hocVienId: input.hocVienId,
              lopId,
              ngay: input.ngay,
              gioBatDau: input.gioBatDau,
              createdAt: now.toISOString(),
            })
            .execute();
        return c.json({
          data: {
            id: Number((await find())?.id),
            dungHan: isNoticeOnTime(input.ngay, input.gioBatDau, toldAt),
          },
        });
      },
    );

    router.post(
      '/hocVien/baoNghi/rut',
      declare('Take back an absence notice', 'withdrawAbsenceNotice'),
      describeAudit({ resource: 'eduDangKyBuoi', action: 'withdrawAbsence' }),
      needs('edu.diemDanh', 'record'),
      apiValidator('json', WithdrawInput),
      async (c) => {
        const { id } = c.req.valid('json');
        const userId = currentUserId(c);
        const row = await query()
          .selectFrom('eduDangKyBuoi')
          .select(['hocVienId', 'lopId', 'ngay', 'gioBatDau', 'trangThai'])
          .where('id', '=', id)
          .where('loai', '=', BOOKING_ABSENCE)
          .executeTakeFirst();
        // An unknown id and a student out of scope answer the same.
        await openStudent(c, row ? Number(row.hocVienId) : 0);
        if (row && row.trangThai === BOOKING_ACTIVE) {
          if (
            await isMarked(
              Number(row.lopId),
              asText(row.ngay),
              asText(row.gioBatDau),
            )
          )
            throw alreadyMarked();
          await query()
            .updateTable('eduDangKyBuoi')
            .set({
              trangThai: BOOKING_WITHDRAWN,
              nguoiRutId: userId,
              rutLuc: new Date().toISOString(),
            })
            .where('id', '=', id)
            .execute();
        }
        return c.json({ data: { id } });
      },
    );

    return new Hono().route('/', router);
  }),
];
