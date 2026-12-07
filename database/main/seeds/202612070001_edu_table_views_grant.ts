import { defineSeed } from '@nocobase/db';

/**
 * Lets the administrator, branch manager and accountant sets save their own table settings (columns, filters, density).
 * The coach set does not get it, and nobody gets "set everyone's default". Like the earlier grant seeds it appends the
 * grant to a set that exists and does not hold it yet, and assigns nothing to anybody. Written out literally: a seed
 * is loaded on its own and must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

const SETS = ['edu_quan_tri', 'edu_quan_ly_co_so', 'edu_ke_toan'];

export default defineSeed({
  name: '202612070001_edu_table_views_grant',
  transaction: true,
  async run({ query }) {
    for (const key of SETS) {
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
      if (list.some((grant) => grant.resource.type === 'tableViews')) continue;
      list.push({
        resource: { type: 'tableViews', id: 'tableViews' },
        actions: [{ action: 'customize' }],
      });
      await query
        .updateTable('authorizationPermissionSets')
        .set({ grants: JSON.stringify(list), updatedAt: new Date() })
        .where('key', '=', key)
        .execute();
    }
  },
});
