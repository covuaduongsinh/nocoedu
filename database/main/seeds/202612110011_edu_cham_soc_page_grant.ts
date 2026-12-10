import { defineSeed } from '@nocobase/db';

/**
 * Gives the administrator, the branch manager and the accountant the page of the care queue (D2-04b of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): the page `edu.chamSoc`, route `/cham-soc`.
 *
 * The business right `edu.chamSoc` `view` was granted by `202612110002_edu_cham_soc_grant` and decides what each of them
 * sees: the server reads every source through the caller's own policy, so the accountant sees the items of the sources
 * they may read. The page grant only opens the page. The coach and the API-document set get nothing.
 *
 * Like the earlier grant seeds it adds the grant at the end of a set that exists and does not hold it yet, and assigns
 * nothing to anybody. Written out literally: a seed is loaded on its own and must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

const SETS = ['edu_quan_tri', 'edu_quan_ly_co_so', 'edu_ke_toan'] as const;

export default defineSeed({
  name: '202612110011_edu_cham_soc_page_grant',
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
            grant.resource.id === 'edu.chamSoc',
        )
      )
        continue;
      list.push({
        resource: { type: 'page', id: 'edu.chamSoc' },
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
