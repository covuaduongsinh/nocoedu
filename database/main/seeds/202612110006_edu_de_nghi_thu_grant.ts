import { defineSeed } from '@nocobase/db';

/**
 * Gives the NocoEdu permission sets the demands to pay (D1-09a of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`):
 * the business resource `edu.deNghiThu` over `data` (the table `eduDeNghiThu`, scoped by the branch of the row):
 *
 * - the administrator and the accountant: `view` and `manage` on every branch;
 * - the branch manager: `view` on their own branches (`edu.myBranches`).
 *
 * The coach and the API-document set get nothing. Confirming a demand also needs the tuition rights (`edu.goiHoc`,
 * `edu.thanhToan` `manage`), which this seed does not touch.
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
  { key: 'edu_quan_tri', scope: 'allRecords', actions: ['view', 'manage'] },
  { key: 'edu_ke_toan', scope: 'allRecords', actions: ['view', 'manage'] },
  { key: 'edu_quan_ly_co_so', scope: 'edu.myBranches', actions: ['view'] },
];

export default defineSeed({
  name: '202612110006_edu_de_nghi_thu_grant',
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
            grant.resource.id === 'edu.deNghiThu',
        )
      )
        continue;
      list.push({
        resource: { type: 'composite', id: 'edu.deNghiThu' },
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
