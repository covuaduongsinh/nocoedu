import { defineSeed } from '@nocobase/db';

/**
 * Gives the NocoEdu permission sets the price list (L3-1 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`):
 *
 * - the page `edu.bangGia`;
 * - the business resource `edu.bangGia` over `bangGia`: the administrator `view` and `manage`, the accountant and the
 *   branch manager `view` only (they need the prices to sell a package; changing a price is the administrator's). The
 *   coach gets nothing.
 *
 * Like the earlier grant seeds it adds each grant at the end of a set that exists and does not hold it yet, and assigns
 * nothing to anybody. Written out literally: a seed is loaded on its own and must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

const SETS: readonly { key: string; actions: readonly string[] }[] = [
  { key: 'edu_quan_tri', actions: ['view', 'manage'] },
  { key: 'edu_ke_toan', actions: ['view'] },
  { key: 'edu_quan_ly_co_so', actions: ['view'] },
];

export default defineSeed({
  name: '202612090004_edu_bang_gia_grant',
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
      const holds = (type: string, id: string) =>
        list.some(
          (grant) => grant.resource.type === type && grant.resource.id === id,
        );
      let changed = false;
      if (!holds('page', 'edu.bangGia')) {
        list.push({
          resource: { type: 'page', id: 'edu.bangGia' },
          actions: [{ action: 'access' }],
        });
        changed = true;
      }
      if (!holds('composite', 'edu.bangGia')) {
        list.push({
          resource: { type: 'composite', id: 'edu.bangGia' },
          actions: plan.actions.map((action) => ({
            action,
            policy: {
              type: 'composite',
              scopes: { bangGia: 'allRecords' },
            },
          })),
        });
        changed = true;
      }
      if (!changed) continue;
      await query
        .updateTable('authorizationPermissionSets')
        .set({ grants: JSON.stringify(list), updatedAt: new Date() })
        .where('key', '=', plan.key)
        .execute();
    }
  },
});
