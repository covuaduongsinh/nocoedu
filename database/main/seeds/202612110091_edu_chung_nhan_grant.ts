import { defineSeed } from '@nocobase/db';

/**
 * Gives the NocoEdu permission sets the level-up certificates (D4-06 of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): the business resource `edu.chungNhan` over `data`
 * (the table `eduChungNhan`), `levelUps` (the level-ups) and `students`.
 *
 * - `view` (see the certificates and what waits for one, print): the administrator over every branch, the branch
 *   manager over their own (`edu.myBranches`), the coach over their classes (`edu.myClasses`).
 * - `manage` (issue): the administrator and the branch manager.
 * - `revoke`: the administrator only.
 *
 * The accountant and the API-document set get nothing. No page grant: the page opens with the grant of the tests page.
 *
 * Like the earlier grant seeds it adds the grant at the end of a set that exists and does not hold it yet, and assigns
 * nothing to anybody. Written out literally: a seed is loaded on its own and must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

const SETS: readonly {
  key: string;
  scope: string;
  actions: readonly string[];
}[] = [
  {
    key: 'edu_quan_tri',
    scope: 'allRecords',
    actions: ['view', 'manage', 'revoke'],
  },
  {
    key: 'edu_quan_ly_co_so',
    scope: 'edu.myBranches',
    actions: ['view', 'manage'],
  },
  { key: 'edu_hlv', scope: 'edu.myClasses', actions: ['view'] },
];

export default defineSeed({
  name: '202612110091_edu_chung_nhan_grant',
  transaction: true,
  async run({ query }) {
    for (const { key, scope, actions } of SETS) {
      const row = await query
        .selectFrom('authorizationPermissionSets')
        .select('grants')
        .where('key', '=', key)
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
            grant.resource.id === 'edu.chungNhan',
        )
      )
        continue;
      list.push({
        resource: { type: 'composite', id: 'edu.chungNhan' },
        actions: actions.map((action) => ({
          action,
          policy: {
            type: 'composite',
            scopes:
              action === 'revoke'
                ? { data: scope }
                : { data: scope, levelUps: scope, students: scope },
          },
        })),
      });
      await query
        .updateTable('authorizationPermissionSets')
        .set({ grants: JSON.stringify(list), updatedAt: new Date() })
        .where('key', '=', key)
        .execute();
    }
  },
});
