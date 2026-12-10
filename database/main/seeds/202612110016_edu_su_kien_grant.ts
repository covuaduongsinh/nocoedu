import { defineSeed } from '@nocobase/db';

/**
 * Gives the NocoEdu permission sets the events (D2-10a of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): the page `edu.suKien` and the business resource
 * `edu.suKien` over `data` (the table `eduSuKien`) and `dangKy` (the table `eduSuKienDangKy`):
 *
 * - the administrator: `view`, `manage` and `checkIn` on every record;
 * - the branch manager: the same three on their own branches (`edu.myBranches`);
 * - the coach: `view` and `checkIn` on the events of the branches of their classes (`edu.myClasses`).
 *
 * The accountant and the API-document set get nothing.
 *
 * Like the earlier grant seeds it adds the grants at the end of a set that exists and does not hold them yet, and
 * assigns nothing to anybody. Written out literally: a seed is loaded on its own and must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

const SETS: readonly { key: string; scope: string; actions: string[] }[] = [
  {
    key: 'edu_quan_tri',
    scope: 'allRecords',
    actions: ['view', 'manage', 'checkIn'],
  },
  {
    key: 'edu_quan_ly_co_so',
    scope: 'edu.myBranches',
    actions: ['view', 'manage', 'checkIn'],
  },
  { key: 'edu_hlv', scope: 'edu.myClasses', actions: ['view', 'checkIn'] },
];

export default defineSeed({
  name: '202612110016_edu_su_kien_grant',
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
            grant.resource.id === 'edu.suKien',
        )
      )
        continue;
      list.push({
        resource: { type: 'page', id: 'edu.suKien' },
        actions: [{ action: 'access' }],
      });
      list.push({
        resource: { type: 'composite', id: 'edu.suKien' },
        actions: plan.actions.map((action) => ({
          action,
          policy: {
            type: 'composite',
            scopes: { data: plan.scope, dangKy: plan.scope },
          },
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
