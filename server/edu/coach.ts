import type { DatabaseManager } from '@nocobase/db';

import { asText } from './names.js';

/** The permission set that makes an account a coach (`EDU_NOT_A_COACH` is raised for anybody else). */
export const COACH_SET = 'edu_hlv';

/** Whether the account holds the coach permission set (assigned directly to it). */
export async function isCoach(
  database: DatabaseManager,
  userId: string,
): Promise<boolean> {
  if (userId.length === 0) return false;
  const row = await database
    .connection()
    .query.selectFrom('authorizationPermissionSetAssignments')
    .select('id')
    .where('subjectType', '=', 'user')
    .where('subjectId', '=', userId)
    .where('permissionSetKey', '=', COACH_SET)
    .executeTakeFirst();
  return Boolean(row);
}

/** The ids of the active accounts that hold the coach permission set. */
export async function coachIds(database: DatabaseManager): Promise<string[]> {
  const q = database.connection().query;
  const rows = await q
    .selectFrom('authorizationPermissionSetAssignments')
    .select('subjectId')
    .where('subjectType', '=', 'user')
    .where('permissionSetKey', '=', COACH_SET)
    .execute();
  const candidates = [...new Set(rows.map((row) => asText(row.subjectId)))];
  if (candidates.length === 0) return [];
  const active = await q
    .selectFrom('user')
    .select('id')
    .where('id', 'in', candidates)
    .where('disabledAt', 'is', null)
    .execute();
  return active.map((row) => asText(row.id));
}
