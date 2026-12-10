import { defineSeed } from '@nocobase/db';

/**
 * Gives the NocoEdu permission sets the marketing campaigns (D2-09 of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): the page `edu.marketing` and the business resource
 * `edu.marketing` over `data` (the table `eduChienDich`):
 *
 * - the administrator: `view` and `manage` on every record;
 * - the branch manager: `view` on the campaigns of their branches and of the whole club (`edu.myBranches`);
 * - the accountant: `view` on every record.
 *
 * The coach and the API-document set get nothing.
 *
 * Like the earlier grant seeds it adds the grants at the end of a set that exists and does not hold them yet, and
 * assigns nothing to anybody. Written out literally: a seed is loaded on its own and must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

const SETS: readonly { key: string; scope: string; actions: string[] }[] = [
  { key: 'edu_quan_tri', scope: 'allRecords', actions: ['view', 'manage'] },
  { key: 'edu_quan_ly_co_so', scope: 'edu.myBranches', actions: ['view'] },
  { key: 'edu_ke_toan', scope: 'allRecords', actions: ['view'] },
];

export default defineSeed({
  name: '202612110019_edu_marketing_grant',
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
      if (
        list.some(
          (grant) =>
            grant.resource.type === 'composite' &&
            grant.resource.id === 'edu.marketing',
        )
      )
        continue;
      list.push({
        resource: { type: 'page', id: 'edu.marketing' },
        actions: [{ action: 'access' }],
      });
      list.push({
        resource: { type: 'composite', id: 'edu.marketing' },
        actions: plan.actions.map((action) => ({
          action,
          policy: { type: 'composite', scopes: { data: plan.scope } },
        })),
      });
      await query
        .updateTable('authorizationPermissionSets')
        .set({ grants: JSON.stringify(list), updatedAt: new Date() })
        .where('key', '=', plan.key)
        .execute();
    }
  },
});
