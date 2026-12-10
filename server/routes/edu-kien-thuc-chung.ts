import type { DatabaseManager } from '@nocobase/db';

import { activeSkills, readCatalog } from '../edu/kien-thuc-doc.js';
import type { Row } from '../edu/read-all.js';
import { eduError, optionalPolicy, policiesOf } from './edu-support.js';

/** The checks on the skills of a session, shared by `/buoiHoc/kyNang/luu` and `/buoiHoc/luuTron`. */
type Context = Parameters<typeof policiesOf>[0];

const notFound = (reason: string, message: string) =>
  eduError('NOT_FOUND', reason, message);

/** The group, only when it belongs to the class and the caller's `edu.lopNhom` scope covers it. */
export async function groupOfClass(
  c: Context,
  database: DatabaseManager,
  lopId: number,
  nhomId: number,
): Promise<Row> {
  const policy = await optionalPolicy(c, 'edu.lopNhom', 'view', 'eduLopNhom');
  const group = policy
    ? await database
        .repository('eduLopNhom')
        .withPolicy(policy)
        .findOne({ filter: { id: nhomId } })
    : null;
  if (!group || Number(group.lopId) !== lopId)
    throw notFound('EDU_GROUP_NOT_FOUND', 'Group not found.');
  return group;
}

/**
 * Checks one choice of skills: the group (if any) is an active group of the class and every skill is an active skill of
 * an active topic. Returns the ids without repeats. Reads only; call it before opening a transaction.
 */
export async function checkTaughtChoice(
  c: Context,
  database: DatabaseManager,
  lopId: number,
  choice: {
    readonly nhomId: number | null;
    readonly kyNangIds: readonly number[];
  },
): Promise<number[]> {
  const ids = [...new Set(choice.kyNangIds)];
  if (choice.nhomId !== null) {
    const group = await groupOfClass(c, database, lopId, choice.nhomId);
    if (group.trangThai !== 'hoat_dong')
      throw eduError(
        'FAILED_PRECONDITION',
        'EDU_GROUP_HIDDEN',
        'This group is hidden.',
        'nhomId',
      );
  }
  const policies = await policiesOf(c, 'edu.chuongTrinh', 'view');
  const chuDe = policies.eduChuDe;
  const kyNang = policies.eduKyNang;
  if (!chuDe || !kyNang)
    throw eduError(
      'PERMISSION_DENIED',
      'EDU_PERMISSION_DENIED',
      'This action is not allowed.',
    );
  const catalog = await readCatalog(database, { chuDe, kyNang });
  // Only active skills of active topics may be taught.
  const usable = new Set(activeSkills(catalog).map((s) => Number(s.id)));
  const known = new Set(catalog.skills.map((s) => Number(s.id)));
  for (const id of ids) {
    if (!known.has(id))
      throw notFound('EDU_SKILL_NOT_FOUND', 'Skill not found.');
    if (!usable.has(id))
      throw eduError(
        'FAILED_PRECONDITION',
        'EDU_SKILL_HIDDEN',
        'This skill is hidden.',
        'kyNangIds',
      );
  }
  return ids;
}
