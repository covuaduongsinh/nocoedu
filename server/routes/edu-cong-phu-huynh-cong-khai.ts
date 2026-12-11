import { describeAudit } from '@nocobase/audit';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { concurrencyServiceToken } from '@nocobase/app-plugin-concurrency/server';
import { notificationServiceToken } from '@nocobase/app-plugin-notification/server';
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

import { CONSENT_PURPOSES } from '../../shared/edu-dong-y.js';
import { writeParentNotice } from '../edu/bao-nghi-phu-huynh.js';
import { TOKEN_PATTERN, hashToken, linkState, newToken } from '../edu/btvn.js';
import {
  DAY_MS,
  PORTAL_SESSION_DAYS,
  PORTAL_WRONG_LIMIT,
  PORTAL_WRONG_LOCK_MS,
  linkPhone,
  portalCookie,
  portalLacksTrustedProxies,
  portalOn,
  withPortalLock,
} from '../edu/cong-phu-huynh.js';
import { readParentChildPage } from '../edu/cong-phu-huynh-hoc-vien.js';
import { PHIEN_BAN_DONG_Y } from '../edu/dieu-khoan.js';
import {
  childMustAgree,
  readFamilyConsents,
  recordFamilyConsent,
  withdrawFamilyConsent,
} from '../edu/dong-y.js';
import {
  createRenewalRequest,
  notifyRenewalRequest,
  readParentRenewal,
  type NewRenewal,
} from '../edu/gia-han.js';
import {
  activeParents,
  childNotFound,
  childrenOf,
  readSession,
  requireChild,
  type FamilySession,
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
 * - A parent writes three things for a child: their consent (D4-07, `server/edu/dong-y.ts`), a request to go on
 *   with the next term (D4-05, `server/edu/gia-han.ts`) and an absence notice for a coming lesson (V-18,
 *   `server/edu/bao-nghi-phu-huynh.ts`). No money is shown or taken anywhere here.
 * - Limits per client address, per link, per session and for wrong links, and consent writes also per parent; the
 *   address is only counted in memory, never stored. These requests are left out of the audit log, and nothing logs a
 *   token, a name or a phone number.
 */
const WINDOW_MS = 10 * 60_000;
const perClient = createRateLimiter(envInt('EDU_PH_RATE_IP', 300), WINDOW_MS);
const perLink = createRateLimiter(envInt('EDU_PH_RATE_LINK', 30), WINDOW_MS);
const perSession = createRateLimiter(
  envInt('EDU_PH_RATE_SESSION', 200),
  WINDOW_MS,
);
const misses = createRateLimiter(envInt('EDU_PH_RATE_MISS', 20), WINDOW_MS);
/** Writes for a child per session (consents, absence notices): each one may add a row that is kept for good. */
const consentWrites = createRateLimiter(
  envInt('EDU_PH_RATE_CONSENT', 30),
  WINDOW_MS,
);
/** The same for one parent: opening the link again gives a new session, not a new allowance. */
const parentConsentWrites = createRateLimiter(
  envInt('EDU_PH_RATE_CONSENT_PARENT', 60),
  WINDOW_MS,
);

/** Forgets every count (tests). */
export function resetPortalLimits(): void {
  perClient.reset();
  perLink.reset();
  perSession.reset();
  misses.reset();
  consentWrites.reset();
  parentConsentWrites.reset();
}

// Any short text: a malformed token must answer the same 404 as a wrong one.
const OpenInput = z.strictObject({
  token: z.string().max(200),
  /** The last four digits of the parent's phone number; not needed where this link already has a session. */
  bonSo: z.string().max(20).optional(),
});
const NoInput = z.strictObject({});
const ChildInput = z.strictObject({ hocVienId: z.number().int().positive() });
const ConsentInput = z.strictObject({
  hocVienId: z.number().int().positive(),
  mucDich: z.enum(CONSENT_PURPOSES),
  dongY: z.boolean(),
  /** The child agrees too; needed to agree for a child of 7 or more. */
  treDongY: z.boolean().default(false),
  /** The version of the wording the parent read. */
  phienBan: z.string().max(32),
});
const AbsenceInput = z.strictObject({
  hocVienId: z.number().int().positive(),
  ngay: z.iso.date(),
  gioBatDau: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/u),
});
const WithdrawInput = z.strictObject({
  hocVienId: z.number().int().positive(),
  mucDich: z.enum(CONSENT_PURPOSES),
});

const PATHS = [
  '/congPhuHuynh/moLink',
  '/congPhuHuynh/dangXuat',
  '/congPhuHuynh/tongQuan',
  '/congPhuHuynh/hocVien',
  '/congPhuHuynh/baoNghi',
  '/congPhuHuynh/dongY',
  '/congPhuHuynh/dongY/ghiNhan',
  '/congPhuHuynh/dongY/rutLai',
  '/congPhuHuynh/giaHan',
  '/congPhuHuynh/giaHan/xem',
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
const digitsRequired = () =>
  new ApiError({
    status: 'INVALID_ARGUMENT',
    reason: 'EDU_PORTAL_DIGITS_REQUIRED',
    domain: 'edu',
    message: 'Enter the last four digits of your phone number.',
  });
const digitsWrong = () =>
  new ApiError({
    status: 'INVALID_ARGUMENT',
    reason: 'EDU_PORTAL_DIGITS_WRONG',
    domain: 'edu',
    message: 'Those digits do not match.',
  });
const digitsLocked = () =>
  new ApiError({
    status: 'RESOURCE_EXHAUSTED',
    reason: 'EDU_PORTAL_DIGITS_LOCKED',
    domain: 'edu',
    message: 'Too many wrong answers; try again in 15 minutes.',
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
    const concurrency = app.container.resolve(concurrencyServiceToken);
    const cookie = portalCookie(app.publicBasePath);
    const router = new Hono();
    const query = () => database.connection().query;
    const callerAddress = (c: Context): string =>
      auth.clientAddress(c.req.raw, getClientAddress(c)) ?? UNKNOWN_CLIENT;
    /**
     * Takes one answer to "the last four digits". Counted under the lock, so answers sent at the same moment cannot
     * get past the limit; the refusal is thrown by the caller, after the count is saved.
     */
    const answerDigits = (linkId: number, right: boolean, now: Date) =>
      withPortalLock(concurrency, () =>
        database.transaction(async (connection) => {
          const q = connection.query;
          const row = await q
            .selectFrom('eduLinkPhuHuynh')
            .select(['soLanSai', 'khoaDen'])
            .where('id', '=', linkId)
            .executeTakeFirstOrThrow();
          if (
            row.khoaDen != null &&
            new Date(row.khoaDen as string).getTime() > now.getTime()
          )
            return 'locked' as const;
          const wrong = right ? 0 : Number(row.soLanSai) + 1;
          const lock = wrong >= PORTAL_WRONG_LIMIT;
          await q
            .updateTable('eduLinkPhuHuynh')
            .set({
              soLanSai: lock ? 0 : wrong,
              khoaDen: lock
                ? new Date(now.getTime() + PORTAL_WRONG_LOCK_MS)
                : null,
            })
            .where('id', '=', linkId)
            .execute();
          return right
            ? ('right' as const)
            : lock
              ? ('locked' as const)
              : ('wrong' as const);
        }),
      );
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

    /**
     * Writes for one child of the session: under the portal lock and in one transaction, so a child that was just
     * untied, or a link that was just revoked by a change of the children, writes nothing. `write` gets the parent of
     * the session that is tied to the child.
     */
    const writeForChild = async (
      c: Context,
      session: FamilySession,
      hocVienId: number,
      write: (q: ReturnType<typeof query>, phuHuynhId: number) => Promise<void>,
    ) => {
      if (!consentWrites.hit(String(session.id))) throw tooMany();
      if (!parentConsentWrites.hit(session.phuHuynhIds.join(',')))
        throw tooMany();
      await withPortalLock(concurrency, () =>
        database.transaction(async (connection) => {
          const q = connection.query;
          const live = await readSession(q, getCookie(c, cookie.name));
          if (!live) throw signedOut();
          await requireChild(q, live, hocVienId);
          const tie = await q
            .selectFrom('eduHocVienPhuHuynh')
            .select('phuHuynhId')
            .where('hocVienId', '=', hocVienId)
            .where('phuHuynhId', 'in', [...live.phuHuynhIds])
            .executeTakeFirstOrThrow();
          await write(q, Number(tie.phuHuynhId));
        }),
      );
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
        const { token, bonSo } = c.req.valid('json');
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
        const phone =
          link &&
          linkState(link, now.getTime()) === 'hoat_dong' &&
          (await activeParents(query(), [Number(link.phuHuynhId)])).length > 0
            ? await linkPhone(query(), link)
            : undefined;
        if (!link || !phone) {
          // A guess costs: wrong links are counted apart, and far fewer are allowed.
          if (!misses.hit(address)) throw tooMany();
          throw unavailable();
        }
        if (!perLink.hit(tokenHash)) throw tooMany();
        if (bonSo === undefined) {
          // The same link opened again where it is already open: nothing to prove twice.
          const open = await readSession(query(), getCookie(c, cookie.name));
          if (open?.linkId !== Number(link.id)) throw digitsRequired();
          return c.json({ data: { hetHan: open.hetHan.toISOString() } });
        }
        const answer = await answerDigits(
          Number(link.id),
          bonSo === phone.slice(-4),
          now,
        );
        if (answer === 'locked') throw digitsLocked();
        if (answer === 'wrong') throw digitsWrong();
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
      '/congPhuHuynh/dongY',
      declare(
        'The consents of one child of the signed-in parent, with the wording to agree to',
        'getParentConsents',
      ),
      describeAudit(false),
      apiValidator('json', ChildInput),
      async (c) => {
        const session = await signedIn(c);
        const child = await requireChild(
          query(),
          session,
          c.req.valid('json').hocVienId,
        );
        return c.json({ data: await readFamilyConsents(query(), child.id) });
      },
    );

    router.post(
      '/congPhuHuynh/dongY/ghiNhan',
      declare(
        'The signed-in parent agrees or disagrees for one child',
        'recordParentConsent',
      ),
      // The row of the consent is the record: who, when, through what and to which version.
      describeAudit(false),
      apiValidator('json', ConsentInput),
      async (c) => {
        const session = await signedIn(c);
        const input = c.req.valid('json');
        await writeForChild(
          c,
          session,
          input.hocVienId,
          async (q, phuHuynhId) => {
            if (input.phienBan !== PHIEN_BAN_DONG_Y)
              throw new ApiError({
                status: 'INVALID_ARGUMENT',
                reason: 'EDU_CONSENT_TERMS_VERSION',
                domain: 'edu',
                message: 'The terms have changed; read them again.',
              });
            const childNeeded = await childMustAgree(q, input.hocVienId);
            if (input.dongY && childNeeded && !input.treDongY)
              throw new ApiError({
                status: 'INVALID_ARGUMENT',
                reason: 'EDU_CONSENT_CHILD_REQUIRED',
                domain: 'edu',
                message: 'A child of 7 or more has to agree too.',
              });
            await recordFamilyConsent(q, {
              hocVienId: input.hocVienId,
              phuHuynhId,
              mucDich: input.mucDich,
              dongY: input.dongY,
              treDongY: input.dongY && childNeeded,
              now: new Date(),
            });
          },
        );
        return c.json({
          data: await readFamilyConsents(query(), input.hocVienId),
        });
      },
    );

    router.post(
      '/congPhuHuynh/dongY/rutLai',
      declare(
        'The signed-in parent withdraws a consent for one child',
        'withdrawParentConsent',
      ),
      describeAudit(false),
      apiValidator('json', WithdrawInput),
      async (c) => {
        const session = await signedIn(c);
        const input = c.req.valid('json');
        await writeForChild(
          c,
          session,
          input.hocVienId,
          async (q, phuHuynhId) => {
            await withdrawFamilyConsent(q, {
              hocVienId: input.hocVienId,
              phuHuynhId,
              mucDich: input.mucDich,
              now: new Date(),
            });
          },
        );
        return c.json({
          data: await readFamilyConsents(query(), input.hocVienId),
        });
      },
    );

    router.post(
      '/congPhuHuynh/baoNghi',
      declare(
        'The signed-in parent says one child will miss a coming lesson',
        'reportParentAbsence',
      ),
      // The row of the notice is the record.
      describeAudit(false),
      apiValidator('json', AbsenceInput),
      async (c) => {
        const session = await signedIn(c);
        const input = c.req.valid('json');
        const child = await requireChild(query(), session, input.hocVienId);
        // Only a lesson the parent's own page offers: coming, not called off, not started.
        const page = await readParentChildPage(database, child);
        const lesson = page?.lichSapToi.find(
          (row) => row.ngay === input.ngay && row.gioBatDau === input.gioBatDau,
        );
        if (!lesson?.baoNghi)
          throw new ApiError({
            status: 'INVALID_ARGUMENT',
            reason: 'EDU_NO_LESSON',
            domain: 'edu',
            message: 'The class has no lesson at this time.',
          });
        if (lesson.baoNghi === 'co_the')
          await writeForChild(c, session, child.id, (q, phuHuynhId) =>
            writeParentNotice(q, {
              ...input,
              phuHuynhId,
              now: new Date(),
            }),
          );
        return c.json({ data: await readParentChildPage(database, child) });
      },
    );

    router.post(
      '/congPhuHuynh/giaHan/xem',
      declare(
        'Whether one child of the signed-in parent is due, and whether a renewal request is waiting',
        'getParentRenewal',
      ),
      describeAudit(false),
      apiValidator('json', ChildInput),
      async (c) => {
        const session = await signedIn(c);
        const child = await requireChild(
          query(),
          session,
          c.req.valid('json').hocVienId,
        );
        return c.json({ data: await readParentRenewal(query(), child.id) });
      },
    );

    /** The request is saved either way: a notification that fails is logged without anything about the family. */
    const tellStaff = async (request: NewRenewal): Promise<void> => {
      if (!app.container.has(notificationServiceToken)) return;
      try {
        await notifyRenewalRequest(
          database,
          app.container.resolve(notificationServiceToken),
          request,
        );
      } catch {
        if (app.container.has(loggingToken))
          app.container
            .resolve(loggingToken)
            .getLogger('edu-parent-portal')
            .warn(
              `Renewal request ${request.id} was saved, but the staff could not be notified.`,
            );
      }
    };

    router.post(
      '/congPhuHuynh/giaHan',
      declare(
        'The signed-in parent asks to go on with the next term for one child',
        'requestParentRenewal',
      ),
      // The row of the request is the record.
      describeAudit(false),
      apiValidator('json', ChildInput),
      async (c) => {
        const session = await signedIn(c);
        const { hocVienId } = c.req.valid('json');
        // The check "no request is open" and the write are one step: under the lock and in one transaction.
        const made = await withPortalLock(concurrency, () =>
          database.transaction(async (connection) => {
            const q = connection.query;
            const live = await readSession(q, getCookie(c, cookie.name));
            if (!live || live.id !== session.id) throw signedOut();
            await requireChild(q, live, hocVienId);
            const tie = await q
              .selectFrom('eduHocVienPhuHuynh')
              .select('phuHuynhId')
              .where('hocVienId', '=', hocVienId)
              .where('phuHuynhId', 'in', [...live.phuHuynhIds])
              .executeTakeFirstOrThrow();
            return createRenewalRequest(q, {
              hocVienId,
              phuHuynhId: Number(tie.phuHuynhId),
              now: new Date(),
            });
          }),
        );
        await tellStaff(made);
        return c.json({ data: await readParentRenewal(query(), hocVienId) });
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
