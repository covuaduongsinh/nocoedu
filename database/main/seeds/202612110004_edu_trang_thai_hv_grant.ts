import { defineSeed } from '@nocobase/db';

/**
 * Gives the NocoEdu permission sets the status history of a student (D2-06 of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): the business resource `edu.trangThaiHv` over `data`
 * (the table `eduHocVienTrangThai`, scoped by the branch of the row):
 *
 * - the administrator and the accountant: `view` on every branch;
 * - the branch manager: `view` on their own branches (`edu.myBranches`).
 *
 * The coach and the API-document set get nothing: a reason such as "no progress" points at the coach. There is no page
 * of its own: the history shows in the file of a student and in the leaving reports.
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
  { key: 'edu_ke_toan', scope: 'allRecords' },
  { key: 'edu_quan_ly_co_so', scope: 'edu.myBranches' },
];

export default defineSeed({
  name: '202612110004_edu_trang_thai_hv_grant',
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
            grant.resource.id === 'edu.trangThaiHv',
        )
      )
        continue;
      list.push({
        resource: { type: 'composite', id: 'edu.trangThaiHv' },
        actions: ['view'].map((action) => ({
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
