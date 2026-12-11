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

import { asText } from '../edu/names.js';
import {
  balanceOf,
  cancelPayoutEntry,
  ensureCounters,
  insertEntry,
  isMonthLocked,
  LEDGER_START,
  lockFund,
  monthOf,
  ReceiptRefusal,
  SOURCE_ADVANCE,
} from '../edu/so-quy.js';
import { todayVn } from '../edu/so-du.js';
import { lockCoach, takenFrom } from '../edu/ung-luong.js';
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
 * Advances on pay (V-24): money handed to a coach ahead of their pay, and cancelling one. Taking it out of the pay
 * happens in `/kyLuong/chi` (`./edu-ky-luong.ts`).
 */
const MAX_ADVANCE = 100_000_000;

const AdvanceInput = z.object({
  userId: z.string().min(1).max(64),
  quyId: z.coerce.number().int().positive(),
  ngay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u),
  soTien: z.number().int().min(1).max(MAX_ADVANCE),
  ghiChu: z.string().trim().max(500).optional(),
});

const CancelAdvanceInput = z.object({
  id: z.coerce.number().int().positive(),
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

const keyOf = (c: Context<EduEnv>): string => {
  const header = c.req.header('idempotency-key');
  if (!header)
    throw eduError(
      'INVALID_ARGUMENT',
      'EDU_IDEMPOTENCY_KEY_REQUIRED',
      'An Idempotency-Key is required.',
    );
  return header;
};

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of ['/kyLuong/ung', '/kyLuong/huyUng'])
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );

    router.post(
      '/kyLuong/ung',
      declare('Give a coach money ahead of their pay', 'advancePay'),
      describeAudit({
        resource: 'eduUngLuong',
        action: 'give',
        // The note is free text about a person: it is kept on the row, never in the audit trail.
        redact: { fields: ['ghiChu'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.soQuy', 'manage'),
      apiValidator('json', AdvanceInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = keyOf(c);
        if (input.ngay < LEDGER_START)
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_BEFORE_LEDGER_START',
            `The ledger starts on ${LEDGER_START}.`,
            'ngay',
          );
        // A future day would put money in the books before it left the drawer.
        if (input.ngay > todayVn())
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_ADVANCE_IN_FUTURE',
            'The day cannot be in the future.',
            'ngay',
          );
        const fundPolicy = policyOf(c, 'eduQuy');
        const connection = database.connection();
        await ensureCounters(connection.query);
        const allowed = async () => {
          await requiredPolicy(c, 'edu.soQuy', 'manage', 'eduSoQuy');
          await requiredPolicy(c, 'edu.luong', 'view', 'eduChamCong');
        };
        const result = await executeIdempotentMutation<{
          id: number;
          soChungTu: string;
          soDuSau: number;
        }>({
          connection,
          key,
          principal: userId,
          operation: 'kyLuong/ung',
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
            if (fund.trangThai !== 'hoat_dong')
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_FUND_CLOSED',
                'The fund is closed.',
                'quyId',
              );
            if (input.ngay < fund.ngayBatDau)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_BEFORE_FUND_START',
                'The entry is dated before the fund started.',
                'ngay',
              );
            if (await isMonthLocked(transaction.query, monthOf(input.ngay)))
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_MONTH_LOCKED',
                'The month is closed.',
                'ngay',
              );
            const coach = await transaction.query
              .selectFrom('eduHoSoGv')
              .select('tenVietTat')
              .where('userId', '=', input.userId)
              .executeTakeFirst();
            if (!coach)
              throw eduError(
                'NOT_FOUND',
                'EDU_COACH_NOT_FOUND',
                'The coach has no profile.',
                'userId',
              );
            const balance = await balanceOf(transaction.query, fund);
            if (input.soTien > balance)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_INSUFFICIENT_FUND',
                'The fund does not hold that much.',
                'quyId',
              );
            const entry = await insertEntry(transaction.query, {
              quyId: fund.id,
              coSoId: fund.coSoId,
              loai: 'chi',
              danhMuc: 'luong',
              soTien: input.soTien,
              ngay: input.ngay,
              ghiChu: `Ứng lương - ${asText(coach.tenVietTat)}`.slice(0, 255),
              nguoiTaoId: userId,
            });
            await transaction.query
              .insertInto('eduUngLuong')
              .values({
                userId: input.userId,
                soTien: input.soTien,
                quyId: fund.id,
                soQuyId: entry.id,
                ngay: input.ngay,
                ghiChu: input.ghiChu || null,
                nguoiChiId: userId,
                createdAt: new Date(),
              })
              .execute();
            const advance = await transaction.query
              .selectFrom('eduUngLuong')
              .select('id')
              .where('soQuyId', '=', entry.id)
              .executeTakeFirstOrThrow();
            await transaction.query
              .updateTable('eduSoQuy')
              .set({ nguon: SOURCE_ADVANCE, nguonId: Number(advance.id) })
              .where('id', '=', entry.id)
              .execute();
            return {
              id: Number(advance.id),
              soChungTu: entry.soChungTu,
              soDuSau: balance - input.soTien,
            };
          },
        });
        noteAudit(c, 'eduUngLuong', result.data.id);
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data }, result.replayed ? 200 : 201);
      },
    );

    router.post(
      '/kyLuong/huyUng',
      declare('Cancel an advance on pay', 'cancelPayAdvance'),
      describeAudit({
        resource: 'eduUngLuong',
        action: 'cancel',
        resolveTargets: auditedTargets,
      }),
      needs('edu.luong', 'finalize'),
      apiValidator('json', CancelAdvanceInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = keyOf(c);
        const allowed = async () => {
          await requiredPolicy(c, 'edu.luong', 'finalize', 'eduChamCong');
        };
        const result = await executeIdempotentMutation<{ id: number }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'kyLuong/huyUng',
          input,
          authorize: allowed,
          authorizeReplay: allowed,
          execute: async (transaction) => {
            const find = () =>
              transaction.query
                .selectFrom('eduUngLuong')
                .select(['userId', 'quyId', 'soQuyId', 'trangThai'])
                .where('id', '=', input.id)
                .executeTakeFirst();
            const seen = await find();
            if (!seen)
              throw eduError(
                'NOT_FOUND',
                'EDU_ADVANCE_NOT_FOUND',
                'Advance not found.',
                'id',
              );
            await lockFund(transaction.query, Number(seen.quyId));
            await lockCoach(transaction.query, asText(seen.userId));
            if (asText((await find())?.trangThai) !== 'hieu_luc')
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_ADVANCE_CANCELLED',
                'The advance is already cancelled.',
              );
            if ((await takenFrom(transaction.query, [input.id])).size > 0)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_ADVANCE_DEDUCTED',
                'Part of this advance was already taken out of a pay. Cancel that payment first.',
              );
            try {
              await cancelPayoutEntry(
                transaction.query,
                Number(seen.soQuyId),
                input.lyDo,
                userId,
              );
            } catch (error) {
              if (error instanceof ReceiptRefusal)
                throw eduError(
                  'FAILED_PRECONDITION',
                  'EDU_MONTH_LOCKED',
                  'The month is closed.',
                );
              throw error;
            }
            await transaction.query
              .updateTable('eduUngLuong')
              .set({
                trangThai: 'da_huy',
                lyDoHuy: input.lyDo,
                huyBoiId: userId,
                huyLuc: new Date(),
              })
              .where('id', '=', input.id)
              .execute();
            return { id: input.id };
          },
        });
        noteAudit(c, 'eduUngLuong', result.data.id);
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data });
      },
    );

    return new Hono().route('/', router);
  }),
];
