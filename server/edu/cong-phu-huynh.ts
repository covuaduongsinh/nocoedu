import { BlockList, isIP } from 'node:net';

import type { ConcurrencyService } from '@nocobase/app-plugin-concurrency/server';
import type { DatabaseManager } from '@nocobase/db';
import {
  createAppCookieScope,
  joinBasePath,
} from '@nocobase/app-server/support';

import { hashToken, linkState } from './btvn.js';
import { phoneKey } from './gop-trung.js';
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

/**
 * The only networks a reverse proxy is accepted from: the loopback and private blocks. A public address or range would
 * trust senders that are not the proxy, so a visitor could write the address they are counted by. IPv4-mapped IPv6
 * (`::ffff:0:0/96`, which stands for every IPv4 address) is in none of them.
 */
const PROXY_BLOCKS = (
  [
    ['127.0.0.0', 8, 'ipv4'],
    ['10.0.0.0', 8, 'ipv4'],
    ['172.16.0.0', 12, 'ipv4'],
    ['192.168.0.0', 16, 'ipv4'],
    ['::1', 128, 'ipv6'],
    ['fc00::', 7, 'ipv6'],
  ] as const
).map(([network, bits, family]) => {
  const list = new BlockList();
  list.addSubnet(network, bits, family);
  return { list, bits, family };
});

/** An address, or a CIDR range lying wholly inside one of `PROXY_BLOCKS`. */
const isPrivateAddressOrRange = (entry: unknown): boolean => {
  if (typeof entry !== 'string') return false;
  const [address = '', prefix, ...rest] = entry.trim().split('/');
  const version = isIP(address);
  if (!version || rest.length) return false;
  if (prefix !== undefined && !/^\d+$/u.test(prefix)) return false;
  const family = version === 4 ? 'ipv4' : 'ipv6';
  const width = version === 4 ? 32 : 128;
  const bits = prefix === undefined ? width : Number(prefix);
  return (
    bits <= width &&
    PROXY_BLOCKS.some(
      (block) =>
        block.family === family &&
        bits >= block.bits &&
        block.list.check(address, family),
    )
  );
};

/**
 * Whether the portal must stay shut because the application cannot tell one visitor from another: in production the
 * requests come through a reverse proxy, and without `auth.advanced.ipAddress.trustedProxies`
 * (`AUTH_TRUSTED_PROXIES`) every family has the proxy's address and shares one rate limit, so one visitor can lock all
 * the others out. There must be at least one entry and **every** entry must be a private or loopback address or range:
 * one public or wider range among good entries already lets a visitor choose the address they are counted by, and a
 * mistyped entry means the proxy it was meant to name is not trusted.
 */
export function portalLacksTrustedProxies(app: {
  readonly nodeEnv?: string;
  readonly config: { get(path: string): unknown };
}): boolean {
  if (app.nodeEnv !== 'production') return false;
  const auth = app.config.get('auth') as
    { advanced?: { ipAddress?: { trustedProxies?: unknown } } } | undefined;
  const entries = auth?.advanced?.ipAddress?.trustedProxies;
  return !(
    Array.isArray(entries) &&
    entries.length > 0 &&
    entries.every(isPrivateAddressOrRange)
  );
}

/** Wrong answers in a row before a link takes no answer for a while (V-18). The link itself is never ended by them. */
export const PORTAL_WRONG_LIMIT = 5;
export const PORTAL_WRONG_LOCK_MS = 15 * 60_000;

/** The digits of a number a link can be made for, `''` when the record holds none, or more than one. */
export function portalPhone(value: unknown): string {
  const digits = phoneKey(typeof value === 'string' ? value : '');
  return digits.length <= 15 ? digits : '';
}

/** What a link keeps of the number it was made for: enough to tell whether it changed, salted with the link's own hash. */
export const phoneStamp = (tokenHash: string, digits: string): string =>
  hashToken(`${tokenHash}:${digits}`);

/** The parent's number as it is now, if it is still the one the link was made for. */
export async function linkPhone(
  query: ReturnType<DatabaseManager['connection']>['query'],
  link: {
    readonly phuHuynhId?: unknown;
    readonly tokenHash?: unknown;
    readonly soDienThoaiHash?: unknown;
  },
): Promise<string | undefined> {
  const parent = await query
    .selectFrom('eduPhuHuynh')
    .select('soDienThoai')
    .where('id', '=', Number(link.phuHuynhId))
    .executeTakeFirst();
  const digits = portalPhone(parent?.soDienThoai);
  return digits &&
    phoneStamp(String(link.tokenHash), digits) === link.soDienThoaiHash
    ? digits
    : undefined;
}

export const PORTAL_LINK_DAYS = 90;
export const PORTAL_SESSION_DAYS = 30;
/** A link that ended this many days ago is deleted (until then the staff still see "expired" or "revoked"). */
export const PORTAL_LINK_KEEP_DAYS = 30;
/** A session that ended this many days ago is deleted. */
export const PORTAL_SESSION_KEEP_DAYS = 7;
/**
 * The lock under which a link is made, so one parent never gets two live links from two requests. Whatever changes the
 * children of a parent (tying one to an existing parent, merging two parents) runs under it too: otherwise a link being
 * made at the same moment could be written after the change ended the old ones, and survive it.
 */
export const PORTAL_LOCK = 'edu:cong-phu-huynh';

/** Runs `run` under {@link PORTAL_LOCK}. Take it before opening a transaction, never inside one. */
export async function withPortalLock<T>(
  concurrency: ConcurrencyService,
  run: () => Promise<T>,
): Promise<T> {
  const manager = await concurrency.getManager();
  return (await manager.createSynchronous(PORTAL_LOCK)).run(run);
}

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
 * Called when a student is tied to a parent record that already exists. A link shows every child of the parent, and the
 * record may have been reused only because two families share a phone number, so a live link and its sessions always
 * end, whoever adds the child; the staff check the family and make a new link. Returns whether a live link was ended.
 */
export async function endAccessOnNewChild(
  query: Query,
  phuHuynhId: number,
): Promise<boolean> {
  const now = Date.now();
  const live = (
    await query
      .selectFrom('eduLinkPhuHuynh')
      .select(['hetHan', 'thuHoiLuc'])
      .where('phuHuynhId', '=', phuHuynhId)
      .where('thuHoiLuc', 'is', null)
      .execute()
  ).some((link) => linkState(link, now) === 'hoat_dong');
  if (!live) return false;
  await revokeAccess(query, [phuHuynhId]);
  return true;
}

/**
 * The bulk form of {@link endAccessOnNewChild}, for what ties many children at once (the restore of a snapshot, the
 * command-line CSV import). Reads the unended links once, so naming thousands of parents costs little. Returns how many
 * parents had a live link ended. Call it in the same transaction as the writes that tie the children.
 */
export async function endAccessOnNewChildren(
  query: Query,
  phuHuynhIds: Iterable<number>,
): Promise<number> {
  const gained = new Set(phuHuynhIds);
  if (!gained.size) return 0;
  const now = Date.now();
  const ended = [
    ...new Set(
      (
        await query
          .selectFrom('eduLinkPhuHuynh')
          .select(['phuHuynhId', 'hetHan', 'thuHoiLuc'])
          .where('thuHoiLuc', 'is', null)
          .execute()
      )
        .filter(
          (link) =>
            gained.has(Number(link.phuHuynhId)) &&
            linkState(link, now) === 'hoat_dong',
        )
        .map((link) => Number(link.phuHuynhId)),
    ),
  ];
  for (const part of chunksOf(ended, 400)) await revokeAccess(query, part);
  return ended.length;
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
