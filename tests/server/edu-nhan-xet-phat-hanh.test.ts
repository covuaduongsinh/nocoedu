import { expect } from 'vitest';

import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const json = async (response: Response) => (await response.json()) as any;
const MONTH = '2026-10';

async function setup(testApp: any, connection: any) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'ph-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'ph-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'ph-ql',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'ph-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const write = async (
    session: typeof admin,
    hocVienId: number,
    noiDung: string,
  ) => {
    const response = await post(session, '/nhanXet/luu', {
      hocVienId,
      thang: MONTH,
      noiDung,
    });
    expect(response.status).toBe(201);
    return Number((await json(response)).data.id);
  };
  // One draft in each branch.
  const a = await write(hlvA.session, ids.hocVienA, 'Nhận xét mẫu A');
  const b = await write(hlvB.session, ids.hocVienB, 'Nhận xét mẫu B');
  const row = (id: number) =>
    connection.query
      .selectFrom('eduNhanXetThang')
      .select(['noiDung', 'trangThai', 'phatHanhLuc', 'nguoiPhatHanhId'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
  return { admin, hlvA, hlvB, managerA, keToan, ids, a, b, row, write };
}

test('a coach and an accountant may not publish, not even through the record API', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, keToan, a, row } = await setup(testApp, connection);
  for (const session of [hlvA.session, keToan.session]) {
    for (const [path, body] of [
      ['/nhanXet/choPhatHanh', {}],
      ['/nhanXet/phatHanh', { ids: [a], xacNhan: true }],
      ['/nhanXet/thuHoiPhatHanh', { ids: [a], xacNhan: true }],
    ] as const) {
      expect((await post(session, path, body)).status).toBe(403);
    }
  }
  // The generic writes are closed to everybody, the administrator included: `/nhanXet/luu` writes the text and only
  // the publish routes change the status.
  for (const session of [hlvA.session, admin]) {
    for (const method of ['updateOne', 'createOne', 'deleteOne']) {
      expect(
        (
          await post(session, `/nhanXetThang/${method}`, {
            filter: { id: a },
            values: { trangThai: 'da_phat_hanh' },
          })
        ).status,
      ).toBe(403);
    }
  }
  // A status sent along with the text is not taken.
  expect(
    (
      await post(hlvA.session, '/nhanXet/luu', {
        hocVienId: (
          await connection.query
            .selectFrom('eduNhanXetThang')
            .select('hocVienId')
            .where('id', '=', a)
            .executeTakeFirstOrThrow()
        ).hocVienId,
        thang: MONTH,
        noiDung: 'Nhận xét mẫu A',
        trangThai: 'da_phat_hanh',
      })
    ).status,
  ).toBe(201);
  expect(await row(a)).toMatchObject({
    trangThai: 'nhap',
    phatHanhLuc: null,
    nguoiPhatHanhId: null,
  });
  for (const path of [
    '/nhanXet/choPhatHanh',
    '/nhanXet/phatHanh',
    '/nhanXet/thuHoiPhatHanh',
    '/nhanXetThang/updateOne',
  ]) {
    const anonymous = await testApp.request(path, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ ids: [a], xacNhan: true }),
    });
    expect(anonymous.status).toBe(401);
  }
});

test('publishing needs a confirmation and at most 200 ids', async ({
  testApp,
  connection,
}) => {
  const { managerA, a, row } = await setup(testApp, connection);
  for (const body of [
    { ids: [a] },
    { ids: [a], xacNhan: false },
    { ids: [], xacNhan: true },
    { ids: Array.from({ length: 201 }, (_, i) => i + 1), xacNhan: true },
  ]) {
    for (const path of ['/nhanXet/phatHanh', '/nhanXet/thuHoiPhatHanh']) {
      expect((await post(managerA.session, path, body)).status).toBe(400);
    }
  }
  expect((await row(a)).trangThai).toBe('nhap');
});

test('a branch manager publishes their own branch only, and a repeat changes nothing', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, ids, a, b, row } = await setup(testApp, connection);
  const pending = async (session: typeof admin) =>
    (await json(await post(session, '/nhanXet/choPhatHanh', { thang: MONTH })))
      .data;

  const mine = await pending(managerA.session);
  expect(mine.tong).toBe(1);
  expect(mine.danhSach).toEqual([
    expect.objectContaining({
      id: a,
      hocVienId: ids.hocVienA,
      lopId: ids.lopA,
      thang: MONTH,
      noiDung: 'Nhận xét mẫu A',
    }),
  ]);
  expect((await pending(admin)).tong).toBe(2);

  const first = await post(managerA.session, '/nhanXet/phatHanh', {
    ids: [a, b, 999999],
    xacNhan: true,
  });
  expect(first.status).toBe(200);
  expect((await json(first)).data).toEqual({
    daDoi: [a],
    khongDoi: [],
    khongThay: [b, 999999],
  });
  const published = await row(a);
  expect(published.trangThai).toBe('da_phat_hanh');
  expect(published.nguoiPhatHanhId).toBe(managerA.id);
  expect(published.phatHanhLuc).not.toBeNull();
  expect((await row(b)).trangThai).toBe('nhap');
  expect((await pending(managerA.session)).tong).toBe(0);

  // Again, by somebody else: the first publisher and time stay.
  const again = await post(admin, '/nhanXet/phatHanh', {
    ids: [a],
    xacNhan: true,
  });
  expect((await json(again)).data).toEqual({
    daDoi: [],
    khongDoi: [a],
    khongThay: [],
  });
  expect(await row(a)).toEqual(published);

  // Withdrawing is scoped the same way.
  await post(admin, '/nhanXet/phatHanh', { ids: [b], xacNhan: true });
  const withdrawn = await post(managerA.session, '/nhanXet/thuHoiPhatHanh', {
    ids: [b],
    xacNhan: true,
  });
  expect((await json(withdrawn)).data).toEqual({
    daDoi: [],
    khongDoi: [],
    khongThay: [b],
  });
  expect((await row(b)).trangThai).toBe('da_phat_hanh');
});

test('a published comment cannot be edited until it is withdrawn', async ({
  testApp,
  connection,
}) => {
  const { hlvA, managerA, ids, a, row, write } = await setup(
    testApp,
    connection,
  );
  await post(managerA.session, '/nhanXet/phatHanh', {
    ids: [a],
    xacNhan: true,
  });
  const refused = await post(hlvA.session, '/nhanXet/luu', {
    hocVienId: ids.hocVienA,
    thang: MONTH,
    noiDung: 'Sửa sau khi phát hành',
  });
  expect(refused.status).toBe(400);
  expect((await json(refused)).error.reason).toBe('EDU_COMMENT_PUBLISHED');
  expect((await row(a)).noiDung).toBe('Nhận xét mẫu A');

  const withdrawn = await post(managerA.session, '/nhanXet/thuHoiPhatHanh', {
    ids: [a],
    xacNhan: true,
  });
  expect((await json(withdrawn)).data).toEqual({
    daDoi: [a],
    khongDoi: [],
    khongThay: [],
  });
  expect(await row(a)).toMatchObject({
    trangThai: 'nhap',
    phatHanhLuc: null,
    nguoiPhatHanhId: null,
  });
  expect(await write(hlvA.session, ids.hocVienA, 'Đã sửa')).toBe(a);
  expect((await row(a)).noiDung).toBe('Đã sửa');
});
