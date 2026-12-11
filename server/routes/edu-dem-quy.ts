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
  executeIdempotentMutation,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { buildSort } from '@nocobase/repository-input';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { asText } from '../edu/names.js';
import { balanceOf, fundOf, lockFund } from '../edu/so-quy.js';
import { addDays, todayVn } from '../edu/so-du.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  policyOf,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * Counting the cash of a fund (V-19).
 *
 * - `/soQuy/demQuy/ghi {quyId, soDem, lyDo?}` (`edu.soQuy` `manage`) records a count of a cash fund. The book figure is
 *   worked out under the lock of the fund and told only in the answer, so it cannot be copied into the count. A
 *   difference needs a reason. Nothing is corrected: the fund keeps its balance.
 * - `/soQuy/demQuy/tinhTrang {}` (`edu.soQuy` `view`) is the cash funds the caller sees, with the last count of each
 *   and whether it is more than 7 days old.
 */
const COUNT_EVERY_DAYS = 7;
const CASH = 'tien_mat';

const CountInput = z.object({
  quyId: z.coerce.number().int().positive(),
  soDem: z.number().int().min(0).max(2_000_000_000),
  lyDo: z.string().trim().max(500).optional(),
});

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

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of ['/soQuy/demQuy/ghi', '/soQuy/demQuy/tinhTrang'])
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );

    router.post(
      '/soQuy/demQuy/ghi',
      declare('Record a count of the cash in a fund', 'countCash'),
      describeAudit({
        resource: 'eduDemQuy',
        action: 'count',
        redact: { fields: ['lyDo'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.soQuy', 'manage'),
      apiValidator('json', CountInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = c.req.header('idempotency-key');
        if (!key)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_IDEMPOTENCY_KEY_REQUIRED',
            'An Idempotency-Key is required.',
          );
        const fundPolicy = policyOf(c, 'eduQuy');
        const allowed = async () => {
          await requiredPolicy(c, 'edu.soQuy', 'manage', 'eduSoQuy');
        };
        const result = await executeIdempotentMutation<{
          id: number;
          soDem: number;
          soSo: number;
          lech: number;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'soQuy/demQuy/ghi',
          input,
          authorize: allowed,
          authorizeReplay: allowed,
          execute: async (transaction) => {
            const seen = await transaction
              .repository('eduQuy')
              .withPolicy(fundPolicy)
              .findOne({ filter: { id: input.quyId } });
            const fund = seen
              ? await lockFund(transaction.query, input.quyId)
              : undefined;
            if (!fund)
              throw eduError(
                'NOT_FOUND',
                'EDU_FUND_NOT_FOUND',
                'Fund not found.',
                'quyId',
              );
            if (fund.loai !== CASH)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_COUNT_CASH_ONLY',
                'Only a cash fund is counted.',
                'quyId',
              );
            if (fund.trangThai !== 'hoat_dong')
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_FUND_CLOSED',
                'The fund is closed.',
                'quyId',
              );
            const soSo = await balanceOf(transaction.query, fund);
            const lech = input.soDem - soSo;
            if (lech !== 0 && !input.lyDo)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_COUNT_REASON_REQUIRED',
                'The count differs from the book. Say why.',
                'lyDo',
              );
            const last = await transaction.query
              .selectFrom('eduSoQuy')
              .select('id')
              .where('quyId', '=', fund.id)
              .orderBy('id', 'desc')
              .limit(1)
              .executeTakeFirst();
            const received = await transaction.query
              .selectFrom('eduSoQuy')
              .select('id')
              .where('quyDenId', '=', fund.id)
              .orderBy('id', 'desc')
              .limit(1)
              .executeTakeFirst();
            const lastEntry = Math.max(
              Number(last?.id ?? 0),
              Number(received?.id ?? 0),
            );
            await transaction.query
              .insertInto('eduDemQuy')
              .values({
                quyId: fund.id,
                ngay: todayVn(),
                soDem: input.soDem,
                soSo,
                lech,
                lyDo: lech !== 0 ? input.lyDo : null,
                chungTuCuoiId: lastEntry || null,
                nguoiDemId: userId,
                createdAt: new Date(),
              })
              .execute();
            const row = await transaction.query
              .selectFrom('eduDemQuy')
              .select('id')
              .where('quyId', '=', fund.id)
              .orderBy('id', 'desc')
              .limit(1)
              .executeTakeFirstOrThrow();
            return { id: Number(row.id), soDem: input.soDem, soSo, lech };
          },
        });
        noteAudit(c, 'eduDemQuy', result.data.id);
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/soQuy/demQuy/tinhTrang',
      declare('The cash funds and when each was last counted', 'cashCounts'),
      needs('edu.soQuy', 'view'),
      async (c) => {
        const rows = await database
          .repository('eduQuy')
          .withPolicy(policyOf(c, 'eduQuy'))
          .findMany({
            sort: buildSort((s) => [s.field('id').asc()]),
            limit: 200,
          });
        const funds = rows
          .map((row) => fundOf(row as Record<string, unknown>))
          .filter(
            (fund) => fund.loai === CASH && fund.trangThai === 'hoat_dong',
          );
        const q = database.connection().query;
        const today = todayVn();
        const quy = [];
        for (const fund of funds) {
          const last = await q
            .selectFrom('eduDemQuy')
            .select(['ngay', 'soDem', 'soSo', 'lech', 'lyDo'])
            .where('quyId', '=', fund.id)
            .orderBy('id', 'desc')
            .limit(1)
            .executeTakeFirst();
          // Never counted: the 7 days run from the day the fund was opened.
          const since = last ? asText(last.ngay) : fund.ngayBatDau;
          quy.push({
            quyId: fund.id,
            ten: fund.ten,
            quaHan: addDays(since, COUNT_EVERY_DAYS) < today,
            lanCuoi: last
              ? {
                  ngay: asText(last.ngay),
                  soDem: Number(last.soDem),
                  soSo: Number(last.soSo),
                  lech: Number(last.lech),
                  lyDo: last.lyDo == null ? null : asText(last.lyDo),
                }
              : null,
          });
        }
        return c.json({ data: { quy } });
      },
    );

    return new Hono().route('/', router);
  }),
];
