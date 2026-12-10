import { defineSeed } from '@nocobase/db';

/**
 * Gives the NocoEdu permission sets the trial lessons (D2-02a of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): the business resource `edu.hocThu` over `data` (the
 * table `eduHocThu`):
 *
 * - the administrator: `view`, `manage` and `ghiNhanXet` on every record;
 * - the branch manager: the same three on their own branches (`edu.myBranches`);
 * - the coach: `view` and `ghiNhanXet` on the lessons of their own classes (`edu.myClasses`).
 *
 * The accountant and the API-document set get nothing.
 *
 * Like the earlier grant seeds it adds the grant at the end of a set that exists and does not hold it yet, and assigns
 * nothing to anybody. Written out literally: a seed is loaded on its own and must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

const SETS: readonly { key: string; scope: string; actions: string[] }[] = [
  {
    key: 'edu_quan_tri',
    scope: 'allRecords',
    actions: ['view', 'manage', 'ghiNhanXet'],
  },
  {
    key: 'edu_quan_ly_co_so',
    scope: 'edu.myBranches',
    actions: ['view', 'manage', 'ghiNhanXet'],
  },
  {
    key: 'edu_hlv',
    scope: 'edu.myClasses',
    actions: ['view', 'ghiNhanXet'],
  },
];

export default defineSeed({
  name: '202612110014_edu_hoc_thu_grant',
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
            grant.resource.id === 'edu.hocThu',
        )
      )
        continue;
      list.push({
        resource: { type: 'composite', id: 'edu.hocThu' },
        actions: plan.actions.map((action) => ({
          action,
          policy: {
            type: 'composite',
            scopes: { data: plan.scope },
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
