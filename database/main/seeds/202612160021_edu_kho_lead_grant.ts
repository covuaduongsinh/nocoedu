import { defineSeed } from '@nocobase/db';

/**
 * Gives the lead pool of a branch (G5 of `docs/plans/2026-12-16-ke-hoach-dua-nococrm-b2c-vao-nocoedu.md`): the business
 * resource `edu.khoLead` over the contacts (`data`).
 *
 * - `nhan` (take a lead for oneself, put one's own back): the administrator over every branch, a branch manager over their
 *   own (`edu.myBranches`).
 * - `giao` (give a lead to another person in charge, put anybody's back): the same two.
 *
 * A coach and an accountant hold nothing: they do not work the admissions. The API-document set gets nothing. Like the
 * earlier grant seeds it adds the grant at the end of a set that exists and does not hold it yet, and assigns nothing to
 * anybody. Written out literally: a seed is loaded on its own and must not import application code.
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
  name: '202612160021_edu_kho_lead_grant',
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
            grant.resource.id === 'edu.khoLead',
        )
      )
        continue;
      list.push({
        resource: { type: 'composite', id: 'edu.khoLead' },
        actions: ['nhan', 'giao'].map((action) => ({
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
