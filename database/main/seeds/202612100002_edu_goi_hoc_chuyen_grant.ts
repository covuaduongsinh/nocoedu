import { defineSeed } from '@nocobase/db';

/**
 * Gives the right to turn an overdue 40-session package into a 20 (L3-4 of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): the business resource `edu.goiHocChuyen`, action
 * `convert`, over `data` (the packages). The administrator holds it over all records, the branch manager over the
 * records of their branches; the accountant and the coach do not hold it. Like the earlier grant seeds it adds the grant
 * at the end of a set that exists and does not hold it yet, and assigns nothing to anybody. Written out literally: a seed
 * is loaded on its own and must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

const SETS: readonly { key: string; scope: string }[] = [
  { key: 'edu_quan_tri', scope: 'allRecords' },
  { key: 'edu_quan_ly_co_so', scope: 'edu.myBranches' },
];

export default defineSeed({
  name: '202612100002_edu_goi_hoc_chuyen_grant',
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
            grant.resource.id === 'edu.goiHocChuyen',
        )
      )
        continue;
      list.push({
        resource: { type: 'composite', id: 'edu.goiHocChuyen' },
        actions: [
          {
            action: 'convert',
            policy: { type: 'composite', scopes: { data: plan.scope } },
          },
        ],
      });
      await query
        .updateTable('authorizationPermissionSets')
        .set({ grants: JSON.stringify(list), updatedAt: new Date() })
        .where('key', '=', plan.key)
        .execute();
    }
  },
});
