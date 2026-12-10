import { defineSeed } from '@nocobase/db';

/**
 * Gives the NocoEdu permission sets the parent portal (D4-01a of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): the business resource `edu.congPhuHuynh`.
 * `view` reads whether a parent has a link (`data` = `eduLinkPhuHuynh`, `parents` = `eduPhuHuynh`); `manage` makes and
 * revokes it (also `students` = `eduHocVien`: a link is made only by somebody who sees every child of the parent). The
 * administrator over every record, the branch manager over their branches, the accountant reads only. The coach and the
 * API-document set get nothing. No page grant.
 *
 * Holding the grant does nothing while the portal is off (`EDU_PARENT_PORTAL`): the routes do not exist then.
 *
 * Like the earlier grant seeds it adds the grant at the end of a set that exists and does not hold it yet, and assigns
 * nothing to anybody. Written out literally: a seed is loaded on its own and must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

const SETS: readonly { key: string; scope: string; manage: boolean }[] = [
  { key: 'edu_quan_tri', scope: 'allRecords', manage: true },
  { key: 'edu_quan_ly_co_so', scope: 'edu.myBranches', manage: true },
  { key: 'edu_ke_toan', scope: 'allRecords', manage: false },
];

export default defineSeed({
  name: '202612110051_edu_cong_phu_huynh_grant',
  transaction: true,
  async run({ query }) {
    for (const { key, scope, manage } of SETS) {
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
            grant.resource.id === 'edu.congPhuHuynh',
        )
      )
        continue;
      const actions: Grant['actions'] = [
        {
          action: 'view',
          policy: {
            type: 'composite',
            scopes: { data: scope, parents: scope },
          },
        },
      ];
      if (manage)
        actions.push({
          action: 'manage',
          policy: {
            type: 'composite',
            scopes: { data: scope, parents: scope, students: scope },
          },
        });
      list.push({
        resource: { type: 'composite', id: 'edu.congPhuHuynh' },
        actions,
      });
      await query
        .updateTable('authorizationPermissionSets')
        .set({ grants: JSON.stringify(list), updatedAt: new Date() })
        .where('key', '=', key)
        .execute();
    }
  },
});
