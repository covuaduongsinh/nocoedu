import { defineSeed } from '@nocobase/db';

/**
 * Gives the administrator, the branch manager and the coach the page of the trial lessons (D2-02b of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): the page `edu.hocThu`, route `/hoc-thu`.
 *
 * What each of them sees is decided by the business right `edu.hocThu` of `202612110014_edu_hoc_thu_grant`: the coach
 * only the lessons of their classes. The accountant and the API-document set get nothing.
 *
 * Like the earlier grant seeds it adds the grant at the end of a set that exists and does not hold it yet, and assigns
 * nothing to anybody. Written out literally: a seed is loaded on its own and must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

const SETS = ['edu_quan_tri', 'edu_quan_ly_co_so', 'edu_hlv'] as const;

export default defineSeed({
  name: '202612110017_edu_hoc_thu_page_grant',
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
      if (
        list.some(
          (grant) =>
            grant.resource.type === 'page' &&
            grant.resource.id === 'edu.hocThu',
        )
      )
        continue;
      list.push({
        resource: { type: 'page', id: 'edu.hocThu' },
        actions: [{ action: 'access' }],
      });
      await query
        .updateTable('authorizationPermissionSets')
        .set({ grants: JSON.stringify(list), updatedAt: new Date() })
        .where('key', '=', key)
        .execute();
    }
  },
});
