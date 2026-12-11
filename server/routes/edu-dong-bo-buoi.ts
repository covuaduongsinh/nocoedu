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
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { applySync, planSync, type SyncPlan } from '../edu/dong-bo-buoi.js';
import { asText } from '../edu/names.js';
import { readAllRows } from '../edu/read-all.js';
import { todayVn } from '../edu/so-du.js';
import { createMissing, upcomingDays } from '../edu/tao-buoi.js';
import { eduError, needs, requiredPolicy, type EduEnv } from './edu-support.js';

/**
 * `POST /lop/dongBoBuoi {lopId, tuNgay, hlv?: {cu, moi}, apDung}` — what the timetable or coach of a class, as changed,
 * does to the sessions the night job already created from `tuNgay` on (V-07, part 2). `apDung: false` only shows it.
 *
 * `POST /lop/chuaCoHlv` — the open classes with no main coach: their sessions are created without one.
 */
const Coach = z.string().trim().min(1).max(64).nullable();
const SyncInput = z.object({
  lopId: z.coerce.number().int().positive(),
  tuNgay: z.iso.date(),
  hlv: z.object({ cu: Coach, moi: Coach }).optional(),
  apDung: z.boolean(),
});

const view = (plan: SyncPlan) => ({
  sua: plan.sua.length,
  bo: plan.bo.length,
  vuong: plan.vuong,
});

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of ['/lop/dongBoBuoi', '/lop/chuaCoHlv']) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );
    }

    router.post(
      '/lop/chuaCoHlv',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Open classes with no main coach',
        operationId: 'classesWithoutCoach',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.lop', 'manage'),
      async (c) => {
        const classes = await readAllRows(
          database,
          'eduLop',
          await requiredPolicy(c, 'edu.lop', 'manage', 'eduLop'),
          { trangThai: 'dang_mo' },
          1000,
        );
        return c.json({
          data: {
            lop: classes
              .filter((row) => !row.hlvId)
              .map((row) => asText(row.ten)),
          },
        });
      },
    );

    router.post(
      '/lop/dongBoBuoi',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Bring the sessions created in advance in step with a class',
        operationId: 'syncClassSessions',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      describeAudit({ resource: 'eduBuoiHoc', action: 'syncClassSessions' }),
      needs('edu.lop', 'manage'),
      apiValidator('json', SyncInput),
      async (c) => {
        const input = c.req.valid('json');
        const today = todayVn();
        if (input.tuNgay < today)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_DATE_IN_PAST',
            'The date cannot be before today.',
            'tuNgay',
          );
        const lop = await database
          .repository('eduLop')
          .withPolicy(await requiredPolicy(c, 'edu.lop', 'manage', 'eduLop'))
          .findOne({ filter: { id: input.lopId } });
        if (!lop)
          throw eduError(
            'NOT_FOUND',
            'EDU_CLASS_NOT_FOUND',
            'Class not found.',
          );
        // Applied only after the class holds the new coach: this route never chooses who teaches.
        if (input.apDung && input.hlv && (lop.hlvId ?? null) !== input.hlv.moi)
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_COACH_NOT_SAVED',
            'Save the new coach on the class first.',
            'hlv',
          );
        if (!input.apDung) {
          const plan = await planSync(database.connection().query, input);
          return c.json({ data: { ...view(plan), tao: 0 } });
        }
        const data = await database.transaction(async (connection) => {
          const plan = await planSync(connection.query, input);
          await applySync(connection.query, plan);
          // The lessons on their new days are there at once, not only after the next night.
          const branch = await connection.query
            .selectFrom('eduCoSo')
            .select('tuTaoBuoiTuNgay')
            .where('id', '=', Number(lop.coSoId))
            .executeTakeFirst();
          const tao =
            lop.trangThai === 'dang_mo'
              ? await createMissing(
                  connection.query,
                  { id: input.lopId, hlvId: lop.hlvId },
                  upcomingDays(today, branch?.tuTaoBuoiTuNgay).filter(
                    (day) => day >= input.tuNgay,
                  ),
                )
              : 0;
          return { ...view(plan), tao };
        });
        return c.json({ data });
      },
    );

    return new Hono().route('/', router);
  }),
];
