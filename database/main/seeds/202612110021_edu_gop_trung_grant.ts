import { defineSeed } from '@nocobase/db';

/**
 * Gives the administrator set the merging of duplicate parents (D2-05 of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): the page `edu.gopTrung` and the business resource
 * `edu.gopTrung` (`view`, `merge`) over `data` (the ledger `eduGopTrung`) and `parents` (`eduPhuHuynh`), on every
 * record. Merging is the administrator's alone (decision 12): the branch manager, the accountant, the coach and the
 * API-document set get nothing.
 *
 * Like the earlier grant seeds it adds the grants at the end of a set that exists and does not hold them yet, and
 * assigns nothing to anybody. Written out literally: a seed is loaded on its own and must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

const SETS: readonly { key: string; scope: string; actions: string[] }[] = [
  { key: 'edu_quan_tri', scope: 'allRecords', actions: ['view', 'merge'] },
];

export default defineSeed({
  name: '202612110021_edu_gop_trung_grant',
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
            grant.resource.id === 'edu.gopTrung',
        )
      )
        continue;
      list.push({
        resource: { type: 'page', id: 'edu.gopTrung' },
        actions: [{ action: 'access' }],
      });
      list.push({
        resource: { type: 'composite', id: 'edu.gopTrung' },
        actions: plan.actions.map((action) => ({
          action,
          policy: {
            type: 'composite',
            scopes: { data: plan.scope, parents: plan.scope },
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
