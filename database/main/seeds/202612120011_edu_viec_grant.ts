import { defineSeed } from '@nocobase/db';

/**
 * Gives the NocoEdu permission sets the club's to-do list (E-01 of
 * `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`): the page `edu.viec` (route `/viec`) and the business resource
 * `edu.viec` over `data` (the table `eduViec`).
 *
 * - `use` (the tasks a person made or was given): every set below; its data scope is not used to widen anything.
 * - `assign` (give a task to somebody else): the administrator and the accountant over every branch, the branch manager
 *   over their own (`edu.myBranches`). The coach only makes tasks for themself.
 * - `view` (the tasks of other people): the administrator over every task, the branch manager over the tasks of their
 *   branches.
 *
 * The API-document set gets nothing. Like the earlier grant seeds it adds the grants at the end of a set that exists and
 * does not hold them yet, and assigns nothing to anybody. Written out literally: a seed is loaded on its own and must not
 * import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

const SETS: readonly {
  key: string;
  actions: readonly { action: string; scope: string }[];
}[] = [
  {
    key: 'edu_quan_tri',
    actions: [
      { action: 'use', scope: 'allRecords' },
      { action: 'assign', scope: 'allRecords' },
      { action: 'view', scope: 'allRecords' },
    ],
  },
  {
    key: 'edu_quan_ly_co_so',
    actions: [
      { action: 'use', scope: 'allRecords' },
      { action: 'assign', scope: 'edu.myBranches' },
      { action: 'view', scope: 'edu.myBranches' },
    ],
  },
  {
    key: 'edu_hlv',
    actions: [{ action: 'use', scope: 'allRecords' }],
  },
  {
    key: 'edu_ke_toan',
    actions: [
      { action: 'use', scope: 'allRecords' },
      { action: 'assign', scope: 'allRecords' },
    ],
  },
];

export default defineSeed({
  name: '202612120011_edu_viec_grant',
  transaction: true,
  async run({ query }) {
    for (const { key, actions } of SETS) {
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
            grant.resource.id === 'edu.viec',
        )
      )
        continue;
      if (
        !list.some(
          (grant) =>
            grant.resource.type === 'page' && grant.resource.id === 'edu.viec',
        )
      ) {
        list.push({
          resource: { type: 'page', id: 'edu.viec' },
          actions: [{ action: 'access' }],
        });
      }
      list.push({
        resource: { type: 'composite', id: 'edu.viec' },
        actions: actions.map(({ action, scope }) => ({
          action,
          policy: { type: 'composite', scopes: { data: scope } },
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
