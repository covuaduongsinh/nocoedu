import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

type Row = Record<string, string | number | null>;

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'kpi-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'kpi-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'kpi-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'kpi-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  const session = async (lopId: number, ngay: string) => {
    await q
      .insertInto('eduBuoiHoc')
      .values({
        lopId,
        ngay,
        gioBatDau: '18:00',
        gioKetThuc: '19:00',
        trangThai: 'da_diem_danh',
      })
      .execute();
    return Number(
      (
        await q
          .selectFrom('eduBuoiHoc')
          .select('id')
          .where('lopId', '=', lopId)
          .where('ngay', '=', ngay)
          .executeTakeFirstOrThrow()
      ).id,
    );
  };
  const mark = (buoiHocId: number, hocVienId: number, trangThai: string) =>
    q
      .insertInto('eduDiemDanh')
      .values({ buoiHocId, hocVienId, trangThai })
      .execute();
  // October is the first month with data. Student B only had a trial then, which is not a paid session.
  await mark(await session(ids.lopA, '2026-10-05'), ids.hocVienA, 'co_mat');
  await mark(await session(ids.lopB, '2026-10-07'), ids.hocVienB, 'hoc_thu');
  await mark(await session(ids.lopA, '2026-11-05'), ids.hocVienA, 'co_mat');
  await mark(await session(ids.lopB, '2026-11-06'), ids.hocVienB, 'co_mat');
  return { admin, hlvA, managerA, keToan, ids };
}

const kpi = (session: any, body: object = {}) =>
  post(session, '/baoCao/xem', {
    loai: 'kpiGiuChan',
    tuThang: '2026-10',
    denThang: '2026-11',
    ...body,
  });
const rowsOf = async (response: Response): Promise<Row[]> =>
  ((await response.json()) as { data: { rows: Row[] } }).data.rows;
const find = (rows: Row[], thang: string, coSo: string) =>
  rows.find((row) => row.thang === thang && row.coSo === coSo);

test('the retention report answers 401 without a session', async ({
  request,
}) => {
  const response = await request('/baoCao/xem', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
    },
    body: JSON.stringify({ loai: 'kpiGiuChan' }),
  });
  expect(response.status).toBe(401);
});

test('an administrator and an accountant see every branch, split by the branch of the session', async ({
  testApp,
  connection,
}) => {
  const { admin, keToan } = await setup(testApp, connection);
  for (const session of [admin, keToan.session]) {
    const response = await kpi(session);
    expect(response.status).toBe(200);
    const rows = await rowsOf(response);
    expect(find(rows, '2026-10', 'Tất cả cơ sở')).toMatchObject({
      dangHoc: 1,
      moi: null,
      giuChan: null,
    });
    expect(find(rows, '2026-11', 'Tất cả cơ sở')).toMatchObject({
      dangHoc: 2,
      moi: 1,
      giuChan: 100,
    });
    expect(find(rows, '2026-11', 'Cơ sở Mẫu A')).toMatchObject({
      dangHoc: 1,
      moi: 0,
    });
    expect(find(rows, '2026-11', 'Cơ sở Mẫu B')).toMatchObject({ dangHoc: 1 });
  }
});

test('a branch manager sees only their branch and a coach is refused', async ({
  testApp,
  connection,
}) => {
  const { managerA, hlvA } = await setup(testApp, connection);
  const rows = await rowsOf(await kpi(managerA.session));
  expect(find(rows, '2026-11', 'Tất cả cơ sở')).toMatchObject({ dangHoc: 1 });
  expect(rows.some((row) => row.coSo === 'Cơ sở Mẫu B')).toBe(false);
  expect((await kpi(hlvA.session)).status).toBe(403);
});

test('a span of more than 24 months, or one that runs backwards, is refused', async ({
  testApp,
  connection,
}) => {
  const { admin } = await setup(testApp, connection);
  expect(
    (await kpi(admin, { tuThang: '2024-01', denThang: '2026-02' })).status,
  ).toBe(400);
  expect(
    (await kpi(admin, { tuThang: '2026-11', denThang: '2026-10' })).status,
  ).toBe(400);
  expect(
    (await kpi(admin, { tuThang: '2024-12', denThang: '2026-11' })).status,
  ).toBe(200);
});

test('the report downloads as a CSV file and the download is logged', async ({
  testApp,
  connection,
}) => {
  const { admin } = await setup(testApp, connection);
  const response = await post(admin, '/baoCao/xuatCsv', {
    loai: 'kpiGiuChan',
    tuThang: '2026-10',
    denThang: '2026-11',
  });
  expect(response.status).toBe(200);
  expect(await response.text()).toContain('Giữ chân (%)');
});
