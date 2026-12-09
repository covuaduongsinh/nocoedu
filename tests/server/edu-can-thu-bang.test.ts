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

test('the "need to pay" table keeps the students of /soDu/canhBao and adds server filter, sort and paging', async ({
  testApp,
  connection,
  request,
}) => {
  const { admin, hlvA, ids } = await setup(testApp, connection, 'a0-thu');
  const q = (connection as any).query;
  const balance = (id: number, soBuoiConLai: number) =>
    q
      .updateTable('eduHocVien')
      .set({ soBuoiConLai, trangThai: 'dang_hoc' })
      .where('id', '=', id)
      .execute();
  await balance(ids.hocVienA, 2);
  await balance(ids.hocVienB, -1);
  const read = async (query: string, session = admin) =>
    (await (await session.fetch(`/soDu/canThu/bang?${query}`)).json()) as Body;

  expect((await request('/soDu/canThu/bang')).status).toBe(401);

  // Worst balance first by default; only the fields the screen shows leave the server.
  const all = await read('');
  expect(all.data.map((row) => row.id)).toEqual([ids.hocVienB, ids.hocVienA]);
  expect(Object.keys(all.data[0]!).sort()).toEqual(
    [
      'daBao',
      'hoTen',
      'id',
      'lopId',
      'ma',
      'ngayHetBuoi',
      'soBuoiConLai',
      'trangThaiDuBao',
    ].sort(),
  );
  expect(all.meta.summary).toEqual({
    nguong: expect.any(Number),
    coBaoPhuHuynh: 1,
    coLichNghi: 0,
  });

  const paged = await read('page=2&pageSize=1&orderBy=ma');
  expect(paged.data.map((row) => row.ma)).toEqual(['HS-B']);
  expect(paged.meta.total).toBe(2);
  expect((await read('search=HS-A')).data.map((row) => row.ma)).toEqual([
    'HS-A',
  ]);
  expect(
    (await read(`filter=${filterOf('soBuoiConLai', 'lte', 0)}`)).meta.total,
  ).toBe(1);

  // A view filter can only narrow the list: a student with plenty of sessions never appears.
  await balance(ids.hocVienA, 20);
  expect(
    (await read(`filter=${filterOf('soBuoiConLai', 'gte', 10)}`)).meta.total,
  ).toBe(0);
  await balance(ids.hocVienA, 2);

  // Nobody was told yet.
  expect((await read('bao=chua_bao')).meta.total).toBe(2);
  expect((await read('bao=da_bao')).meta.total).toBe(0);

  // A coach sees their own students, without the marks, and the "told" filter does nothing.
  const coach = await read('bao=da_bao', hlvA.session);
  expect(coach.data.map((row) => row.id)).toEqual([ids.hocVienA]);
  expect(coach.data[0]).not.toHaveProperty('daBao');
  expect(coach.meta.summary?.coBaoPhuHuynh).toBe(0);

  const refused = await read(`filter=${filterOf('namSinh', 'eq', 2016)}`);
  expect(refused.error?.reason).toBe('TABLE_VIEW_FIELD_NOT_ALLOWED');
});
