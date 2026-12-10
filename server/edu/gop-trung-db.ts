import type { DatabaseManager, RepositoryPolicy } from '@nocobase/db';
import { buildFilter } from '@nocobase/repository-input';

import { activeParentWithPhone, resolveChain } from './gop-trung.js';
import type { Row } from './read-all.js';
import { eduError } from '../routes/edu-support.js';

/**
 * Reads around merged parents (D2-05) that several write routes share: which parent a phone number stands for once a
 * parent was merged, and the refusal to write anything new on a merged parent.
 */
type Connection = Pick<
  ReturnType<DatabaseManager['connection']>,
  'query' | 'repository'
>;

/** Every merged parent with the parent it was merged into; the merged parents are few, so one read. */
export async function mergedParents(
  connection: Pick<Connection, 'query'>,
): Promise<Map<number, number>> {
  const rows = await connection.query
    .selectFrom('eduPhuHuynh')
    .select(['id', 'gopVaoId'])
    .where('gopVaoId', 'is not', null)
    .execute();
  return new Map(rows.map((row) => [Number(row.id), Number(row.gopVaoId)]));
}

/** The parent kept at the end of the chain of `id` (`id` itself when it was not merged); `undefined` when broken. */
export const keptParentId = (
  id: number,
  merged: ReadonlyMap<number, number>,
): number | undefined => resolveChain(id, (at) => merged.get(at) ?? null);

/**
 * The parent to reuse for a phone number among those `policy` lets through: an active one with that number; else, when
 * only a merged one has it, the parent kept at the end of its chain, provided `policy` lets that one through too.
 */
export async function reusableParent(
  connection: Connection,
  policy: RepositoryPolicy,
  phone: string,
): Promise<Row | undefined> {
  const parents = connection.repository('eduPhuHuynh').withPolicy(policy);
  const active = await parents.findOne({
    filter: activeParentWithPhone(phone),
  });
  if (active) return active;
  const merged = await parents.findOne({
    filter: buildFilter((f) =>
      f.and([
        f.string('soDienThoai').eq(phone),
        f.number('gopVaoId').notEmpty(),
      ]),
    ),
  });
  if (!merged) return undefined;
  const kept = keptParentId(Number(merged.id), await mergedParents(connection));
  if (kept === undefined) return undefined;
  return (await parents.findOne({ filter: { id: kept } })) ?? undefined;
}

/** Nothing new is written on a merged parent: its family is the parent it was merged into. */
export async function refuseMergedParent(
  connection: Pick<Connection, 'query'>,
  id: number,
  field = 'phuHuynhId',
): Promise<void> {
  const row = await connection.query
    .selectFrom('eduPhuHuynh')
    .select('gopVaoId')
    .where('id', '=', id)
    .executeTakeFirst();
  if (row && row.gopVaoId != null) {
    throw eduError(
      'FAILED_PRECONDITION',
      'EDU_PARENT_IS_MERGED',
      'This parent was merged into another one: use the parent kept.',
      field,
    );
  }
}
