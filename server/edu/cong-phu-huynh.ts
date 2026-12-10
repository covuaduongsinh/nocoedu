import type { DatabaseManager } from '@nocobase/db';
import {
  createAppCookieScope,
  joinBasePath,
} from '@nocobase/app-server/support';

import { linkState } from './btvn.js';
import { chunksOf } from './read-all.js';

/**
 * The rules of the parent portal (D4-01a of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): the
 * switch, the lifetimes, the cookie, and ending the access of a parent. What a session may see is in `gia-dinh.ts`.
 *
 * - **Off by default.** Every route answers as if it did not exist until `EDU_PARENT_PORTAL` is `1` or `true`.
 * - A link is a random 256-bit token shown once; only its SHA-256 is stored. Opening it gives the browser a session
 *   cookie, again a random token of which only the hash is stored.
 * - A parent has at most one live link: a new one ends the one before, with every session opened from it.
 */
export const portalOn = (): boolean =>
  ['1', 'true'].includes(
    (process.env.EDU_PARENT_PORTAL ?? '').trim().toLowerCase(),
  );

export const PORTAL_LINK_DAYS = 90;
export const PORTAL_SESSION_DAYS = 30;
/** A link that ended this many days ago is deleted (until then the staff still see "expired" or "revoked"). */
export const PORTAL_LINK_KEEP_DAYS = 30;
/** A session that ended this many days ago is deleted. */
export const PORTAL_SESSION_KEEP_DAYS = 7;
/** The lock under which a link is made, so one parent never gets two live links from two requests. */
export const PORTAL_LOCK = 'edu:cong-phu-huynh';

export const DAY_MS = 86_400_000;

/**
 * The cookie of a parent session. Its path is the portal's own API under the base path the application runs at, so the
 * browser sends it nowhere else; its name carries the base path, so two applications on one host never share it.
 */
export function portalCookie(publicBasePath: string) {
  return {
    name: `edu_ph_phien_${createAppCookieScope(publicBasePath)}`,
    options: {
      path: joinBasePath(publicBasePath, '/api/congPhuHuynh'),
      httpOnly: true,
      // Always, also in development: browsers accept a Secure cookie on localhost.
      secure: true,
      sameSite: 'Strict' as const,
    },
  };
}

type Query = ReturnType<DatabaseManager['connection']>['query'];

const linkIdsOf = async (
  query: Query,
  phuHuynhIds: readonly number[],
): Promise<number[]> =>
  phuHuynhIds.length
    ? (
        await query
          .selectFrom('eduLinkPhuHuynh')
          .select('id')
          .where('phuHuynhId', 'in', [...phuHuynhIds])
          .execute()
      ).map((row) => Number(row.id))
    : [];

/** Ends every link of these parents and every session opened from one. */
export async function revokeAccess(
  query: Query,
  phuHuynhIds: readonly number[],
  now: Date = new Date(),
): Promise<{ soLink: number; soPhien: number }> {
  const linkIds = await linkIdsOf(query, phuHuynhIds);
  let soLink = 0;
  let soPhien = 0;
  for (const part of chunksOf(linkIds, 400)) {
    soLink += Number(
      (
        await query
          .updateTable('eduLinkPhuHuynh')
          .set({ thuHoiLuc: now })
          .where('id', 'in', part)
          .where('thuHoiLuc', 'is', null)
          .execute()
      ).updatedCount,
    );
    soPhien += Number(
      (
        await query
          .updateTable('eduPhienPhuHuynh')
          .set({ thuHoiLuc: now })
          .where('linkId', 'in', part)
          .where('thuHoiLuc', 'is', null)
          .execute()
      ).updatedCount,
    );
  }
  return { soLink, soPhien };
}

/**
 * Removes every link and session of a parent that is deleted. Rows left behind would belong to whoever gets that id
 * next (SQLite gives the highest id again).
 */
export async function deleteAccess(
  query: Query,
  phuHuynhId: number,
): Promise<void> {
  for (const part of chunksOf(await linkIdsOf(query, [phuHuynhId]), 400)) {
    await query
      .deleteFrom('eduPhienPhuHuynh')
      .where('linkId', 'in', part)
      .execute();
    await query.deleteFrom('eduLinkPhuHuynh').where('id', 'in', part).execute();
  }
}

const timeOf = (value: unknown): number =>
  value == null ? 0 : new Date(value as string).getTime();

/** When a link or a session stopped working: revoked or expired, whichever came first. */
const endOf = (row: { hetHan?: unknown; thuHoiLuc?: unknown }): number =>
  row.thuHoiLuc == null
    ? timeOf(row.hetHan)
    : Math.min(timeOf(row.thuHoiLuc), timeOf(row.hetHan));

/** The nightly clean-up: sessions and links that ended long enough ago. It only ever deletes what opens nothing. */
export async function purgeOldPortalAccess(
  database: DatabaseManager,
  now: Date = new Date(),
): Promise<{ soLink: number; soPhien: number }> {
  const linkCutoff = now.getTime() - PORTAL_LINK_KEEP_DAYS * DAY_MS;
  const sessionCutoff = now.getTime() - PORTAL_SESSION_KEEP_DAYS * DAY_MS;
  return database.transaction(async (connection) => {
    const q = connection.query;
    const deadLinks = (
      await q
        .selectFrom('eduLinkPhuHuynh')
        .select(['id', 'hetHan', 'thuHoiLuc'])
        .execute()
    )
      .filter(
        (link) =>
          linkState(link, now.getTime()) !== 'hoat_dong' &&
          endOf(link) < linkCutoff,
      )
      .map((link) => Number(link.id));
    const gone = new Set(deadLinks);
    const deadSessions = (
      await q
        .selectFrom('eduPhienPhuHuynh')
        .select(['id', 'linkId', 'hetHan', 'thuHoiLuc'])
        .execute()
    )
      .filter(
        (session) =>
          endOf(session) < sessionCutoff || gone.has(Number(session.linkId)),
      )
      .map((session) => Number(session.id));
    for (const part of chunksOf(deadSessions, 400))
      await q.deleteFrom('eduPhienPhuHuynh').where('id', 'in', part).execute();
    for (const part of chunksOf(deadLinks, 400))
      await q.deleteFrom('eduLinkPhuHuynh').where('id', 'in', part).execute();
    return { soLink: deadLinks.length, soPhien: deadSessions.length };
  });
}
