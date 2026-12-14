import { defineSeed } from '@nocobase/db';

/**
 * Gives the right to correct the day money was received (`POST /thanhToan/doiNgay`): the business resource
 * `edu.thanhToanSuaNgay`, action `editDate`, over the payments (`data`). The administrator and the accountant hold it over
 * all records; a branch manager and a coach do not. Like the earlier grant seeds it adds the grant at the end of a set that
 * exists and does not hold it yet, and assigns nothing to anybody. Written out literally: a seed is loaded on its own and
 * must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

const SETS: readonly string[] = ['edu_quan_tri', 'edu_ke_toan'];

export default defineSeed({
  name: '202612140002_edu_thanh_toan_sua_ngay_grant',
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
            grant.resource.id === 'edu.thanhToanSuaNgay',
        )
      )
        continue;
      list.push({
        resource: { type: 'composite', id: 'edu.thanhToanSuaNgay' },
        actions: [
          {
            action: 'editDate',
            policy: {
              type: 'composite',
              scopes: { data: 'allRecords' },
            },
          },
        ],
      });
      await query
        .updateTable('authorizationPermissionSets')
        .set({ grants: JSON.stringify(list), updatedAt: new Date() })
        .where('key', '=', key)
        .execute();
    }
  },
});
