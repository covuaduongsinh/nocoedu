import { defineSeed } from '@nocobase/db';

/**
 * Gives the NocoEdu permission sets homework by link (D3-06 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`):
 * the business resource `edu.btvn` (`view`, `manage`) over `lop` (`eduLop`) and `hocVien` (`eduHocVien`). The
 * administrator over every record, the branch manager over their branches, the coach over the classes they teach. No
 * page grant: the homework lives on the exercise library page (`edu.baiTapCo`).
 *
 * The accountant and the API-document set get nothing. Holding the grant does nothing while the feature is off
 * (`EDU_BTVN_PUBLIC_PAGE`): the routes do not exist then.
 *
 * Like the earlier grant seeds it adds the grant at the end of a set that exists and does not hold it yet, and assigns
 * nothing to anybody. Written out literally: a seed is loaded on its own and must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

const SCOPES: Readonly<Record<string, string>> = {
  edu_quan_tri: 'allRecords',
  edu_quan_ly_co_so: 'edu.myBranches',
  edu_hlv: 'edu.myClasses',
};

export default defineSeed({
  name: '202612110029_edu_btvn_grant',
  transaction: true,
  async run({ query }) {
    for (const [key, scope] of Object.entries(SCOPES)) {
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
            grant.resource.id === 'edu.btvn',
        )
      )
        continue;
      list.push({
        resource: { type: 'composite', id: 'edu.btvn' },
        actions: ['view', 'manage'].map((action) => ({
          action,
          policy: {
            type: 'composite',
            scopes: { lop: scope, hocVien: scope },
          },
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
