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
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { isStudentFree } from '../edu/ban-lich.js';
import { BOOKING_ACTIVE } from '../edu/danh-sach-buoi.js';
import { asText } from '../edu/names.js';
import { addDays, todayVn } from '../edu/so-du.js';
import { eduError, needs, requiredPolicy, type EduEnv } from './edu-support.js';

/**
 * Make-up suggestions for one student (E-02 PR2 of `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`):
 * `POST /hocVien/goiYBuoiBu {hocVienId}` lists the sessions of the other classes of the student's branch, from today to
 * 14 days ahead, that are not called off, that the caller may see, that the student is not already on, and that do not
 * clash with any lesson of the student. Booking one goes through `/buoiHoc/themHocVienBu`, which checks the same again:
 * there is no way around the check.
 *
 * Only sessions that exist are offered: a make-up is booked on a session, and the machine creates them 14 days ahead.
 */
const DAYS_AHEAD = 14;
const MAX_SUGGESTIONS = 30;

const Input = z.object({ hocVienId: z.coerce.number().int().positive() });

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use(
      '/hocVien/goiYBuoiBu',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 4 * 1024 }),
    );

    router.post(
      '/hocVien/goiYBuoiBu',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Sessions a student may make up a lesson in',
        operationId: 'suggestMakeUpSessions',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.diemDanh', 'record'),
      apiValidator('json', Input),
      async (c) => {
        const { hocVienId } = c.req.valid('json');
        const studentPolicy = await requiredPolicy(
          c,
          'edu.hocVien',
          'view',
          'eduHocVien',
        );
        const student = await database
          .repository('eduHocVien')
          .withPolicy(studentPolicy)
          .findOne({ filter: { id: hocVienId } });
        if (!student)
          throw eduError(
            'NOT_FOUND',
            'EDU_STUDENT_NOT_FOUND',
            'Student not found.',
          );
        if (student.trangThai !== 'dang_hoc' || student.coSoId == null)
          return c.json({ data: { buoi: [] } });
        const sessionPolicy = await requiredPolicy(
          c,
          'edu.buoiHoc',
          'view',
          'eduBuoiHoc',
        );
        const q = database.connection().query;
        const from = todayVn();
        const to = addDays(from, DAYS_AHEAD);
        const ownClass = student.lopId == null ? null : Number(student.lopId);
        const rows = await q
          .selectFrom('eduBuoiHoc as buoi')
          .innerJoin('eduLop as lop', 'lop.id', 'buoi.lopId')
          .select([
            'buoi.id as id',
            'buoi.lopId as lopId',
            'buoi.ngay as ngay',
            'buoi.gioBatDau as gioBatDau',
            'buoi.gioKetThuc as gioKetThuc',
            'lop.ten as tenLop',
            'lop.levelKey as levelKey',
          ])
          .where('lop.coSoId', '=', Number(student.coSoId))
          .where('lop.trangThai', '=', 'dang_mo')
          .where('buoi.ngay', '>=', from)
          .where('buoi.ngay', '<=', to)
          .where('buoi.trangThai', 'not in', ['hoan', 'huy', 'da_diem_danh'])
          .execute();
        const booked = await q
          .selectFrom('eduDangKyBuoi')
          .select(['lopId', 'ngay', 'gioBatDau'])
          .where('hocVienId', '=', hocVienId)
          .where('trangThai', '=', BOOKING_ACTIVE)
          .where('ngay', '>=', from)
          .execute();
        const bookedKeys = new Set(
          booked.map(
            (row) =>
              `${Number(row.lopId)}|${asText(row.ngay).slice(0, 10)}|${asText(row.gioBatDau)}`,
          ),
        );
        const candidates = rows
          .map((row) => ({
            buoiHocId: Number(row.id),
            lopId: Number(row.lopId),
            tenLop: asText(row.tenLop),
            levelKey: asText(row.levelKey),
            ngay: asText(row.ngay).slice(0, 10),
            gioBatDau: asText(row.gioBatDau),
            gioKetThuc: asText(row.gioKetThuc),
          }))
          .filter(
            (row) =>
              row.lopId !== ownClass &&
              !bookedKeys.has(`${row.lopId}|${row.ngay}|${row.gioBatDau}`),
          )
          .sort(
            (a, b) =>
              a.ngay.localeCompare(b.ngay) ||
              a.gioBatDau.localeCompare(b.gioBatDau) ||
              a.tenLop.localeCompare(b.tenLop, 'vi'),
          );
        const sessions = database
          .repository('eduBuoiHoc')
          .withPolicy(sessionPolicy);
        const buoi = [];
        for (const row of candidates) {
          if (buoi.length >= MAX_SUGGESTIONS) break;
          if (
            !(await isStudentFree(q, hocVienId, {
              ...row,
              buoiHocId: row.buoiHocId,
            }))
          )
            continue;
          // Only a session the caller may open: its class name is shown.
          if (!(await sessions.findOne({ filter: { id: row.buoiHocId } })))
            continue;
          buoi.push(row);
        }
        return c.json({ data: { buoi } });
      },
    );

    return new Hono().route('/', router);
  }),
];
