import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponses,
  dataResponse,
  defineApiRoutes,
  describeRoute,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';
import { z } from 'zod';

import { SINH_NHAT_SO_NGAY } from '../../shared/edu-sinh-nhat.js';
import { anyOf } from '../edu/filters.js';
import { findBirthdays } from '../edu/sinh-nhat.js';
import { todayVn } from '../edu/so-du.js';
import { needs, policyOf, type EduEnv } from './edu-support.js';

/**
 * The birthdays of the coming week for the home page (D2-11). Like `/hocVien/ngaySinh` it needs `edu.hocVien` manage and
 * sees only the students of that action's record scope; it answers the day it is celebrated, never the birth year.
 */
export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use('/hocVien/sinhNhat', auth.required(), authz.middleware());

    router.post(
      '/hocVien/sinhNhat',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'List the students whose birthday is in the coming week',
        operationId: 'listUpcomingBirthdays',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.hocVien', 'manage'),
      async (c) => {
        const policy = policyOf(c, 'eduHocVien');
        const found = (
          await findBirthdays(database, todayVn(), SINH_NHAT_SO_NGAY)
        ).slice(0, 100);
        if (found.length === 0) return c.json({ data: { hocVien: [] } });
        const repository = database
          .repository('eduHocVien')
          .withPolicy(policy) as unknown as {
          findMany(arg: unknown): Promise<Record<string, unknown>[]>;
        };
        const rows = await repository.findMany({
          filter: anyOf(
            'id',
            found.map((item) => item.hocVienId),
          ),
          limit: found.length,
        });
        const visible = new Set(rows.map((row) => Number(row.id)));
        return c.json({
          data: {
            hocVien: found
              .filter((item) => visible.has(item.hocVienId))
              .map((item) => ({
                id: item.hocVienId,
                hoTen: item.hoTen,
                lopTen: item.lopTen,
                ngay: item.ngay,
              })),
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
