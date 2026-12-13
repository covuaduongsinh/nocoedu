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

import { MONTH_PATTERN } from '../edu/cham-cong.js';
import { payslipOf } from '../edu/phieu-luong.js';
import { currentUserId, eduError, needs, type EduEnv } from './edu-support.js';

/**
 * The payslip of a coach (E-08): the same numbers as the pay table of the month, each line explained as a sentence
 * (`server/edu/phieu-luong.ts`) and the total in words, to print or look at before the transfer.
 *
 * - `POST /phieuLuong/xem {thang, userId}`: any coach, for who reads the pay (`edu.luong` `view`: the administrator and
 *   the accountant). A branch manager and a coach are refused.
 * - `POST /phieuLuong/cuaToi {thang}`: the signed-in coach's own, with no right on `edu.luong`, like `/chamCong/cuaToi`
 *   which already gives a coach their own totals. It never takes a user id, so it cannot answer for anyone else.
 *
 * A person with no coach profile has no payslip: 404. Reads only; nothing is written.
 */
const Month = z.string().regex(MONTH_PATTERN);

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

const noPayslip = () =>
  eduError(
    'NOT_FOUND',
    'EDU_PAYSLIP_NOT_FOUND',
    'This person has no coach profile.',
  );

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use(
      '/phieuLuong/*',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 4 * 1024 }),
    );

    router.post(
      '/phieuLuong/xem',
      declare('Payslip of a coach for a month', 'coachPayslip'),
      needs('edu.luong', 'view'),
      apiValidator(
        'json',
        z.object({ thang: Month, userId: z.string().min(1).max(64) }),
      ),
      async (c) => {
        const { thang, userId } = c.req.valid('json');
        const slip = await payslipOf(
          database.connection().query,
          thang,
          userId,
        );
        if (!slip) throw noPayslip();
        return c.json({ data: slip });
      },
    );

    router.post(
      '/phieuLuong/cuaToi',
      declare('Payslip of the signed-in coach for a month', 'myPayslip'),
      apiValidator('json', z.object({ thang: Month })),
      async (c) => {
        const { thang } = c.req.valid('json');
        const slip = await payslipOf(
          database.connection().query,
          thang,
          currentUserId(c),
        );
        if (!slip) throw noPayslip();
        return c.json({ data: slip });
      },
    );

    return new Hono().route('/', router);
  }),
];
