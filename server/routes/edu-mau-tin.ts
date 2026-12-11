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

import { FREEZE_ACTIVE } from '../edu/bao-luu.js';
import { readRenewalCycles } from '../edu/chu-ky-tai-tuc.js';
import { LEVELS } from '../edu/levels.js';
import { asText } from '../edu/names.js';
import { addDays, isPresentStatus, todayVn } from '../edu/so-du.js';
import { readMarks } from '../edu/vang-lien-tiep-doc.js';
import { summarizeAttendance } from '../edu/vang-lien-tiep.js';
import { eduError, needs, requiredPolicy, type EduEnv } from './edu-support.js';

/** How far back the progress told to a family looks. */
const PROGRESS_DAYS = 60;
const LEVEL_UP_DAYS = 180;

/**
 * `POST /mauTin/duLieu` (V-14): the facts about one child that a ready-made message may use. For whoever may record a
 * care talk and may see the child. No amount of money, no score of attitude, no note of a coach.
 */
export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use(
      '/mauTin/duLieu',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 1024 }),
    );
    router.post(
      '/mauTin/duLieu',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'The facts about a child used by the ready-made messages',
        operationId: 'readMessageFacts',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.chamSoc', 'record'),
      apiValidator(
        'json',
        z.object({ hocVienId: z.coerce.number().int().positive() }),
      ),
      async (c) => {
        const { hocVienId } = c.req.valid('json');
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
        if (!student) {
          throw eduError(
            'NOT_FOUND',
            'EDU_STUDENT_NOT_FOUND',
            'Student not found.',
          );
        }
        const connection = database.connection();
        const q = connection.query;
        const today = todayVn();
        const from = addDays(today, -PROGRESS_DAYS);
        const marks =
          (await readMarks(q, [hocVienId], from, today)).get(hocVienId) ?? [];
        const own = marks.filter((mark) => !mark.tuLark);
        const homework = await q
          .selectFrom('eduDiemDanh')
          .innerJoin('eduBuoiHoc', 'eduBuoiHoc.id', 'eduDiemDanh.buoiHocId')
          .select(['eduDiemDanh.daLamBtvn as daLamBtvn'])
          .where('eduDiemDanh.hocVienId', '=', hocVienId)
          .where('eduBuoiHoc.ngay', '>=', from)
          .where('eduBuoiHoc.ngay', '<=', today)
          .execute();
        const levelUp = await q
          .selectFrom('eduHocVienLenCap')
          .select(['denLevelKey'])
          .where('hocVienId', '=', hocVienId)
          .where('ngay', '>=', addDays(today, -LEVEL_UP_DAYS))
          .orderBy('ngay', 'desc')
          .executeTakeFirst();
        const trial = await q
          .selectFrom('eduHocThu')
          .leftJoin('eduLop', 'eduLop.id', 'eduHocThu.lopId')
          .select([
            'eduHocThu.ngay as ngay',
            'eduHocThu.gio as gio',
            'eduLop.ten as lop',
          ])
          .where('eduHocThu.hocVienId', '=', hocVienId)
          .where('eduHocThu.trangThai', '=', 'da_hen')
          .where('eduHocThu.ngay', '>=', today)
          .orderBy('eduHocThu.ngay', 'asc')
          .executeTakeFirst();
        const freeze = await q
          .selectFrom('eduBaoLuu')
          .select(['hanCuoi'])
          .where('hocVienId', '=', hocVienId)
          .where('trangThai', '=', FREEZE_ACTIVE)
          .executeTakeFirst();
        const cycle = (await readRenewalCycles(connection, [hocVienId])).get(
          hocVienId,
        );
        return c.json({
          data: {
            ten: asText(student.hoTen),
            soBuoiConLai: Number(student.soBuoiConLai ?? 0),
            dotChuaThu: Boolean(cycle?.dotChuaThu),
            buoiHoc: own.length,
            buoiCoMat: own.filter((m) => isPresentStatus(m.trangThai)).length,
            baiTap: homework.filter(
              (row) => row.daLamBtvn === true || Number(row.daLamBtvn) === 1,
            ).length,
            capDoMoi:
              LEVELS.find((l) => l.key === asText(levelUp?.denLevelKey ?? ''))
                ?.title ?? null,
            ngayVangCuoi: summarizeAttendance(marks, [], today).ngayVangCuoi,
            hocThu: trial
              ? {
                  ngay: asText(trial.ngay),
                  gio: asText(trial.gio ?? '').slice(0, 5) || null,
                  lop: asText(trial.lop ?? '') || null,
                }
              : null,
            hanBaoLuu: freeze ? asText(freeze.hanCuoi) : null,
          },
        });
      },
    );
    return new Hono().route('/', router);
  }),
];
