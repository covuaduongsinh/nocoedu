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
import { buildFilter } from '@nocobase/repository-input';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { readForecast } from '../edu/du-bao-thu-doc.js';
import { MAX_WEEKS, weekStart, weeklyBuckets } from '../edu/du-bao-thu.js';
import { asText } from '../edu/names.js';
import { readAllRows } from '../edu/read-all.js';
import { todayVn } from '../edu/so-du.js';
import { addDays } from '../edu/thu-dot.js';
import { needs, optionalPolicy, policyOf, type EduEnv } from './edu-support.js';

/**
 * The collection forecast (D1-07). `POST /hocPhi/duBao` says, for the students studying who the caller sees
 * (`edu.hocVien`), who runs out of sessions in the next `soTuan` weeks (Monday-based, the first week is the one of
 * today) and how much is expected, by week and student. The run-out day and the money rules are in
 * `server/edu/du-bao-thu.ts`; the sessions to come follow the timetable of the class minus holidays and called-off
 * sessions, and the balance counts the instalments waiting to be credited.
 *
 * The days are seen by everyone who sees the students (a coach); the money only by a caller who also sees packages and
 * payments (`edu.goiHoc` and `edu.thanhToan`, `view`): without both, `coTien` is false and no amount is returned.
 */
const Id = z.coerce.number().int().positive();
const Input = z.object({
  soTuan: z.coerce.number().int().min(1).max(MAX_WEEKS).default(4),
  coSoId: Id.optional(),
  lopId: Id.optional(),
  trang: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

/** The most students one forecast reads, as the other whole-club reports. */
const MAX_STUDENTS = 5000;

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use(
      '/hocPhi/duBao',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 16 * 1024 }),
    );

    router.post(
      '/hocPhi/duBao',
      describeRoute({
        tags: ['NocoEdu', 'HocPhi'],
        summary: 'Forecast who runs out of sessions and the tuition expected',
        operationId: 'collectionForecast',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.hocVien', 'view'),
      apiValidator('json', Input),
      async (c) => {
        const { soTuan, coSoId, lopId, trang, limit } = c.req.valid('json');
        const studentPolicy = policyOf(c, 'eduHocVien');
        const [payPolicy, packagePolicy] = await Promise.all([
          optionalPolicy(c, 'edu.thanhToan', 'view', 'eduThanhToan'),
          optionalPolicy(c, 'edu.goiHoc', 'view', 'eduGoiHoc'),
        ]);
        const withMoney = Boolean(payPolicy && packagePolicy);
        const today = todayVn();
        const filter = buildFilter((f) =>
          f.and([
            f.string('trangThai').eq('dang_hoc'),
            ...(coSoId ? [f.number('coSoId').eq(coSoId)] : []),
            ...(lopId ? [f.number('lopId').eq(lopId)] : []),
          ]),
        );
        const students = await readAllRows(
          database,
          'eduHocVien',
          studentPolicy,
          filter,
          MAX_STUDENTS,
        );
        const forecast = await readForecast(
          database.connection().query,
          students.map((row) => ({
            id: Number(row.id),
            lopId: row.lopId == null ? null : Number(row.lopId),
            coSoId: row.coSoId == null ? null : Number(row.coSoId),
            soBuoiConLai: Number(row.soBuoiConLai ?? 0),
          })),
          today,
          { withMoney },
        );
        const lastDay = addDays(weekStart(today), soTuan * 7 - 1);
        const entries = students.flatMap((row) => {
          const found = forecast.nhanDinh.get(Number(row.id));
          return found && found.hetBuoi.trangThai === 'co_ngay'
            ? [{ id: Number(row.id), ngay: found.hetBuoi.ngay, row, found }]
            : [];
        });
        const inWindow = entries.filter((e) => e.ngay <= lastDay);
        const overdue = students.filter(
          (row) =>
            forecast.nhanDinh.get(Number(row.id))?.hetBuoi.trangThai ===
            'qua_han',
        );
        const noSchedule = students.filter(
          (row) =>
            forecast.nhanDinh.get(Number(row.id))?.hetBuoi.trangThai ===
            'khong_lich',
        ).length;
        const detail = [
          ...overdue.map((row) => ({ row, ngay: null as string | null })),
          ...inWindow
            .sort((a, b) => a.ngay.localeCompare(b.ngay) || a.id - b.id)
            .map((e) => ({ row: e.row, ngay: e.ngay as string | null })),
        ];
        const offset = (trang - 1) * limit;
        const bucketEntries = inWindow.map((e) => ({
          ngay: e.ngay,
          soTien: e.found.soTien,
        }));
        return c.json({
          data: {
            soTuan,
            coTien: withMoney,
            coLichNghi: forecast.coLichNghi,
            tongHocVien: students.length,
            quaHan: overdue.length,
            khongCoLich: noSchedule,
            tuan: weeklyBuckets(bucketEntries, today, soTuan).map((week) =>
              withMoney ? week : { tuan: week.tuan, soHocVien: week.soHocVien },
            ),
            tong: detail.length,
            hocVien: detail
              .slice(offset, offset + limit)
              .map(({ row, ngay }) => {
                const found = forecast.nhanDinh.get(Number(row.id));
                return {
                  id: Number(row.id),
                  ma: asText(row.ma),
                  hoTen: asText(row.hoTen),
                  lopId: row.lopId == null ? null : Number(row.lopId),
                  soBuoiConLai: Number(row.soBuoiConLai ?? 0),
                  choCong: found?.choCong ?? 0,
                  ngayHetBuoi: ngay,
                  ...(withMoney ? { duKienThu: found?.soTien ?? null } : {}),
                };
              }),
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
