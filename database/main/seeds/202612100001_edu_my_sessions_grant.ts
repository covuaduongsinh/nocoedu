import { defineSeed } from '@nocobase/db';

/**
 * Teacher changes and the substitute coach (D3-01a of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`):
 *
 * - "Quản trị" gets `assignTeacher` and `assignTeacherMarked` of `edu.buoiHoc`, "Quản lý cơ sở" gets `assignTeacher`;
 * - the coach set reads sessions (`edu.buoiHoc` view), takes the register (`edu.diemDanh` view and record) and lists the
 *   students (`edu.hocVien` view) through `edu.mySessions` instead of `edu.myClasses`: the same classes, plus the
 *   sessions given to the coach from yesterday to tomorrow. Every other coach grant keeps `edu.myClasses`.
 *
 * Like the earlier grant seeds it changes only a set that exists, does it once, and assigns nothing to anybody. Written
 * out literally: a seed is loaded on its own and must not import application code.
 */
interface Grant {
  resource: { type: string; id: string };
  actions: {
    action: string;
    policy?: { type?: string; scopes?: Record<string, string> };
  }[];
}

const ADD: readonly {
  key: string;
  scope: string;
  actions: readonly string[];
}[] = [
  {
    key: 'edu_quan_tri',
    scope: 'allRecords',
    actions: ['assignTeacher', 'assignTeacherMarked'],
  },
  {
    key: 'edu_quan_ly_co_so',
    scope: 'edu.myBranches',
    actions: ['assignTeacher'],
  },
];

/** The coach grants that move from `edu.myClasses` to `edu.mySessions`: composite id, action. */
const SWITCH: readonly (readonly [string, string])[] = [
  ['edu.buoiHoc', 'view'],
  ['edu.diemDanh', 'view'],
  ['edu.diemDanh', 'record'],
  ['edu.hocVien', 'view'],
];

export default defineSeed({
  name: '202612100001_edu_my_sessions_grant',
  transaction: true,
  async run({ query }) {
    const load = async (key: string): Promise<Grant[] | undefined> => {
      const row = await query
        .selectFrom('authorizationPermissionSets')
        .select('grants')
        .where('key', '=', key)
        .executeTakeFirst();
      if (!row) return undefined;
      let grants: unknown = row.grants;
      while (typeof grants === 'string') grants = JSON.parse(grants) as unknown;
      return Array.isArray(grants) ? (grants as Grant[]) : undefined;
    };
    const save = (key: string, list: Grant[]) =>
      query
        .updateTable('authorizationPermissionSets')
        .set({ grants: JSON.stringify(list), updatedAt: new Date() })
        .where('key', '=', key)
        .execute();

    for (const { key, scope, actions } of ADD) {
      const list = await load(key);
      const session = list?.find(
        (grant) =>
          grant.resource.type === 'composite' &&
          grant.resource.id === 'edu.buoiHoc',
      );
      if (!list || !session) continue;
      let changed = false;
      for (const action of actions) {
        if (session.actions.some((held) => held.action === action)) continue;
        session.actions.push({
          action,
          policy: { type: 'composite', scopes: { data: scope } },
        });
        changed = true;
      }
      if (changed) await save(key, list);
    }

    const coach = await load('edu_hlv');
    if (coach) {
      let changed = false;
      for (const [id, action] of SWITCH) {
        const grant = coach.find(
          (item) =>
            item.resource.type === 'composite' && item.resource.id === id,
        );
        const scopes = grant?.actions.find((item) => item.action === action)
          ?.policy?.scopes;
        if (scopes && scopes.data === 'edu.myClasses') {
          scopes.data = 'edu.mySessions';
          changed = true;
        }
      }
      if (changed) await save('edu_hlv', coach);
    }
  },
});
