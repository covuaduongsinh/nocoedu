import { defineSeed } from '@nocobase/db';

/**
 * Gives the right over the pay of the coaches (L5-1 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`):
 * the business resource `edu.luong` over the work records (`data`). The administrator holds `view`, `manage` and
 * `finalize`; the accountant holds `view` only; a branch manager and a coach hold nothing (a coach reads their own work
 * through a route that needs no right). Like the earlier grant seeds it adds the grant at the end of a set that exists
 * and does not hold it yet, and assigns nothing to anybody. Written out literally: a seed is loaded on its own and must
 * not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

const SETS: readonly { key: string; actions: readonly string[] }[] = [
  { key: 'edu_quan_tri', actions: ['view', 'manage', 'finalize'] },
  { key: 'edu_ke_toan', actions: ['view'] },
];

export default defineSeed({
  name: '202612110005_edu_luong_grant',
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
            grant.resource.id === 'edu.luong',
        )
      )
        continue;
      list.push({
        resource: { type: 'composite', id: 'edu.luong' },
        actions: actions.map((action) => ({
          action,
          policy: { type: 'composite', scopes: { data: 'allRecords' } },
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
