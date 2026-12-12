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

import { assertStudentFree, isStudentFree } from '../edu/ban-lich.js';
import {
  BOOKING_ACTIVE,
  BOOKING_MAKEUP,
  BOOKING_WITHDRAWN,
  lessonRef,
  rosterOf,
} from '../edu/danh-sach-buoi.js';
import { anyOf } from '../edu/filters.js';
import { asText } from '../edu/names.js';
import { readAllRows } from '../edu/read-all.js';
import { asBoolean, noMakeupAllowedOn } from '../edu/so-du.js';
import {
  currentUserId,
  eduError,
  needs,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * The list of the register (V-05), one for both screens.
 *
 * - `POST /buoiHoc/danhSachDiemDanh {buoiHocId}` the students of the lesson (`server/edu/danh-sach-buoi.ts`) and the
 *   marks saved. A student outside the caller's own scope shows a name and a level, nothing else.
 * - `POST /buoiHoc/timHocVienBu {buoiHocId, tuKhoa}` students of the same branch who may come to make up a lesson:
 *   name and level only.
 * - `POST /buoiHoc/themHocVienBu {buoiHocId, hocVienId}` puts one of them on the list; `/buoiHoc/boHocVienBu` takes
 *   them off while they have no mark.
 *
 * Every route first reads the lesson inside the caller's scope.
 */
const Id = z.coerce.number().int().positive();
const LessonInput = z.object({ buoiHocId: Id });
const SearchInput = LessonInput.extend({
  tuKhoa: z.string().trim().min(2).max(100),
});
const BookingInput = LessonInput.extend({ hocVienId: Id });

const SEARCH_LIMIT = 20;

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

/** "Đặng Thị" and "dang thi" find each other. */
const plain = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[đĐ]/gu, 'd')
    .toLowerCase();

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of [
      '/buoiHoc/danhSachDiemDanh',
      '/buoiHoc/timHocVienBu',
      '/buoiHoc/themHocVienBu',
      '/buoiHoc/boHocVienBu',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );
    }

    /** The lesson, read inside the caller's scope, with the branch of its class. */
    const openLesson = async (c: Context<EduEnv>, buoiHocId: number) => {
      const policy = await requiredPolicy(
        c,
        'edu.buoiHoc',
        'view',
        'eduBuoiHoc',
      );
      const row = await database
        .repository('eduBuoiHoc')
        .withPolicy(policy)
        .findOne({ filter: { id: buoiHocId } });
      if (!row)
        throw eduError(
          'NOT_FOUND',
          'EDU_SESSION_NOT_FOUND',
          'Session not found.',
        );
      const lesson = lessonRef(row);
      const lop = await database
        .connection()
        .query.selectFrom('eduLop')
        .select('coSoId')
        .where('id', '=', lesson.lopId)
        .executeTakeFirstOrThrow();
      return { lesson, coSoId: Number(lop.coSoId) };
    };

    router.post(
      '/buoiHoc/danhSachDiemDanh',
      declare('The students and marks of one register', 'sessionRegisterList'),
      needs('edu.diemDanh', 'view'),
      apiValidator('json', LessonInput),
      async (c) => {
        const { lesson, coSoId } = await openLesson(
          c,
          c.req.valid('json').buoiHocId,
        );
        const studentPolicy = await requiredPolicy(
          c,
          'edu.hocVien',
          'view',
          'eduHocVien',
        );
        const q = database.connection().query;
        const roster = await rosterOf(q, lesson);
        const ids = [...roster.keys()];
        const students = ids.length
          ? await q
              .selectFrom('eduHocVien')
              .select(['id', 'hoTen', 'levelKey', 'trangThai'])
              .where('id', 'in', ids)
              .execute()
          : [];
        const byId = new Map(students.map((row) => [Number(row.id), row]));
        const readable = new Map(
          (ids.length
            ? await readAllRows(
                database,
                'eduHocVien',
                studentPolicy,
                anyOf('id', ids),
                1000,
              )
            : []
          ).map((row) => [Number(row.id), row]),
        );
        const marks = await q
          .selectFrom('eduDiemDanh')
          .select(['id', 'hocVienId', 'trangThai', 'daLamBtvn', 'nhanXet'])
          .where('buoiHocId', '=', lesson.id)
          .execute();
        const branch = await q
          .selectFrom('eduCoSo')
          .select('vangKhongBuTuNgay')
          .where('id', '=', coSoId)
          .executeTakeFirst();
        return c.json({
          data: {
            // Whether this lesson may be marked "excused, no make-up" (E-03); the button is hidden otherwise.
            vangKhongBu: noMakeupAllowedOn(
              lesson.ngay,
              branch?.vangKhongBuTuNgay,
            ),
            hocVien: ids.flatMap((id) => {
              const student = byId.get(id);
              const entry = roster.get(id);
              if (!student || !entry) return [];
              const full = readable.get(id);
              return [
                {
                  id,
                  hoTen: asText(student.hoTen),
                  levelKey: asText(student.levelKey),
                  ma: asText(full?.ma),
                  nhomId:
                    entry.member && full?.nhomId ? Number(full.nhomId) : null,
                  soBuoiConLai: full ? Number(full.soBuoiConLai) : null,
                  hocThu: entry.trial,
                  baoNghi: entry.notice,
                  hocBu: entry.booked && !entry.member && !entry.extra,
                  // The line of a student on hold is kept as it is.
                  chiDoc: entry.marked && student.trangThai === 'tam_nghi',
                },
              ];
            }),
            diemDanh: marks.map((row) => ({
              id: Number(row.id),
              hocVienId: Number(row.hocVienId),
              trangThai: asText(row.trangThai),
              daLamBtvn: asBoolean(row.daLamBtvn),
              nhanXet: asText(row.nhanXet),
            })),
          },
        });
      },
    );

    router.post(
      '/buoiHoc/timHocVienBu',
      declare('Find a student who comes to make up', 'findMakeUpStudent'),
      needs('edu.diemDanh', 'record'),
      apiValidator('json', SearchInput),
      async (c) => {
        const input = c.req.valid('json');
        const { lesson, coSoId } = await openLesson(c, input.buoiHocId);
        const q = database.connection().query;
        const roster = await rosterOf(q, lesson);
        const branch = await q
          .selectFrom('eduHocVien')
          .select(['id', 'hoTen', 'levelKey'])
          .where('coSoId', '=', coSoId)
          .where('trangThai', '=', 'dang_hoc')
          .execute();
        const wanted = plain(input.tuKhoa);
        const matches = branch
          .map((row) => ({
            id: Number(row.id),
            hoTen: asText(row.hoTen),
            levelKey: asText(row.levelKey),
          }))
          .filter(
            (row) => !roster.has(row.id) && plain(row.hoTen).includes(wanted),
          )
          .sort((a, b) => a.hoTen.localeCompare(b.hoTen, 'vi'));
        // E-02 PR2: a student with another lesson at that time is not offered; the count says how many were left out.
        const times = await q
          .selectFrom('eduBuoiHoc')
          .select('gioKetThuc')
          .where('id', '=', input.buoiHocId)
          .executeTakeFirstOrThrow();
        const target = {
          ngay: lesson.ngay,
          gioBatDau: lesson.gioBatDau,
          gioKetThuc: asText(times.gioKetThuc),
          lopId: lesson.lopId,
          buoiHocId: input.buoiHocId,
        };
        const hocVien = [];
        let soBan = 0;
        for (const row of matches) {
          if (hocVien.length >= SEARCH_LIMIT) break;
          if (await isStudentFree(q, row.id, target)) hocVien.push(row);
          else soBan += 1;
        }
        return c.json({ data: { hocVien, soBan } });
      },
    );

    const bookingOf = (
      lesson: { lopId: number; ngay: string; gioBatDau: string },
      hocVienId: number,
    ) =>
      database
        .connection()
        .query.selectFrom('eduDangKyBuoi')
        .select(['id', 'trangThai', 'loai'])
        .where('hocVienId', '=', hocVienId)
        .where('lopId', '=', lesson.lopId)
        .where('ngay', '=', lesson.ngay)
        .where('gioBatDau', '=', lesson.gioBatDau)
        .executeTakeFirst();

    router.post(
      '/buoiHoc/themHocVienBu',
      declare('Add a make-up student to a register', 'addMakeUpStudent'),
      describeAudit({ resource: 'eduDangKyBuoi', action: 'addMakeUpStudent' }),
      needs('edu.diemDanh', 'record'),
      apiValidator('json', BookingInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const { lesson, coSoId } = await openLesson(c, input.buoiHocId);
        const q = database.connection().query;
        const student = await q
          .selectFrom('eduHocVien')
          .select(['coSoId', 'trangThai'])
          .where('id', '=', input.hocVienId)
          .executeTakeFirst();
        if (!student)
          throw eduError(
            'NOT_FOUND',
            'EDU_STUDENT_NOT_FOUND',
            'Student not found.',
          );
        if (Number(student.coSoId) !== coSoId)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_STUDENT_OTHER_BRANCH',
            'The student does not belong to the branch of this class.',
            'hocVienId',
          );
        if (student.trangThai !== 'dang_hoc')
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_STUDENT_NOT_STUDYING',
            'The student is not studying.',
            'hocVienId',
          );
        const roster = await rosterOf(q, lesson);
        // Already on the list (a student of the class, or added before): nothing to write.
        if (!roster.has(input.hocVienId)) {
          // E-02: never a make-up at the time of another lesson of the student (their own class first of all).
          const times = await q
            .selectFrom('eduBuoiHoc')
            .select('gioKetThuc')
            .where('id', '=', input.buoiHocId)
            .executeTakeFirstOrThrow();
          await assertStudentFree(q, input.hocVienId, {
            ngay: lesson.ngay,
            gioBatDau: lesson.gioBatDau,
            gioKetThuc: asText(times.gioKetThuc),
            lopId: lesson.lopId,
            buoiHocId: input.buoiHocId,
          });
          const existing = await bookingOf(lesson, input.hocVienId);
          if (existing)
            await q
              .updateTable('eduDangKyBuoi')
              .set({
                loai: BOOKING_MAKEUP,
                trangThai: BOOKING_ACTIVE,
                nguoiTaoId: userId,
                nguoiRutId: null,
                rutLuc: null,
              })
              .where('id', '=', Number(existing.id))
              .execute();
          else
            await q
              .insertInto('eduDangKyBuoi')
              .values({
                hocVienId: input.hocVienId,
                lopId: lesson.lopId,
                ngay: lesson.ngay,
                gioBatDau: lesson.gioBatDau,
                loai: BOOKING_MAKEUP,
                trangThai: BOOKING_ACTIVE,
                nguoiTaoId: userId,
                createdAt: new Date().toISOString(),
              })
              .execute();
        }
        return c.json({ data: { hocVienId: input.hocVienId } });
      },
    );

    router.post(
      '/buoiHoc/boHocVienBu',
      declare('Take a make-up student off a register', 'removeMakeUpStudent'),
      describeAudit({
        resource: 'eduDangKyBuoi',
        action: 'removeMakeUpStudent',
      }),
      needs('edu.diemDanh', 'record'),
      apiValidator('json', BookingInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const { lesson } = await openLesson(c, input.buoiHocId);
        const q = database.connection().query;
        const roster = await rosterOf(q, lesson);
        if (roster.get(input.hocVienId)?.marked)
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_ALREADY_MARKED',
            'This student already has a mark on this register.',
          );
        const booking = await bookingOf(lesson, input.hocVienId);
        if (
          booking &&
          booking.loai === BOOKING_MAKEUP &&
          booking.trangThai === BOOKING_ACTIVE
        )
          await q
            .updateTable('eduDangKyBuoi')
            .set({
              trangThai: BOOKING_WITHDRAWN,
              nguoiRutId: userId,
              rutLuc: new Date().toISOString(),
            })
            .where('id', '=', Number(booking.id))
            .execute();
        return c.json({ data: { hocVienId: input.hocVienId } });
      },
    );

    return new Hono().route('/', router);
  }),
];
