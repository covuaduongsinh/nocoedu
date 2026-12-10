import { defineSeed } from '@nocobase/db';

/**
 * Gives the NocoEdu permission sets the chess exercise library (D3-05a of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): the page `edu.baiTapCo` and the business resource
 * `edu.baiTapCo` (`view`, `manage`) over `bai` (`eduBaiTapCo`), `bo` (`eduBoBaiTap`) and `muc` (`eduBoBaiTapMuc`), every
 * record, to the administrator, the branch manager and the coach. The routes add the author rule: what a person writes
 * is private until they share it, and only its author edits it.
 *
 * The accountant and the API-document set get nothing.
 *
 * Like the earlier grant seeds it adds the grants at the end of a set that exists and does not hold them yet, and
 * assigns nothing to anybody. Written out literally: a seed is loaded on its own and must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

const SETS: readonly string[] = ['edu_quan_tri', 'edu_quan_ly_co_so', 'edu_hlv'];

const SCOPES = { bai: 'allRecords', bo: 'allRecords', muc: 'allRecords' };

export default defineSeed({
  name: '202612110024_edu_bai_tap_co_grant',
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
            grant.resource.type === 'composite' &&
            grant.resource.id === 'edu.baiTapCo',
        )
      )
        continue;
      list.push({
        resource: { type: 'page', id: 'edu.baiTapCo' },
        actions: [{ action: 'access' }],
      });
      list.push({
        resource: { type: 'composite', id: 'edu.baiTapCo' },
        actions: ['view', 'manage'].map((action) => ({
          action,
          policy: { type: 'composite', scopes: { ...SCOPES } },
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
