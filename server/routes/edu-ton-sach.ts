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
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { readAllWithPolicy } from '../edu/bao-cao.js';
import { todayVn } from '../edu/so-du.js';
import { stockOf } from '../edu/ton-sach.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * Books on the shelf (V-23).
 *
 * - `/tonSach/xem` (`edu.phatSach` `view`): the figures of the branches the caller sees.
 * - `/tonSach/ghi` (`edu.phatSach` `manage`): books coming in, a count, or a move to another branch (two rows at once).
 *   The branch written to — the one the books leave, for a move — must be one the caller sees.
 * - `/phatSach/huy` (the administrator, like voiding money): a handout made by mistake, with a reason. The book goes
 *   back on the shelf and its price back to the student's book fund.
 */
const Id = z.coerce.number().int().positive();

const StockInput = z.object({
  sachId: Id,
  coSoId: Id,
  loai: z.enum(['nhap', 'kiem_ke', 'chuyen']),
  soLuong: z.number().int().min(0).max(100_000),
  denCoSoId: Id.optional(),
  ghiChu: z.string().trim().max(500).optional(),
});

const VoidInput = z.object({
  id: Id,
  lyDo: z.string().trim().min(3).max(500),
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

    for (const path of ['/tonSach/xem', '/tonSach/ghi', '/phatSach/huy'])
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );

    const myBranches = async (c: Context<EduEnv>): Promise<number[]> => {
      const policy = await requiredPolicy(c, 'edu.coSo', 'view', 'eduCoSo');
      const rows = await readAllWithPolicy(database, 'eduCoSo', policy);
      return rows.map((row) => Number(row.id));
    };

    router.post(
      '/tonSach/xem',
      declare('Books on the shelf of each branch', 'bookStock'),
      needs('edu.phatSach', 'view'),
      async (c) => {
        const rows = await stockOf(
          database.connection().query,
          await myBranches(c),
        );
        return c.json({ data: { rows } });
      },
    );

    router.post(
      '/tonSach/ghi',
      declare('Record books coming in, a count or a move', 'recordBookStock'),
      describeAudit({
        resource: 'eduTonSach',
        action: 'record',
        resolveTargets: auditedTargets,
      }),
      needs('edu.phatSach', 'manage'),
      apiValidator('json', StockInput),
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
        if (input.loai !== 'kiem_ke' && input.soLuong === 0)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_STOCK_QUANTITY',
            'Say how many books.',
            'soLuong',
          );
        const to = input.loai === 'chuyen' ? input.denCoSoId : undefined;
        if (input.loai === 'chuyen' && (!to || to === input.coSoId))
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_STOCK_TARGET',
            'Choose the other branch.',
            'denCoSoId',
          );
        const allowed = async () => {
          if (!(await myBranches(c)).includes(input.coSoId))
            throw eduError(
              'NOT_FOUND',
              'EDU_BRANCH_NOT_FOUND',
              'Branch not found.',
              'coSoId',
            );
        };
        const result = await executeIdempotentMutation<{ id: number }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'tonSach/ghi',
          input,
          authorize: allowed,
          authorizeReplay: allowed,
          execute: async (transaction) => {
            const q = transaction.query;
            const book = await q
              .selectFrom('eduSach')
              .select('id')
              .where('id', '=', input.sachId)
              .executeTakeFirst();
            if (!book)
              throw eduError(
                'NOT_FOUND',
                'EDU_BOOK_NOT_FOUND',
                'Book not found.',
                'sachId',
              );
            if (
              to &&
              !(await q
                .selectFrom('eduCoSo')
                .select('id')
                .where('id', '=', to)
                .executeTakeFirst())
            )
              throw eduError(
                'NOT_FOUND',
                'EDU_BRANCH_NOT_FOUND',
                'Branch not found.',
                'denCoSoId',
              );
            const createdAt = new Date();
            const line = async (coSoId: number, soLuong: number) => {
              await q
                .insertInto('eduTonSach')
                .values({
                  sachId: input.sachId,
                  coSoId,
                  loai: input.loai,
                  soLuong,
                  ngay: todayVn(),
                  ghiChu: input.ghiChu ?? null,
                  nguoiGhiId: userId,
                  createdAt,
                })
                .execute();
            };
            await line(input.coSoId, to ? -input.soLuong : input.soLuong);
            if (to) await line(to, input.soLuong);
            const row = await q
              .selectFrom('eduTonSach')
              .select('id')
              .where('sachId', '=', input.sachId)
              .orderBy('id', 'desc')
              .limit(1)
              .executeTakeFirstOrThrow();
            return { id: Number(row.id) };
          },
        });
        noteAudit(c, 'eduTonSach', result.data.id);
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/phatSach/huy',
      declare('Cancel a handout made by mistake', 'cancelHandout'),
      describeAudit({
        resource: 'eduPhatSach',
        action: 'cancel',
        redact: { fields: ['lyDo'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.thanhToanHuy', 'void'),
      apiValidator('json', VoidInput),
      async (c) => {
        const input = c.req.valid('json');
        // Guarded by its state, so a second request finds nothing to cancel.
        const updated = await database
          .connection()
          .query.updateTable('eduPhatSach')
          .set({
            trangThai: 'da_huy',
            lyDoHuy: input.lyDo,
            huyBoiId: currentUserId(c),
            huyLuc: new Date(),
          })
          .where('id', '=', input.id)
          .where('trangThai', 'is', null)
          .execute();
        if (updated.updatedCount !== 1)
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_HANDOUT_NOT_OPEN',
            'This handout cannot be cancelled.',
          );
        noteAudit(c, 'eduPhatSach', input.id);
        return c.json({ data: { id: input.id } });
      },
    );

    return new Hono().route('/', router);
  }),
];
