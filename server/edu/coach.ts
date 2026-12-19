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

/** The NocoEdu permission sets that make an account staff of the club (the API-document set is a service account). */
export const STAFF_SETS = [
  'edu_quan_tri',
  'edu_quan_ly_co_so',
  'edu_ke_toan',
  COACH_SET,
] as const;

/** The reading set of the AI assistant account (PLAN-DSC-EDU-MAUSBOT-17). Not a staff set. */
export const BOT_SET = 'edu_bot';

export async function activeHolders(
  database: DatabaseManager,
  sets: readonly string[],
): Promise<string[]> {
  const q = database.connection().query;
  const rows = await q
    .selectFrom('authorizationPermissionSetAssignments')
    .select('subjectId')
    .where('subjectType', '=', 'user')
    .where('permissionSetKey', 'in', [...sets])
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

/** The ids of the active accounts that hold one of the staff permission sets (E-01: who a task can be given to). */
export function staffIds(database: DatabaseManager): Promise<string[]> {
  return activeHolders(database, STAFF_SETS);
}

/** Who a task of the to-do list can be given to: the staff and the AI assistant account. */
export function taskAssigneeIds(database: DatabaseManager): Promise<string[]> {
  return activeHolders(database, [...STAFF_SETS, BOT_SET]);
}
