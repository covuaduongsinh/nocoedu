import { defineSeed } from '@nocobase/db';

/**
 * Gives the right to void a package sold by mistake (D1-06a of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): the business resource `edu.goiHocHuy`, action `void`,
 * over `data` (the packages). The administrator alone holds it, over all records; the accountant, the branch manager and
 * the coach do not. Like the earlier grant seeds it adds the grant at the end of a set that exists and does not hold it
 * yet, and assigns nothing to anybody. Written out literally: a seed is loaded on its own and must not import
 * application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

export default defineSeed({
  name: '202612110003_edu_goi_hoc_huy_grant',
  transaction: true,
  async run({ query }) {
    const row = await query
      .selectFrom('authorizationPermissionSets')
      .select('grants')
      .where('key', '=', 'edu_quan_tri')
      .executeTakeFirst();
    if (!row) return;
    let grants: unknown = row.grants;
    while (typeof grants === 'string') grants = JSON.parse(grants) as unknown;
    if (!Array.isArray(grants)) return;
    const list = grants as Grant[];
    if (
      list.some(
        (grant) =>
          grant.resource.type === 'composite' &&
          grant.resource.id === 'edu.goiHocHuy',
      )
    )
      return;
    list.push({
      resource: { type: 'composite', id: 'edu.goiHocHuy' },
      actions: [
        {
          action: 'void',
          policy: { type: 'composite', scopes: { data: 'allRecords' } },
        },
      ],
    });
    await query
      .updateTable('authorizationPermissionSets')
      .set({ grants: JSON.stringify(list), updatedAt: new Date() })
      .where('key', '=', 'edu_quan_tri')
      .execute();
  },
});
