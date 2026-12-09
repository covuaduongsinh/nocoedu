import { defineSeed } from '@nocobase/db';

/**
 * Gives the NocoEdu permission sets the cash book (L2-1 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`):
 *
 * - the page `edu.soQuy`;
 * - the business resource `edu.soQuy` over `quy` (a fund) and `entry` (a ledger entry): the administrator and the
 *   accountant all records and the three actions `view`, `manage`, `void`; the branch manager the funds and entries of
 *   their branches with `view` and `manage` only (cancelling is not theirs). The coach gets nothing.
 *
 * Like the earlier grant seeds it adds each grant at the end of a set that exists and does not hold it yet, and assigns
 * nothing to anybody. Written out literally: a seed is loaded on its own and must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

interface SetPlan {
  readonly key: string;
  readonly scope: string;
  /** The actions the set holds. */
  readonly actions: readonly string[];
}

const SETS: readonly SetPlan[] = [
  {
    key: 'edu_quan_tri',
    scope: 'allRecords',
    actions: ['view', 'manage', 'void'],
  },
  {
    key: 'edu_ke_toan',
    scope: 'allRecords',
    actions: ['view', 'manage', 'void'],
  },
  {
    key: 'edu_quan_ly_co_so',
    scope: 'edu.myBranches',
    actions: ['view', 'manage'],
  },
];

export default defineSeed({
  name: '202612090001_edu_so_quy_grant',
  transaction: true,
  async run({ query }) {
    for (const plan of SETS) {
      const row = await query
        .selectFrom('authorizationPermissionSets')
        .select('grants')
        .where('key', '=', plan.key)
        .executeTakeFirst();
      if (!row) continue;
      let grants: unknown = row.grants;
      while (typeof grants === 'string') grants = JSON.parse(grants) as unknown;
      if (!Array.isArray(grants)) continue;
      const list = grants as Grant[];
      const holds = (type: string, id: string) =>
        list.some(
          (grant) => grant.resource.type === type && grant.resource.id === id,
        );
      let changed = false;
      if (!holds('page', 'edu.soQuy')) {
        list.push({
          resource: { type: 'page', id: 'edu.soQuy' },
          actions: [{ action: 'access' }],
        });
        changed = true;
      }
      if (!holds('composite', 'edu.soQuy')) {
        list.push({
          resource: { type: 'composite', id: 'edu.soQuy' },
          actions: plan.actions.map((action) => ({
            action,
            policy: {
              type: 'composite',
              scopes: { quy: plan.scope, entry: plan.scope },
            },
          })),
        });
        changed = true;
      }
      if (!changed) continue;
      await query
        .updateTable('authorizationPermissionSets')
        .set({ grants: JSON.stringify(list), updatedAt: new Date() })
        .where('key', '=', plan.key)
        .execute();
    }
  },
});
