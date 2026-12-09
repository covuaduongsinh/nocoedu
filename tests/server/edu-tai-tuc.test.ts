import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// D1-03b: the renewal report `taiTuc` of `/baoCao/xem`. The definitions are tested in `edu-tai-tuc-rules.test.ts`.

type Row = Record<string, string | number | null>;

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'tt-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'tt-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'tt-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'tt-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  const pack = (
    hocVienId: number,
    soBuoi: number,
    ngayMua: string,
    extra: object = {},
  ) =>
    q
      .insertInto('eduGoiHoc')
      .values({
        hocVienId,
        soBuoi,
        donGia: 100000,
        thanhTien: soBuoi * 100000,
        ngayMua,
        nguoiTaoId: 'seed',
        ...extra,
      })
      .execute();
  // One attended session, deducted from the balance in the ledger the way the application does it.
  const attend = async (lopId: number, hocVienId: number, ngay: string) => {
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
    const session = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .where('lopId', '=', lopId)
      .where('ngay', '=', ngay)
      .executeTakeFirstOrThrow();
    await q
      .insertInto('eduDiemDanh')
      .values({
        buoiHocId: Number(session.id),
        hocVienId,
        trangThai: 'co_mat',
        soBuoiDaTru: 1,
      })
      .execute();
    const mark = await q
      .selectFrom('eduDiemDanh')
      .select('id')
      .where('buoiHocId', '=', Number(session.id))
      .where('hocVienId', '=', hocVienId)
      .executeTakeFirstOrThrow();
    await q
      .insertInto('eduSoDuNhatKy')
      .values({
        hocVienId,
        thayDoi: -1,
        soDuSau: 0,
        lyDo: 'diem_danh',
        diemDanhId: Number(mark.id),
        createdAt: `${ngay}T11:00:00.000Z`,
      })
      .execute();
  };
  // Student A (branch A): a package of 2 used up on 12/10, the next one bought on 05/11 (23 days later): renewed.
  await pack(ids.hocVienA, 2, '2026-09-01');
  await attend(ids.lopA, ids.hocVienA, '2026-10-05');
  await attend(ids.lopA, ids.hocVienA, '2026-10-12');
  await pack(ids.hocVienA, 10, '2026-11-05');
  // Student B (branch B): a package of 1 used up on 07/10, the next one bought on 20/11 (44 days later): not renewed.
  await pack(ids.hocVienB, 1, '2026-09-01');
  await attend(ids.lopB, ids.hocVienB, '2026-10-07');
  await pack(ids.hocVienB, 10, '2026-11-20');
  return { admin, hlvA, managerA, keToan, ids };
}

const report = (session: any, body: object = {}) =>
  post(session, '/baoCao/xem', {
    loai: 'taiTuc',
    tuThang: '2026-10',
    denThang: '2026-11',
    ...body,
  });
const rowsOf = async (response: Response): Promise<Row[]> =>
  ((await response.json()) as { data: { rows: Row[] } }).data.rows;
const find = (rows: Row[], thang: string, coSo: string) =>
  rows.find((row) => row.thang === thang && row.coSo === coSo);

test('the renewal report answers 401 without a session', async ({
  request,
}) => {
  const response = await request('/baoCao/xem', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
    },
    body: JSON.stringify({ loai: 'taiTuc' }),
  });
  expect(response.status).toBe(401);
});

test('an administrator and an accountant see every branch: the renewed and the lost package', async ({
  testApp,
  connection,
}) => {
  const { admin, keToan } = await setup(testApp, connection);
  for (const session of [admin, keToan.session]) {
    const response = await report(session);
    expect(response.status).toBe(200);
    const rows = await rowsOf(response);
    expect(find(rows, '2026-10', 'Tất cả cơ sở')).toMatchObject({
      dungHet: 2,
      taiTuc: 1,
      chuaChot: 0,
      tiLe: 50,
    });
    expect(find(rows, '2026-10', 'Cơ sở Mẫu A')).toMatchObject({
      dungHet: 1,
      taiTuc: 1,
      tiLe: 100,
    });
    expect(find(rows, '2026-10', 'Cơ sở Mẫu B')).toMatchObject({
      dungHet: 1,
      taiTuc: 0,
      tiLe: 0,
    });
    // November has no package used up: a row with nothing and no rate.
    expect(find(rows, '2026-11', 'Tất cả cơ sở')).toMatchObject({
      dungHet: 0,
      tiLe: null,
    });
  }
});

test('a branch manager sees only their branch, the branch filter narrows, and a coach is refused', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, hlvA, ids } = await setup(testApp, connection);
  const rows = await rowsOf(await report(managerA.session));
  expect(find(rows, '2026-10', 'Tất cả cơ sở')).toMatchObject({
    dungHet: 1,
    taiTuc: 1,
  });
  expect(rows.some((row) => row.coSo === 'Cơ sở Mẫu B')).toBe(false);
  expect((await report(hlvA.session)).status).toBe(403);

  const narrowed = await rowsOf(await report(admin, { coSoId: ids.coSoB }));
  expect(find(narrowed, '2026-10', 'Tất cả cơ sở')).toMatchObject({
    dungHet: 1,
    taiTuc: 0,
  });
});

test('a span of more than 24 months, or one that runs backwards, is refused; the CSV export uses the same report', async ({
  testApp,
  connection,
}) => {
  const { admin } = await setup(testApp, connection);
  expect(
    (await report(admin, { tuThang: '2024-01', denThang: '2026-11' })).status,
  ).toBe(400);
  expect(
    (await report(admin, { tuThang: '2026-11', denThang: '2026-10' })).status,
  ).toBe(400);
  const csv = await post(admin, '/baoCao/xuatCsv', {
    loai: 'taiTuc',
    tuThang: '2026-10',
    denThang: '2026-10',
  });
  expect(csv.status).toBe(200);
  const body = await csv.text();
  expect(body).toContain('Tái tục (%)');
  expect(body).toContain('2026-10');
});
