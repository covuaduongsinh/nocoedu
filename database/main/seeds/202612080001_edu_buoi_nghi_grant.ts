import { defineSeed } from '@nocobase/db';

/**
 * Gives "Quản trị" and "Quản lý cơ sở" the `nghi` action of `edu.buoiHoc` (postpone or cancel a session,
 * PLAN-DSC-EDU-LOPONE-12). A coach does not get it. Like the earlier grant seeds it adds the action only to a set that
 * exists, holds the session grant and does not hold the action yet, and assigns nothing to anybody. Written out
 * literally: a seed is loaded on its own and must not import application code.
 */
const GRANTS: readonly { key: string; scope: string }[] = [
  { key: 'edu_quan_tri', scope: 'allRecords' },
  { key: 'edu_quan_ly_co_so', scope: 'edu.myBranches' },
];

interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

export default defineSeed({
  name: '202612080001_edu_buoi_nghi_grant',
  transaction: true,
  async run({ query }) {
    for (const { key, scope } of GRANTS) {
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
      const session = list.find(
        (grant) =>
          grant.resource.type === 'composite' &&
          grant.resource.id === 'edu.buoiHoc',
      );
      if (!session) continue;
      if (session.actions.some((action) => action.action === 'nghi')) continue;
      session.actions.push({
        action: 'nghi',
        policy: { type: 'composite', scopes: { data: scope } },
      });
      await query
        .updateTable('authorizationPermissionSets')
        .set({ grants: JSON.stringify(list), updatedAt: new Date() })
        .where('key', '=', key)
        .execute();
    }
  },
});
