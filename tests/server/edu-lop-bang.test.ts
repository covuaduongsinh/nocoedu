import { expect } from 'vitest';

import {
  adminSession,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

type Body = {
  data: Record<string, unknown>[];
  meta: {
    total: number;
    page: number;
    pageSize: number;
    summary?: Record<string, number>;
    nguong?: number;
    coBaoPhuHuynh?: boolean;
  };
  error?: { reason?: string };
};

const filterOf = (field: string, op: string, value: string | number) =>
  encodeURIComponent(JSON.stringify([{ field, op, value }]));

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
  prefix: string,
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, `${prefix}-a`, 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, `${prefix}-b`, 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    `${prefix}-ql`,
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  return { admin, hlvA, managerA, ids };
}

test('the class list filters, sorts and pages on the server and counts its tabs over every visible class', async ({
  testApp,
  connection,
  request,
}) => {
  const { admin, managerA, ids } = await setup(testApp, connection, 'a0-lop');
  for (const [ma, trangThai] of [
    ['L-A2', 'dang_mo'],
    ['L-A3', 'da_dong'],
  ]) {
    await (connection as any).query
      .insertInto('eduLop')
      .values({
        ma,
        ten: `Lớp Mẫu ${ma}`,
        coSoId: ids.coSoA,
        levelKey: 'ma',
        levelOrder: 2,
        trangThai,
      })
      .execute();
  }
  const read = async (query: string, session = admin) =>
    (await (await session.fetch(`/lop/bang?${query}`)).json()) as Body;

  expect((await request('/lop/bang')).status).toBe(401);

  // One row on the page, but the tab counters cover all four classes.
  const first = await read('page=1&pageSize=1&orderBy=ma%20desc');
  expect(first.data.map((row) => row.ma)).toEqual(['L-B1']);
  expect(first.meta.total).toBe(4);
  expect(first.meta.summary).toEqual({ totalAll: 4, dangMo: 3, daDong: 1 });

  const closed = await read('tab=closed');
  expect(closed.data.map((row) => row.ma)).toEqual(['L-A3']);
  expect(closed.meta.total).toBe(1);
  expect(closed.meta.summary).toEqual({ totalAll: 4, dangMo: 3, daDong: 1 });
  expect((await read('tab=active')).meta.total).toBe(3);

  expect(
    (await read(`filter=${filterOf('levelKey', 'eq', 'ma')}`)).meta.total,
  ).toBe(2);
  expect((await read('search=B1')).data.map((row) => row.ma)).toEqual(['L-B1']);

  // A branch manager gets their branch only, counters included.
  const mine = await read('', managerA.session);
  expect(mine.meta.summary).toEqual({ totalAll: 3, dangMo: 2, daDong: 1 });
  expect(mine.data.every((row) => Number(row.coSoId) === ids.coSoA)).toBe(true);

  const refused = await read(`filter=${filterOf('hlvId', 'eq', 'x')}`);
  expect(refused.error?.reason).toBe('TABLE_VIEW_FIELD_NOT_ALLOWED');
});
