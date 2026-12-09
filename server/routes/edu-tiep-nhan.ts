import { createHash, timingSafeEqual } from 'node:crypto';

import { describeAudit } from '@nocobase/audit';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponses,
  apiValidator,
  ApiError,
  dataResponse,
  defineApiRoutes,
  describeRoute,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';
import type { MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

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

/** Empties the counters (tests). */
export function resetIntakeLimits(): void {
  perClient.reset();
  perPhone.reset();
}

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

    return new Hono().route('/', router);
  }),
];
