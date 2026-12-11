import { describeAudit } from '@nocobase/audit';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { concurrencyServiceToken } from '@nocobase/app-plugin-concurrency/server';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponses,
  apiNotFoundHandler,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { hashToken, linkState, newToken } from '../edu/btvn.js';
import {
  DAY_MS,
  PORTAL_LINK_DAYS,
  linkPhone,
  phoneStamp,
  portalLacksTrustedProxies,
  portalOn,
  portalPhone,
  revokeAccess,
  withPortalLock,
} from '../edu/cong-phu-huynh.js';
import { anyOf } from '../edu/filters.js';
import { refuseMergedParent } from '../edu/gop-trung-db.js';
import { readAllRows, readRowsByIds, type Row } from '../edu/read-all.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  policyOf,
  type EduEnv,
} from './edu-support.js';

/**
 * The parent portal, the staff's side (D4-01a of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * **Off by default** with the public side: until `EDU_PARENT_PORTAL` is on, these paths are not even registered (and
 * answer the router's own 404 if the switch goes off while the process runs).
 *
 * Every route has `auth.required()` and the composite action `edu.congPhuHuynh`: `view` (administrator, branch manager
 * of their branches, accountant) or `manage` (administrator, branch manager). A parent outside the caller's scope is
 * "not found". **A link shows every child of the parent**, so it is made only by somebody who sees all of them: a branch
 * manager cannot make one for a parent who also has a child at another branch.
 */
const Id = z.coerce.number().int().positive();
const OneInput = z.strictObject({ phuHuynhId: Id });
const ListInput = z.strictObject({
  phuHuynhIds: z.array(Id).min(1).max(200).optional(),
});
/** Links one list reads; dead ones are cleaned up every night, so a club stays far below it. */
const MAX_LINKS = 5000;

const PATHS = [
  '/congPhuHuynh/taoLink',
  '/congPhuHuynh/thuHoi',
  '/congPhuHuynh/danhSach',
];

const declare = (summary: string, operationId: string) =>
  describeRoute({
    tags: ['NocoEdu'],
    summary,
    operationId,
    description: 'Only when EDU_PARENT_PORTAL is on.',
    responses: {
      '200': dataResponse(z.object({}).passthrough()),
      ...apiErrorResponses,
    },
  });

/** The application's own answer to an unknown path while the switch is off. */
export const closedWhenPortalOff: MiddlewareHandler = async (c, next) => {
  if (!portalOn()) return apiNotFoundHandler(c);
  await next();
};

const num = (value: unknown): number => Number(value);
const iso = (value: unknown): string | null =>
  value == null ? null : new Date(value as string).toISOString();

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    // Off at start: nothing is registered, so the paths do not exist (nor appear in the API document).
    // Also while the public side is shut for want of trusted proxies: a link made then would open nothing.
    if (!portalOn() || portalLacksTrustedProxies(app)) return new Hono();
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const concurrency = app.container.resolve(concurrencyServiceToken);
    const router = new Hono<EduEnv>();

    for (const path of PATHS) {
      router.use(
        path,
        closedWhenPortalOff,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 8 * 1024 }),
      );
    }

    /** A parent the caller's `parents` scope lets through, or 404. */
    async function visibleParent(c: Context<EduEnv>, id: number) {
      const parent = await database
        .repository('eduPhuHuynh')
        .withPolicy(policyOf(c, 'eduPhuHuynh'))
        .findOne({ filter: { id } });
      if (!parent)
        throw eduError(
          'NOT_FOUND',
          'EDU_PARENT_NOT_FOUND',
          'Parent not found.',
          'phuHuynhId',
        );
    }

    router.post(
      '/congPhuHuynh/taoLink',
      declare(
        'Make the private portal link of a parent; the token is shown once',
        'createParentPortalLink',
      ),
      describeAudit({
        resource: 'eduPhuHuynh',
        action: 'createParentPortalLink',
        redact: { fields: ['token'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.congPhuHuynh', 'manage'),
      apiValidator('json', OneInput),
      async (c) => {
        const { phuHuynhId } = c.req.valid('json');
        const userId = currentUserId(c);
        await visibleParent(c, phuHuynhId);
        const token = newToken();
        const now = new Date();
        const hetHan = new Date(now.getTime() + PORTAL_LINK_DAYS * DAY_MS);
        // The checks are inside the lock with the write: a merge or a new child cannot come in between.
        await withPortalLock(concurrency, async () => {
          await refuseMergedParent(database.connection(), phuHuynhId);
          const children = (
            await database
              .connection()
              .query.selectFrom('eduHocVienPhuHuynh')
              .select('hocVienId')
              .where('phuHuynhId', '=', phuHuynhId)
              .execute()
          ).map((row) => num(row.hocVienId));
          if (!children.length)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_PORTAL_NO_CHILD',
              'This parent has no student: link one first.',
              'phuHuynhId',
            );
          const seen = await readRowsByIds(
            database,
            'eduHocVien',
            policyOf(c, 'eduHocVien'),
            children,
          );
          if (seen.size !== new Set(children).size)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_PORTAL_OTHER_BRANCH',
              'This parent has a student outside your branches: ask an administrator to make the link.',
              'phuHuynhId',
            );
          const parent = await database
            .connection()
            .query.selectFrom('eduPhuHuynh')
            .select('soDienThoai')
            .where('id', '=', phuHuynhId)
            .executeTakeFirst();
          const phone = portalPhone(parent?.soDienThoai);
          if (!phone)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_PORTAL_PHONE_REQUIRED',
              'The parent needs one valid phone number first: its last four digits open the link.',
              'phuHuynhId',
            );
          await database.transaction(async (connection) => {
            // One live link per parent: the one before ends, with every session opened from it.
            await revokeAccess(connection.query, [phuHuynhId], now);
            await connection.query
              .insertInto('eduLinkPhuHuynh')
              .values({
                phuHuynhId,
                tokenHash: hashToken(token),
                soDienThoaiHash: phoneStamp(hashToken(token), phone),
                soLanSai: 0,
                khoaDen: null,
                hetHan,
                thuHoiLuc: null,
                soLanMo: 0,
                moLanCuoiLuc: null,
                nguoiTaoId: userId,
                createdAt: now,
              })
              .execute();
          });
        });
        noteAudit(c, 'eduPhuHuynh', phuHuynhId);
        // The token is in this answer only: never cached anywhere.
        c.header('cache-control', 'no-store');
        return c.json({
          data: { phuHuynhId, token, hetHan: hetHan.toISOString() },
        });
      },
    );

    router.post(
      '/congPhuHuynh/thuHoi',
      declare(
        'Revoke the portal link of a parent and sign them out everywhere',
        'revokeParentPortalLink',
      ),
      describeAudit({
        resource: 'eduPhuHuynh',
        action: 'revokeParentPortalLink',
        resolveTargets: auditedTargets,
      }),
      needs('edu.congPhuHuynh', 'manage'),
      apiValidator('json', OneInput),
      async (c) => {
        const { phuHuynhId } = c.req.valid('json');
        await visibleParent(c, phuHuynhId);
        const result = await database.transaction((connection) =>
          revokeAccess(connection.query, [phuHuynhId]),
        );
        noteAudit(c, 'eduPhuHuynh', phuHuynhId);
        return c.json({ data: result });
      },
    );

    router.post(
      '/congPhuHuynh/danhSach',
      declare(
        'The latest portal link of each parent the caller sees (never the token)',
        'listParentPortalLinks',
      ),
      needs('edu.congPhuHuynh', 'view'),
      apiValidator('json', ListInput),
      async (c) => {
        const { phuHuynhIds } = c.req.valid('json');
        const links = await readAllRows(
          database,
          'eduLinkPhuHuynh',
          policyOf(c, 'eduLinkPhuHuynh'),
          phuHuynhIds ? anyOf('phuHuynhId', phuHuynhIds) : undefined,
          MAX_LINKS,
        );
        // Rows come by id: the last one of a parent is the newest.
        const latest = new Map<number, Row>(
          links.map((row) => [num(row.phuHuynhId), row]),
        );
        const now = Date.now();
        // A link whose parent changed number opens nothing any more: shown as revoked.
        const outdated = new Set<number>();
        for (const row of latest.values()) {
          if (linkState(row, now) !== 'hoat_dong') continue;
          const q = database.connection().query;
          const stored = await q
            .selectFrom('eduLinkPhuHuynh')
            .select(['phuHuynhId', 'tokenHash', 'soDienThoaiHash'])
            .where('id', '=', num(row.id))
            .executeTakeFirstOrThrow();
          if (!(await linkPhone(q, stored))) outdated.add(num(row.id));
        }
        return c.json({
          data: {
            link: [...latest.values()].map((row) => ({
              phuHuynhId: num(row.phuHuynhId),
              trangThai: outdated.has(num(row.id))
                ? 'thu_hoi'
                : linkState(row, now),
              hetHan: iso(row.hetHan),
              soLanMo: num(row.soLanMo),
              moLanCuoiLuc: iso(row.moLanCuoiLuc),
              taoLuc: iso(row.createdAt),
            })),
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
