import { createHash, timingSafeEqual } from 'node:crypto';

import { describeAudit } from '@nocobase/audit';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponses,
  apiValidator,
  ApiError,
  dataResponse,
  defineApiRoutes,
  describeRoute,
  getClientAddress,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';
import type { MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { PHIEN_BAN_DIEU_KHOAN } from '../../shared/edu-tiep-nhan.js';
import { createRateLimiter, envInt } from '../edu/gioi-han.js';
import {
  IntakeBranchError,
  TiepNhanInput,
  UNKNOWN_CLIENT,
  intakeNote,
  receiveRegistration,
} from '../edu/tiep-nhan.js';
import { eduError, type EduEnv } from './edu-support.js';

/**
 * The intake gate of D2-03a: `POST /tiepNhan/dangKy`, called by the web server of dsc.edu.vn, a landing page or NocoCRM.
 *
 * It is for servers, never for a browser: the secret in `EDU_INTAKE_TOKEN` travels in the `x-edu-intake-token` header
 * (compared in constant time) and must not sit in code that runs in a page. No variable = every call is refused (403
 * `INTAKE_NOT_CONFIGURED`, there is no default); a wrong or missing header is 401. The visitor's address is read from
 * `clientIp` of the body only after the secret was right, and is used to count, never stored.
 */

const WINDOW_MS = 10 * 60_000;
const perClient = createRateLimiter(
  envInt('EDU_INTAKE_RATE_IP', 30),
  WINDOW_MS,
);
const perPhone = createRateLimiter(
  envInt('EDU_INTAKE_RATE_PHONE', 5),
  WINDOW_MS,
);

// The public page has no secret to lean on, so its limits are tighter and count the real connection address.
const publicClient = createRateLimiter(
  envInt('EDU_INTAKE_PUBLIC_RATE_IP', 10),
  WINDOW_MS,
);
const publicPhone = createRateLimiter(
  envInt('EDU_INTAKE_PUBLIC_RATE_PHONE', 3),
  WINDOW_MS,
);

/** The public page is off until the administrator sets `EDU_INTAKE_PUBLIC_PAGE` to `1` or `true` in the deployment. */
export const publicPageOn = (): boolean =>
  ['1', 'true'].includes(
    (process.env.EDU_INTAKE_PUBLIC_PAGE ?? '').trim().toLowerCase(),
  );

/** The body of the public form: no secret, no sender-chosen address, the source is always the website. */
const PublicInput = z.object({
  hoTen: z.string().trim().min(1).max(191),
  soDienThoai: z.string().trim().min(8).max(20),
  coSoMa: z.string().trim().min(1).max(32).optional(),
  dongY: z.literal(true),
  phienBanDieuKhoan: z.literal(PHIEN_BAN_DIEU_KHOAN),
  website: z.string().max(200).optional(),
});

const digest = (value: string): Buffer =>
  createHash('sha256').update(value).digest();

const intakeGuard: MiddlewareHandler<EduEnv> = async (c, next) => {
  const expected = process.env.EDU_INTAKE_TOKEN?.trim();
  if (!expected) {
    throw eduError(
      'PERMISSION_DENIED',
      'INTAKE_NOT_CONFIGURED',
      'The intake gate is not configured on this server.',
    );
  }
  const presented = c.req.header('x-edu-intake-token') ?? '';
  if (!presented || !timingSafeEqual(digest(presented), digest(expected))) {
    throw new ApiError({
      status: 'UNAUTHENTICATED',
      reason: 'INTAKE_INVALID_TOKEN',
      domain: 'edu',
      message: 'Invalid intake token.',
    });
  }
  await next();
};

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    // No session: the secret first, then a small body, and only then is the input read.
    router.use(
      '/tiepNhan/dangKy',
      intakeGuard,
      bodyLimit({ maxSize: 8 * 1024 }),
    );

    router.post(
      '/tiepNhan/dangKy',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Receive a registration from a form into admissions',
        operationId: 'tiepNhanDangKy',
        responses: {
          '200': dataResponse(z.object({ ok: z.boolean() })),
          ...apiErrorResponses,
        },
      }),
      describeAudit({
        resource: 'eduLienHe',
        action: 'tiepNhanDangKy',
        redact: { fields: ['soDienThoai', 'hoTen', 'ghiChu', 'clientIp'] },
      }),
      apiValidator('json', TiepNhanInput),
      async (c) => {
        const input = c.req.valid('json');
        // A bot filled the field no person sees: answer as if it worked and write nothing.
        if (input.website) return c.json({ data: { ok: true } });

        const client = input.clientIp || UNKNOWN_CLIENT;
        const phoneKey = input.soDienThoai.replace(/\D/gu, '');
        if (!perClient.hit(client) || !perPhone.hit(phoneKey)) {
          throw new ApiError({
            status: 'RESOURCE_EXHAUSTED',
            reason: 'EDU_INTAKE_RATE_LIMITED',
            domain: 'edu',
            message: 'Too many requests; try again later.',
          });
        }

        try {
          await receiveRegistration(database.connection().query, input, {
            defaultCoSoMa: process.env.EDU_INTAKE_DEFAULT_CO_SO?.trim() || null,
            consent: true,
            kenh: input.nguon,
            note: intakeNote('[Web]', input.ghiChu),
          });
        } catch (error) {
          if (error instanceof IntakeBranchError) {
            throw eduError(
              'FAILED_PRECONDITION',
              error.reason,
              'The branch is not known.',
              'coSoMa',
            );
          }
          throw error;
        }
        // The answer is the same for a new family, a family already known and a repeat.
        return c.json({ data: { ok: true } });
      },
    );

    // --- The public page (D2-03b): off by default, no secret, tighter limits ----------------------------------
    const auth = app.container.resolve(authenticationToken);
    const callerAddress = (c: Parameters<typeof getClientAddress>[0]): string =>
      auth.clientAddress(c.req.raw, getClientAddress(c)) ?? UNKNOWN_CLIENT;

    router.use('/tiepNhan/dangKyCongKhai', bodyLimit({ maxSize: 4 * 1024 }));

    router.get(
      '/tiepNhan/congKhai',
      describeRoute({
        'x-agent-read-opt-out':
          'Public registration page settings for the website, reached without a signed-in user.',
        tags: ['NocoEdu'],
        summary:
          'Whether the public registration page is open, and its branches',
        operationId: 'tiepNhanCongKhai',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      async (c) => {
        if (!publicPageOn()) return c.json({ data: { bat: false } });
        const branches = await database
          .connection()
          .query.selectFrom('eduCoSo')
          .select(['ma', 'ten'])
          .where('trangThai', '=', 'hoat_dong')
          .orderBy('id', 'asc')
          .execute();
        return c.json({
          data: {
            bat: true,
            phienBanDieuKhoan: PHIEN_BAN_DIEU_KHOAN,
            coSo: branches.map((b) => ({ ma: b.ma, ten: b.ten })),
          },
        });
      },
    );

    router.post(
      '/tiepNhan/dangKyCongKhai',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Register from the public page',
        operationId: 'tiepNhanDangKyCongKhai',
        responses: {
          '200': dataResponse(z.object({ ok: z.boolean() })),
          ...apiErrorResponses,
        },
      }),
      describeAudit({
        resource: 'eduLienHe',
        action: 'tiepNhanDangKyCongKhai',
        redact: { fields: ['soDienThoai', 'hoTen'] },
      }),
      async (_c, next) => {
        // Closed means the address does not exist, before the body is read.
        if (!publicPageOn()) {
          throw new ApiError({
            status: 'NOT_FOUND',
            reason: 'EDU_INTAKE_PUBLIC_OFF',
            domain: 'edu',
            message: 'This page is not open.',
          });
        }
        await next();
      },
      apiValidator('json', PublicInput),
      async (c) => {
        const input = c.req.valid('json');
        if (input.website) return c.json({ data: { ok: true } });
        const phoneKey = input.soDienThoai.replace(/\D/gu, '');
        if (!publicClient.hit(callerAddress(c)) || !publicPhone.hit(phoneKey)) {
          throw new ApiError({
            status: 'RESOURCE_EXHAUSTED',
            reason: 'EDU_INTAKE_RATE_LIMITED',
            domain: 'edu',
            message: 'Too many requests; try again later.',
          });
        }
        try {
          await receiveRegistration(
            database.connection().query,
            {
              hoTen: input.hoTen,
              soDienThoai: input.soDienThoai,
              coSoMa: input.coSoMa,
              nguon: 'website',
              dongY: true,
              phienBanDieuKhoan: input.phienBanDieuKhoan,
              trangDich: '/dang-ky',
            },
            {
              defaultCoSoMa:
                process.env.EDU_INTAKE_DEFAULT_CO_SO?.trim() || null,
              consent: true,
              kenh: 'website',
              note: '[Web]',
            },
          );
        } catch (error) {
          if (error instanceof IntakeBranchError) {
            throw eduError(
              'FAILED_PRECONDITION',
              error.reason,
              'The branch is not known.',
              'coSoMa',
            );
          }
          throw error;
        }
        return c.json({ data: { ok: true } });
      },
    );

    return new Hono().route('/', router);
  }),
];
