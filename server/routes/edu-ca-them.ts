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

import { assertStudentWeeklyFree } from '../edu/ban-lich.js';
import { extraLessons } from '../edu/ca-them.js';
import { asText } from '../edu/names.js';
import { addDays, todayVn } from '../edu/so-du.js';
import {
  currentUserId,
  eduError,
  needs,
  policyOf,
  type EduEnv,
} from './edu-support.js';

/**
 * A second fixed lesson in the week (V-06), set on the record of the student by whoever edits it.
 *
 * - `POST /hocVien/caThem/xem {hocVienId}` the extra lessons of the student and the slots of the branch to choose from.
 * - `POST /hocVien/caThem/them {hocVienId, lopLichId, tuNgay, ghiChu?}` adds one, from today on.
 * - `POST /hocVien/caThem/ngung {id, tuNgay}` ends one from a date, today or later. Nothing is deleted.
 */
const Id = z.coerce.number().int().positive();
const StudentInput = z.object({ hocVienId: Id });
const AddInput = StudentInput.extend({
  lopLichId: Id,
  tuNgay: z.iso.date(),
  ghiChu: z.string().trim().max(500).optional(),
});
const EndInput = z.object({ id: Id, tuNgay: z.iso.date() });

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

const assertNotPast = (day: string): void => {
  if (day < todayVn())
    throw eduError(
      'INVALID_ARGUMENT',
      'EDU_DATE_IN_PAST',
      'The date cannot be before today.',
      'tuNgay',
    );
};

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();
    const query = () => database.connection().query;

    for (const path of [
      '/hocVien/caThem/xem',
      '/hocVien/caThem/them',
      '/hocVien/caThem/ngung',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );
    }

    /** The student, among those the caller may edit. */
    const openStudent = async (c: Context<EduEnv>, hocVienId: number) => {
      const student = await database
        .repository('eduHocVien')
        .withPolicy(policyOf(c, 'eduHocVien'))
        .findOne({ filter: { id: hocVienId } });
      if (!student)
        throw eduError(
          'NOT_FOUND',
          'EDU_STUDENT_NOT_FOUND',
          'Student not found.',
        );
      return student;
    };

    const slotsOfBranch = (coSoId: number) =>
      query()
        .selectFrom('eduLopLich as slot')
        .innerJoin('eduLop as lop', 'lop.id', 'slot.lopId')
        .select([
          'slot.id as lopLichId',
          'slot.lopId as lopId',
          'slot.thu as thu',
          'slot.gioBatDau as gioBatDau',
          'slot.gioKetThuc as gioKetThuc',
          'lop.ten as lop',
        ])
        .where('lop.coSoId', '=', coSoId)
        .execute();

    router.post(
      '/hocVien/caThem/xem',
      declare('The extra weekly lessons of a student', 'studentExtraLessons'),
      needs('edu.hocVien', 'manage'),
      apiValidator('json', StudentInput),
      async (c) => {
        const student = await openStudent(c, c.req.valid('json').hocVienId);
        const slots = (await slotsOfBranch(Number(student.coSoId))).map(
          (row) => ({
            lopLichId: Number(row.lopLichId),
            lopId: Number(row.lopId),
            lop: asText(row.lop),
            thu: Number(row.thu),
            gioBatDau: asText(row.gioBatDau),
            gioKetThuc: asText(row.gioKetThuc),
          }),
        );
        const current = await extraLessons(
          query(),
          { hocVienId: Number(student.id) },
          todayVn(),
        );
        const taken = new Set(current.map((row) => row.lopLichId));
        return c.json({
          data: {
            dangHoc: current.map((row) => ({
              id: row.id,
              lop: slots.find((s) => s.lopId === row.lopId)?.lop ?? '',
              thu: row.thu,
              gioBatDau: row.gioBatDau,
              tuNgay: row.tuNgay,
              denNgay: row.denNgay,
            })),
            chon: slots
              .filter(
                (slot) =>
                  slot.lopId !== Number(student.lopId) &&
                  !taken.has(slot.lopLichId),
              )
              .sort(
                (a, b) =>
                  a.thu - b.thu || a.gioBatDau.localeCompare(b.gioBatDau),
              ),
          },
        });
      },
    );

    router.post(
      '/hocVien/caThem/them',
      declare('Add an extra weekly lesson', 'addExtraLesson'),
      describeAudit({
        resource: 'eduCaThem',
        action: 'addExtraLesson',
        // The note is what a parent wrote about a child: it stays on the row.
        redact: { fields: ['ghiChu'] },
      }),
      needs('edu.hocVien', 'manage'),
      apiValidator('json', AddInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const student = await openStudent(c, input.hocVienId);
        assertNotPast(input.tuNgay);
        const slot = await query()
          .selectFrom('eduLopLich as slot')
          .innerJoin('eduLop as lop', 'lop.id', 'slot.lopId')
          .select([
            'slot.lopId as lopId',
            'lop.coSoId as coSoId',
            'slot.thu as thu',
            'slot.gioBatDau as gioBatDau',
            'slot.gioKetThuc as gioKetThuc',
          ])
          .where('slot.id', '=', input.lopLichId)
          .executeTakeFirst();
        if (!slot)
          throw eduError(
            'NOT_FOUND',
            'EDU_NO_LESSON',
            'This lesson is not in a timetable.',
          );
        if (Number(slot.coSoId) !== Number(student.coSoId))
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_STUDENT_OTHER_BRANCH',
            'The student does not belong to the branch of this class.',
            'lopLichId',
          );
        if (student.trangThai !== 'dang_hoc')
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_STUDENT_NOT_STUDYING',
            'The student is not studying.',
            'hocVienId',
          );
        if (Number(slot.lopId) === Number(student.lopId))
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_EXTRA_LESSON_EXISTS',
            'This is the class of the student.',
            'lopLichId',
          );
        const current = await extraLessons(
          query(),
          { hocVienId: input.hocVienId },
          input.tuNgay,
        );
        if (current.some((row) => row.lopLichId === input.lopLichId))
          throw eduError(
            'ALREADY_EXISTS',
            'EDU_EXTRA_LESSON_EXISTS',
            'The student already comes to this lesson.',
            'lopLichId',
          );
        // E-02: an extra lesson never falls at the time of a lesson the student already has every week.
        await assertStudentWeeklyFree(
          query(),
          input.hocVienId,
          {
            id: input.lopLichId,
            lopId: Number(slot.lopId),
            thu: Number(slot.thu),
            gioBatDau: asText(slot.gioBatDau),
            gioKetThuc: asText(slot.gioKetThuc),
          },
          input.tuNgay,
        );
        const createdAt = new Date().toISOString();
        await query()
          .insertInto('eduCaThem')
          .values({
            hocVienId: input.hocVienId,
            lopId: Number(slot.lopId),
            lopLichId: input.lopLichId,
            tuNgay: input.tuNgay,
            ghiChu: input.ghiChu || null,
            nguoiGhiId: userId,
            createdAt,
          })
          .execute();
        const created = await query()
          .selectFrom('eduCaThem')
          .select('id')
          .where('hocVienId', '=', input.hocVienId)
          .where('lopLichId', '=', input.lopLichId)
          .orderBy('id', 'desc')
          .limit(1)
          .executeTakeFirstOrThrow();
        return c.json({ data: { id: Number(created.id) } });
      },
    );

    router.post(
      '/hocVien/caThem/ngung',
      declare('End an extra weekly lesson from a date', 'endExtraLesson'),
      describeAudit({ resource: 'eduCaThem', action: 'endExtraLesson' }),
      needs('edu.hocVien', 'manage'),
      apiValidator('json', EndInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const row = await query()
          .selectFrom('eduCaThem')
          .select(['hocVienId', 'denNgay'])
          .where('id', '=', input.id)
          .executeTakeFirst();
        // An unknown id and a student out of scope answer the same.
        await openStudent(c, row ? Number(row.hocVienId) : 0);
        assertNotPast(input.tuNgay);
        const last = addDays(input.tuNgay, -1);
        // Only ever ends earlier: a lesson already ended is not reopened.
        if (row && (!row.denNgay || asText(row.denNgay) > last))
          await query()
            .updateTable('eduCaThem')
            .set({
              denNgay: last,
              nguoiNgungId: userId,
              ngungLuc: new Date().toISOString(),
            })
            .where('id', '=', input.id)
            .execute();
        return c.json({ data: { id: input.id } });
      },
    );

    return new Hono().route('/', router);
  }),
];
