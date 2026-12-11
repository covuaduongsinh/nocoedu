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

import { readAllWithPolicy } from '../edu/bao-cao.js';
import { asText } from '../edu/names.js';
import { todayVn } from '../edu/so-du.js';
import { needs, policyOf, type EduEnv } from './edu-support.js';

/**
 * How full each class is (V-21), for the classes the caller sees: `dangHoc` studying students — those whose class it
 * is and those who take an extra shift there (V-06), each once; a trial or a make-up lesson is not counted — and
 * `toiDa`, empty for no limit. Counts only.
 */
export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use('/lop/siSo', auth.required(), authz.middleware());

    router.post(
      '/lop/siSo',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'How full each class is',
        operationId: 'classSizes',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.lop', 'view'),
      async (c) => {
        const classes = await readAllWithPolicy(
          database,
          'eduLop',
          policyOf(c, 'eduLop'),
        );
        const q = database.connection().query;
        const members = new Map<number, Set<number>>(
          classes.map((row) => [Number(row.id), new Set<number>()]),
        );
        const own = await q
          .selectFrom('eduHocVien')
          .select(['id', 'lopId'])
          .where('trangThai', '=', 'dang_hoc')
          .where('lopId', 'is not', null)
          .execute();
        for (const row of own)
          members.get(Number(row.lopId))?.add(Number(row.id));
        const today = todayVn();
        const extra = await q
          .selectFrom('eduCaThem')
          .innerJoin('eduHocVien', 'eduHocVien.id', 'eduCaThem.hocVienId')
          .select([
            'eduCaThem.hocVienId as hocVienId',
            'eduCaThem.lopId as lopId',
            'eduCaThem.denNgay as denNgay',
          ])
          .where('eduHocVien.trangThai', '=', 'dang_hoc')
          .execute();
        for (const row of extra)
          if (row.denNgay == null || asText(row.denNgay) >= today)
            members.get(Number(row.lopId))?.add(Number(row.hocVienId));
        return c.json({
          data: {
            rows: classes.map((row) => ({
              lopId: Number(row.id),
              dangHoc: members.get(Number(row.id))?.size ?? 0,
              toiDa: row.siSoToiDa == null ? null : Number(row.siSoToiDa),
            })),
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
