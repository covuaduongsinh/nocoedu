import { defineSeed } from '@nocobase/db';

/**
 * Gives the administrator the reminder rules (D2-08 of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): the page `edu.luatNhac` and the business resource
 * `edu.luatNhac` (`view` and `manage`) over the whole table `eduLuatNhac`.
 *
 * Nobody else gets either: the rules decide who is told what, so they are the administrator's.
 *
 * Like the earlier grant seeds it adds the grants at the end of a set that exists and does not hold them yet, and assigns
 * nothing to anybody. Written out literally: a seed is loaded on its own and must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: { action: string; policy?: unknown }[];
}

export default defineSeed({
  name: '202612110012_edu_luat_nhac_grant',
  transaction: true,
  async run({ query }) {
    const row = await query
      .selectFrom('authorizationPermissionSets')
      .select('grants')
      .where('key', '=', 'edu_quan_tri')
      .executeTakeFirst();
    if (!row) return;
    let grants: unknown = row.grants;
    while (typeof grants === 'string') grants = JSON.parse(grants) as unknown;
    if (!Array.isArray(grants)) return;
    const list = grants as Grant[];
    const holds = (type: string) =>
      list.some(
        (grant) =>
          grant.resource.type === type && grant.resource.id === 'edu.luatNhac',
      );
    let changed = false;
    if (!holds('page')) {
      list.push({
        resource: { type: 'page', id: 'edu.luatNhac' },
        actions: [{ action: 'access' }],
      });
      changed = true;
    }
    if (!holds('composite')) {
      list.push({
        resource: { type: 'composite', id: 'edu.luatNhac' },
        actions: ['view', 'manage'].map((action) => ({
          action,
          policy: {
            type: 'composite',
            scopes: { luatNhac: 'allRecords' },
          },
        })),
      });
      changed = true;
    }
    if (!changed) return;
    await query
      .updateTable('authorizationPermissionSets')
      .set({ grants: JSON.stringify(list), updatedAt: new Date() })
      .where('key', '=', 'edu_quan_tri')
      .execute();
  },
});
