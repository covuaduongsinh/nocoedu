import { ApiError } from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';

import { TOKEN_PATTERN, hashToken, linkState } from './btvn.js';
import { linkPhone } from './cong-phu-huynh.js';
import { asText, shortName } from './names.js';

/**
 * **The only place that says which children a parent session may see** (D4-01a). A parent is not a user: no permission
 * set, no policy. Every route of the portal that touches a child asks here, and the answer is computed again at every
 * request from what is in the database now:
 *
 * 1. the session of the cookie exists, was not ended and has not expired;
 * 2. the link it was opened from still exists, was not revoked and has not expired;
 * 3. the parent still exists, was not merged into another record (D2-05) and still has the phone number the link
 *    was made for (V-18);
 * 4. the child is linked to that parent today (`eduHocVienPhuHuynh`).
 *
 * So removing a link, revoking, merging or deleting takes effect at the very next request. A new route of the portal
 * takes a child only through `requireChild`.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

export interface FamilySession {
  readonly id: number;
  /** The link the session was opened from. */
  readonly linkId: number;
  readonly phuHuynhIds: readonly number[];
  readonly hetHan: Date;
}

/** What the portal reads about a child. Never the birth year, a note, the balance or the full name. */
export interface FamilyChild {
  readonly id: number;
  /** The short name: "Nguyễn M. An". */
  readonly ten: string;
  /** The name of the class, or null. */
  readonly lop: string | null;
}

/** The records among `ids` that are parents today: they exist and were not merged. */
export async function activeParents(
  query: Query,
  ids: readonly number[],
): Promise<number[]> {
  if (!ids.length) return [];
  return (
    await query
      .selectFrom('eduPhuHuynh')
      .select(['id', 'gopVaoId'])
      .where('id', 'in', [...ids])
      .execute()
  )
    .filter((row) => row.gopVaoId == null)
    .map((row) => Number(row.id));
}

function readIds(text: unknown): number[] {
  if (typeof text !== 'string') return [];
  try {
    const parsed = JSON.parse(text) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter(
          (id): id is number => Number.isInteger(id) && (id as number) > 0,
        )
      : [];
  } catch {
    return [];
  }
}

/** The live session of a cookie value, or `undefined` for every reason it is not usable. */
export async function readSession(
  query: Query,
  cookie: string | undefined,
  now: number = Date.now(),
): Promise<FamilySession | undefined> {
  if (!cookie || !TOKEN_PATTERN.test(cookie)) return undefined;
  const session = await query
    .selectFrom('eduPhienPhuHuynh')
    .selectAll()
    .where('tokenHash', '=', hashToken(cookie))
    .executeTakeFirst();
  if (!session || linkState(session, now) !== 'hoat_dong') return undefined;
  // A session opened another way is refused until the code that opens it says what keeps it alive.
  if (session.nguon !== 'link' || session.linkId == null) return undefined;
  const link = await query
    .selectFrom('eduLinkPhuHuynh')
    .select([
      'phuHuynhId',
      'hetHan',
      'thuHoiLuc',
      'tokenHash',
      'soDienThoaiHash',
    ])
    .where('id', '=', Number(session.linkId))
    .executeTakeFirst();
  if (!link || linkState(link, now) !== 'hoat_dong') return undefined;
  const phuHuynhIds = await activeParents(
    query,
    readIds(session.phuHuynhIds).filter((id) => id === Number(link.phuHuynhId)),
  );
  if (!phuHuynhIds.length || !(await linkPhone(query, link))) return undefined;
  return {
    id: Number(session.id),
    linkId: Number(session.linkId),
    phuHuynhIds,
    hetHan: new Date(session.hetHan as string),
  };
}

/** The children of the session's parents, as they are linked now, by id. */
export async function childrenOf(
  query: Query,
  session: FamilySession,
): Promise<FamilyChild[]> {
  const parents = await activeParents(query, session.phuHuynhIds);
  if (!parents.length) return [];
  const ids = [
    ...new Set(
      (
        await query
          .selectFrom('eduHocVienPhuHuynh')
          .select('hocVienId')
          .where('phuHuynhId', 'in', parents)
          .execute()
      ).map((row) => Number(row.hocVienId)),
    ),
  ];
  if (!ids.length) return [];
  const students = await query
    .selectFrom('eduHocVien')
    .select(['id', 'hoTen', 'lopId'])
    .where('id', 'in', ids)
    .orderBy('id', 'asc')
    .execute();
  const classIds = students.flatMap((row) =>
    row.lopId == null ? [] : [Number(row.lopId)],
  );
  const classes = classIds.length
    ? await query
        .selectFrom('eduLop')
        .select(['id', 'ten'])
        .where('id', 'in', classIds)
        .execute()
    : [];
  const classNames = new Map(
    classes.map((row) => [Number(row.id), asText(row.ten)]),
  );
  return students.map((row) => ({
    id: Number(row.id),
    ten: shortName(asText(row.hoTen)),
    lop: row.lopId == null ? null : (classNames.get(Number(row.lopId)) ?? null),
  }));
}

export const childNotFound = (): ApiError =>
  new ApiError({
    status: 'NOT_FOUND',
    reason: 'EDU_PORTAL_CHILD_NOT_FOUND',
    domain: 'edu',
    message: 'Student not found.',
  });

/**
 * One child of the session. A child of another family answers exactly what a student that does not exist answers, so an
 * id tells nothing.
 */
export async function requireChild(
  query: Query,
  session: FamilySession,
  hocVienId: number,
): Promise<FamilyChild> {
  const child = (await childrenOf(query, session)).find(
    (item) => item.id === hocVienId,
  );
  if (!child) throw childNotFound();
  return child;
}
