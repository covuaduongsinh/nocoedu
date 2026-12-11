import { defineSeed } from '@nocobase/db';

/**
 * Gives the NocoEdu permission sets the renewal requests of parents (D4-05 of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): the business resource `edu.giaHan` over `data`
 * (the table `eduYeuCauGiaHan`, scoped by the current branch of the student). `view` reads the queue, `process` answers a request.
 * The administrator and the accountant over every branch, the branch manager over their own (`edu.myBranches`). The
 * coach and the API-document set get nothing. No page grant: the queue is a tab of the tuition page.
 *
 * Holding the grant does nothing while the portal is off (`EDU_PARENT_PORTAL`): the routes do not exist then.
 *
 * Like the earlier grant seeds it adds the grant at the end of a set that exists and does not hold it yet, and assigns
 * nothing to anybody. Written out literally: a seed is loaded on its own and must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

const SETS: readonly { key: string; scope: string }[] = [
  { key: 'edu_quan_tri', scope: 'allRecords' },
  { key: 'edu_quan_ly_co_so', scope: 'edu.myBranches' },
  { key: 'edu_ke_toan', scope: 'allRecords' },
];

export default defineSeed({
  name: '202612110071_edu_gia_han_grant',
  transaction: true,
  async run({ query }) {
    for (const { key, scope } of SETS) {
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
            grant.resource.id === 'edu.giaHan',
        )
      )
        continue;
      list.push({
        resource: { type: 'composite', id: 'edu.giaHan' },
        actions: ['view', 'process'].map((action) => ({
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
