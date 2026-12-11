import { describeAudit } from '@nocobase/audit';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { loggingToken } from '@nocobase/app-server/logging';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  ApiError,
  apiErrorResponses,
  apiNotFoundHandler,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
  getClientAddress,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { normalizeCertificateCode } from '../../shared/edu-chung-nhan.js';
import { certPageOn, publicCertificate } from '../edu/chung-nhan.js';
import { portalLacksTrustedProxies } from '../edu/cong-phu-huynh.js';
import { createRateLimiter, envInt } from '../edu/gioi-han.js';
import { asText } from '../edu/names.js';
import { UNKNOWN_CLIENT } from '../edu/tiep-nhan.js';

/**
 * The public lookup of a certificate (D4-06): the page `/xac-thuc`, where the QR of a printed certificate leads. No
 * session.
 *
 * - **Off by default**: until `EDU_CERT_PUBLIC_PAGE` is on, nothing is registered; switched off while running, the path
 *   answers the router's own 404, the same as a path that does not exist. In production it also stays shut without a
 *   trusted reverse proxy (`AUTH_TRUSTED_PROXIES`), as the parent portal does, because the limits count by address.
 * - A code that is malformed and a code that does not exist answer the same 404 `EDU_CERT_NOT_FOUND`.
 * - The answer is `PublicCertificate` and nothing else: the name abbreviated (decision 28), the levels, the dates and
 *   whether it still stands. Never a full name, an id, a branch or the reason it was taken back.
 * - Limits per client address and, tighter, for codes that are not found. The address is only counted in memory; these
 *   requests are left out of the audit log and nothing logs a code or a name.
 */
const WINDOW_MS = 10 * 60_000;
const perClient = createRateLimiter(envInt('EDU_CERT_RATE_IP', 60), WINDOW_MS);
const misses = createRateLimiter(envInt('EDU_CERT_RATE_MISS', 20), WINDOW_MS);

/** Forgets every count (tests). */
export function resetCertificateLimits(): void {
  perClient.reset();
  misses.reset();
}

// Any short text: a malformed code must answer the same 404 as a wrong one.
const LookupInput = z.strictObject({ ma: z.string().max(200) });

const PATH = '/chungNhan/traCuu';

const unknownCode = () =>
  new ApiError({
    status: 'NOT_FOUND',
    reason: 'EDU_CERT_NOT_FOUND',
    domain: 'edu',
    message: 'No certificate has this code.',
  });
const tooMany = () =>
  new ApiError({
    status: 'RESOURCE_EXHAUSTED',
    reason: 'EDU_CERT_RATE_LIMITED',
    domain: 'edu',
    message: 'Too many requests; try again later.',
  });

const declare = (summary: string, operationId: string) =>
  describeRoute({
    tags: ['NocoEdu'],
    summary,
    operationId,
    description:
      'Public (no session), and only when EDU_CERT_PUBLIC_PAGE is on.',
    security: [],
    responses: {
      '200': dataResponse(z.object({}).passthrough()),
      ...apiErrorResponses,
    },
  });

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    // Off at start: nothing is registered, so the path does not exist (nor appears in the API document).
    if (!certPageOn()) return new Hono();
    // On, but every visitor would look like the reverse proxy: the lookup stays shut, the application runs on.
    if (portalLacksTrustedProxies(app)) {
      if (app.container.has(loggingToken))
        app.container
          .resolve(loggingToken)
          .getLogger('edu-certificates')
          .warn(
            'EDU_CERT_PUBLIC_PAGE is on, but AUTH_TRUSTED_PROXIES (auth.advanced.ipAddress.trustedProxies) names no proxy address or range: the certificate lookup stays closed.',
          );
      return new Hono();
    }
    const auth = app.container.resolve(authenticationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono();
    const callerAddress = (c: Context): string =>
      auth.clientAddress(c.req.raw, getClientAddress(c)) ?? UNKNOWN_CLIENT;

    router.use(
      PATH,
      async (c, next) => {
        if (!certPageOn()) return apiNotFoundHandler(c);
        // Never cached, indexed or sent on as a referrer.
        await next();
        c.header('cache-control', 'no-store');
        c.header('x-robots-tag', 'noindex');
        c.header('referrer-policy', 'no-referrer');
        return undefined;
      },
      bodyLimit({ maxSize: 1024 }),
    );

    // The page asks this when it is opened without a code, to know whether it exists.
    router.get(
      PATH,
      declare(
        'Whether the certificate lookup is open',
        'certificateLookupOpen',
      ),
      (c) => c.json({ data: { bat: true } }),
    );

    router.post(
      PATH,
      declare('Look a certificate up by its code', 'lookUpCertificate'),
      describeAudit(false),
      apiValidator('json', LookupInput),
      async (c) => {
        const address = callerAddress(c);
        if (!perClient.hit(address)) throw tooMany();
        const code = normalizeCertificateCode(c.req.valid('json').ma);
        const query = database.connection().query;
        const row = code
          ? await query
              .selectFrom('eduChungNhan')
              .selectAll()
              .where('ma', '=', code)
              .executeTakeFirst()
          : undefined;
        const student = row
          ? await query
              .selectFrom('eduHocVien')
              .select('hoTen')
              .where('id', '=', Number(row.hocVienId))
              .executeTakeFirst()
          : undefined;
        if (!row || !student) {
          // A guess costs: unknown codes are counted apart, and far fewer are allowed.
          if (!misses.hit(address)) throw tooMany();
          throw unknownCode();
        }
        return c.json({
          data: publicCertificate(row, asText(student.hoTen)),
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
