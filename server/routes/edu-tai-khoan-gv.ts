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
import { describeAudit } from '@nocobase/audit';
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  ACCOUNT_NUMBER,
  BANK_BIN,
  HOLDER_NAME,
  normaliseAccountNumber,
  normaliseHolder,
  payeeAccountOf,
  removePayeeAccount,
  savePayeeAccount,
} from '../edu/tai-khoan-gv.js';
import {
  auditedTargets,
  currentUserId,
  needs,
  noteAudit,
  type EduEnv,
} from './edu-support.js';

/**
 * The bank account a coach is paid into (E-09 PR1): `POST /hoSoGv/taiKhoan/xem {userId}`, `/luu {userId, maNganHang,
 * soTaiKhoan, tenChuTaiKhoan}` and `/xoa {userId}`. All three need `edu.hoSoGv` `manage`, which only the administrator
 * holds (decision "Câu 2" of the plan): a coach cannot read even their own, nor can the accountant or a branch manager.
 * The rules are in `server/edu/tai-khoan-gv.ts`.
 *
 * Nothing about the account leaves through a side door: reading is not audited at all, the writes are audited with
 * the ids only (`captureBody: false`, the three fields redacted as well should a later change turn capture on), the
 * answers carry the last four digits, and the input is checked by its form only, so a refusal never repeats it.
 */
const CoachInput = z.object({ userId: z.string().trim().min(1).max(64) });
const SaveInput = CoachInput.extend({
  maNganHang: z.string().trim().regex(BANK_BIN, 'The bank is its 6-digit BIN.'),
  soTaiKhoan: z
    .string()
    .max(40)
    .transform(normaliseAccountNumber)
    .refine((value) => ACCOUNT_NUMBER.test(value), {
      message: 'An account number is 6 to 19 digits.',
    }),
  tenChuTaiKhoan: z
    .string()
    .max(100)
    .transform(normaliseHolder)
    .refine((value) => HOLDER_NAME.test(value), {
      message: 'The holder is written in Latin letters and spaces.',
    }),
});

const PRIVATE_FIELDS = ['maNganHang', 'soTaiKhoan', 'tenChuTaiKhoan'];

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use(
      '/hoSoGv/taiKhoan/*',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 4 * 1024 }),
    );

    router.post(
      '/hoSoGv/taiKhoan/xem',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'The payee bank account of a coach (masked)',
        operationId: 'coachPayeeAccount',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      // A read: never in the audit trail.
      describeAudit(false),
      needs('edu.hoSoGv', 'manage'),
      apiValidator('json', CoachInput),
      async (c) => {
        const { userId } = c.req.valid('json');
        const account = await payeeAccountOf(
          database.connection().query,
          userId,
        );
        return c.json({ data: { userId, taiKhoan: account } });
      },
    );

    router.post(
      '/hoSoGv/taiKhoan/luu',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Keep the payee bank account of a coach',
        operationId: 'saveCoachPayeeAccount',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      describeAudit({
        resource: 'eduTaiKhoanGv',
        action: 'save',
        captureBody: false,
        redact: { fields: PRIVATE_FIELDS },
        resolveTargets: auditedTargets,
      }),
      needs('edu.hoSoGv', 'manage'),
      apiValidator('json', SaveInput),
      async (c) => {
        const input = c.req.valid('json');
        const saved = await savePayeeAccount(
          database.connection().query,
          input,
          currentUserId(c),
        );
        noteAudit(c, 'eduTaiKhoanGv', saved.id);
        return c.json({ data: { userId: input.userId, taiKhoan: saved } });
      },
    );

    router.post(
      '/hoSoGv/taiKhoan/xoa',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Forget the payee bank account of a coach',
        operationId: 'removeCoachPayeeAccount',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      describeAudit({
        resource: 'eduTaiKhoanGv',
        action: 'remove',
        captureBody: false,
        redact: { fields: PRIVATE_FIELDS },
        resolveTargets: auditedTargets,
      }),
      needs('edu.hoSoGv', 'manage'),
      apiValidator('json', CoachInput),
      async (c) => {
        const { userId } = c.req.valid('json');
        const removed = await removePayeeAccount(
          database.connection().query,
          userId,
        );
        if (removed !== null) noteAudit(c, 'eduTaiKhoanGv', removed);
        return c.json({ data: { userId, daXoa: removed !== null } });
      },
    );

    return new Hono().route('/', router);
  }),
];
