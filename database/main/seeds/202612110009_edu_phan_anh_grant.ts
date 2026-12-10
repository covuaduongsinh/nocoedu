import { defineSeed } from '@nocobase/db';

/**
 * Gives the NocoEdu permission sets complaints (D2-07 of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): the business resource `edu.phanAnh` over `data` (the
 * table `eduPhanAnh`, scoped by the branch of the row):
 *
 * - the administrator: `view`, `record` and `downgrade` on every branch;
 * - the branch manager: the same three on their own branches (`edu.myBranches`);
 * - the accountant: `view` only, on every branch.
 *
 * Each of them also gets the page `edu.phanAnh` (just before the business grant).
 *
 * The coach and the API-document set get nothing: a complaint may be about the coach.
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
    actions: ['view', 'record', 'downgrade'],
  },
  { key: 'edu_ke_toan', scope: 'allRecords', actions: ['view'] },
  {
    key: 'edu_quan_ly_co_so',
    scope: 'edu.myBranches',
    actions: ['view', 'record', 'downgrade'],
  },
];

export default defineSeed({
  name: '202612110009_edu_phan_anh_grant',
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
            grant.resource.id === 'edu.phanAnh',
        )
      )
        continue;
      list.push({
        resource: { type: 'page', id: 'edu.phanAnh' },
        actions: [{ action: 'access' }],
      });
      list.push({
        resource: { type: 'composite', id: 'edu.phanAnh' },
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
