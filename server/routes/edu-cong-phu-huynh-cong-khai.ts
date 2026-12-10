import { describeAudit } from '@nocobase/audit';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { loggingToken } from '@nocobase/app-server/logging';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  ApiError,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
  getClientAddress,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';

import { TOKEN_PATTERN, hashToken, linkState, newToken } from '../edu/btvn.js';
import {
  DAY_MS,
  PORTAL_SESSION_DAYS,
  portalCookie,
  portalLacksTrustedProxies,
  portalOn,
} from '../edu/cong-phu-huynh.js';
import { readParentChildPage } from '../edu/cong-phu-huynh-hoc-vien.js';
import {
  activeParents,
  childNotFound,
  childrenOf,
  readSession,
  requireChild,
} from '../edu/gia-dinh.js';
import { createRateLimiter, envInt } from '../edu/gioi-han.js';
import { UNKNOWN_CLIENT } from '../edu/tiep-nhan.js';
import { closedWhenPortalOff } from './edu-cong-phu-huynh.js';

/**
 * The parent portal, the parent's side (D4-01a). No user account: a parent opens the private link `/ph#<token>`, the
 * page sends the token in the body of `moLink` (never in an address, so no access log or proxy holds it) and from then
 * on the browser holds a session cookie (HttpOnly, Secure, SameSite=Strict, sent only to `/api/congPhuHuynh`).
 *
 * - **Off by default**: until `EDU_PARENT_PORTAL` is on, nothing is registered; switched off while running, every path
 *   answers the router's own 404, the same as a path that does not exist.
 * - A wrong, expired or revoked link, and the link of a parent that was merged or deleted, answer the same 404
 *   `EDU_PORTAL_LINK_UNAVAILABLE`. No session, an ended one or a made-up cookie answer the same 401.
 * - What a session sees comes from `server/edu/gia-dinh.ts` and nowhere else; what it sees of one child is
 *   `shared/edu-cong-phu-huynh.ts` (D4-03b).
 * - Limits per client address, per link, per session and for wrong links; the address is only counted in memory, never
 *   stored. These requests are left out of the audit log, and nothing logs a token, a name or a phone number.
 */
const WINDOW_MS = 10 * 60_000;
const perClient = createRateLimiter(envInt('EDU_PH_RATE_IP', 300), WINDOW_MS);
const perLink = createRateLimiter(envInt('EDU_PH_RATE_LINK', 30), WINDOW_MS);
const perSession = createRateLimiter(
  envInt('EDU_PH_RATE_SESSION', 200),
  WINDOW_MS,
);
const misses = createRateLimiter(envInt('EDU_PH_RATE_MISS', 20), WINDOW_MS);

/** Forgets every count (tests). */
export function resetPortalLimits(): void {
  perClient.reset();
  perLink.reset();
  perSession.reset();
  misses.reset();
}

// Any short text: a malformed token must answer the same 404 as a wrong one.
const OpenInput = z.strictObject({ token: z.string().max(200) });
const NoInput = z.strictObject({});
const ChildInput = z.strictObject({ hocVienId: z.number().int().positive() });

const PATHS = [
  '/congPhuHuynh/moLink',
  '/congPhuHuynh/dangXuat',
  '/congPhuHuynh/tongQuan',
  '/congPhuHuynh/hocVien',
];

const unavailable = () =>
  new ApiError({
    status: 'NOT_FOUND',
    reason: 'EDU_PORTAL_LINK_UNAVAILABLE',
    domain: 'edu',
    message: 'This link does not exist or is no longer available.',
  });
const signedOut = () =>
  new ApiError({
    status: 'UNAUTHENTICATED',
    reason: 'EDU_PORTAL_SESSION_REQUIRED',
    domain: 'edu',
    message: 'Open your private link again.',
  });
const tooMany = () =>
  new ApiError({
    status: 'RESOURCE_EXHAUSTED',
    reason: 'EDU_PORTAL_RATE_LIMITED',
    domain: 'edu',
    message: 'Too many requests; try again later.',
  });

const declare = (summary: string, operationId: string) =>
  describeRoute({
    tags: ['NocoEdu'],
    summary,
    operationId,
    description:
      'Public (no user account), and only when EDU_PARENT_PORTAL is on. The link token travels in the body; the parent session in a cookie.',
    security: [],
    responses: {
      '200': dataResponse(z.object({}).passthrough()),
      ...apiErrorResponses,
    },
  });

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    // Off at start: nothing is registered, so the paths do not exist (nor appear in the API document).
    if (!portalOn()) return new Hono();
    // On, but every visitor would look like the reverse proxy: the portal stays shut, the application runs on.
    if (portalLacksTrustedProxies(app)) {
      if (app.container.has(loggingToken))
        app.container
          .resolve(loggingToken)
          .getLogger('edu-parent-portal')
          .warn(
            'EDU_PARENT_PORTAL is on, but AUTH_TRUSTED_PROXIES (auth.advanced.ipAddress.trustedProxies) names no proxy address or range: the parent portal stays closed.',
          );
      return new Hono();
    }
    const auth = app.container.resolve(authenticationToken);
    const database = app.container.resolve(databaseManagerToken);
    const cookie = portalCookie(app.publicBasePath);
    const router = new Hono();
    const query = () => database.connection().query;
    const callerAddress = (c: Context): string =>
      auth.clientAddress(c.req.raw, getClientAddress(c)) ?? UNKNOWN_CLIENT;
    /** The session of the cookie, counted against the limits; 401 without one. */
    const signedIn = async (c: Context) => {
      const address = callerAddress(c);
      if (!perClient.hit(address)) throw tooMany();
      const value = getCookie(c, cookie.name);
      const session = await readSession(query(), value);
      if (!session) {
        if (value && !misses.hit(address)) throw tooMany();
        throw signedOut();
      }
      if (!perSession.hit(String(session.id))) throw tooMany();
      return session;
    };

    for (const path of PATHS) {
      router.use(
        path,
        closedWhenPortalOff,
        async (c, next) => {
          // What a family sees is never cached, indexed or sent on as a referrer.
          await next();
          c.header('cache-control', 'no-store');
          c.header('x-robots-tag', 'noindex');
          c.header('referrer-policy', 'no-referrer');
        },
        bodyLimit({ maxSize: 1024 }),
      );
    }

    router.post(
      '/congPhuHuynh/moLink',
      declare('Open a private parent link: starts a session', 'openParentLink'),
      describeAudit(false),
      apiValidator('json', OpenInput),
      async (c) => {
        const { token } = c.req.valid('json');
        const address = callerAddress(c);
        if (!perClient.hit(address)) throw tooMany();
        const now = new Date();
        const tokenHash = hashToken(token);
        const link = TOKEN_PATTERN.test(token)
          ? await query()
              .selectFrom('eduLinkPhuHuynh')
              .selectAll()
              .where('tokenHash', '=', tokenHash)
              .executeTakeFirst()
          : undefined;
        const live =
          link &&
          linkState(link, now.getTime()) === 'hoat_dong' &&
          (await activeParents(query(), [Number(link.phuHuynhId)])).length > 0;
        if (!link || !live) {
          // A guess costs: wrong links are counted apart, and far fewer are allowed.
          if (!misses.hit(address)) throw tooMany();
          throw unavailable();
        }
        if (!perLink.hit(tokenHash)) throw tooMany();
        const sessionToken = newToken();
        // A session never outlives the link it came from.
        const hetHan = new Date(
          Math.min(
            now.getTime() + PORTAL_SESSION_DAYS * DAY_MS,
            new Date(link.hetHan as string).getTime(),
          ),
        );
        await database.transaction(async (connection) => {
          await connection.query
            .insertInto('eduPhienPhuHuynh')
            .values({
              tokenHash: hashToken(sessionToken),
              nguon: 'link',
              linkId: Number(link.id),
              phuHuynhIds: JSON.stringify([Number(link.phuHuynhId)]),
              hetHan,
              thuHoiLuc: null,
              createdAt: now,
            })
            .execute();
          // The first write locks the row until the transaction ends, so the count read after it is the latest one
          // and two openings at the same moment are both counted.
          await connection.query
            .updateTable('eduLinkPhuHuynh')
            .set({ moLanCuoiLuc: now })
            .where('id', '=', Number(link.id))
            .execute();
          const { soLanMo } = await connection.query
            .selectFrom('eduLinkPhuHuynh')
            .select('soLanMo')
            .where('id', '=', Number(link.id))
            .executeTakeFirstOrThrow();
          await connection.query
            .updateTable('eduLinkPhuHuynh')
            .set({ soLanMo: Number(soLanMo) + 1 })
            .where('id', '=', Number(link.id))
            .execute();
        });
        setCookie(c, cookie.name, sessionToken, {
          ...cookie.options,
          maxAge: Math.floor((hetHan.getTime() - now.getTime()) / 1000),
        });
        return c.json({ data: { hetHan: hetHan.toISOString() } });
      },
    );

    router.post(
      '/congPhuHuynh/tongQuan',
      declare('The children of the signed-in parent', 'getParentOverview'),
      describeAudit(false),
      apiValidator('json', NoInput),
      async (c) => {
        const session = await signedIn(c);
        return c.json({
          data: {
            con: await childrenOf(query(), session),
            hetHan: session.hetHan.toISOString(),
          },
        });
      },
    );

    router.post(
      '/congPhuHuynh/hocVien',
      declare(
        'One child of the signed-in parent: sessions, timetable and published comments',
        'getParentChild',
      ),
      describeAudit(false),
      apiValidator('json', ChildInput),
      async (c) => {
        const session = await signedIn(c);
        // The only way in: another family's child answers exactly what a student that does not exist answers.
        const child = await requireChild(
          query(),
          session,
          c.req.valid('json').hocVienId,
        );
        const page = await readParentChildPage(database, child);
        if (!page) throw childNotFound();
        return c.json({ data: page });
      },
    );

    router.post(
      '/congPhuHuynh/dangXuat',
      declare('Sign the parent out of this browser', 'signOutParent'),
      describeAudit(false),
      apiValidator('json', NoInput),
      async (c) => {
        if (!perClient.hit(callerAddress(c))) throw tooMany();
        const value = getCookie(c, cookie.name);
        if (value && TOKEN_PATTERN.test(value))
          await query()
            .updateTable('eduPhienPhuHuynh')
            .set({ thuHoiLuc: new Date() })
            .where('tokenHash', '=', hashToken(value))
            .where('thuHoiLuc', 'is', null)
            .execute();
        setCookie(c, cookie.name, '', { ...cookie.options, maxAge: 0 });
        return c.json({ data: { ok: true } });
      },
    );

    return new Hono().route('/', router);
  }),
];
