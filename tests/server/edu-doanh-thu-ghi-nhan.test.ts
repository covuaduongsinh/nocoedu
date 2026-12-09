import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// D1-04b: `doanhThuGhiNhan` and `hocPhiChuaDay` of `/baoCao/xem`, and the "Ghi nhận" column of `doanhThu`. The prices
// are tested in `edu-doanh-thu-ghi-nhan-rules.test.ts`.

type Row = Record<string, string | number | null>;

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'rv-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'rv-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'rv-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'rv-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  const idOf = async (table: string, where: Record<string, unknown>) => {
    let query = q.selectFrom(table).select('id');
    for (const [column, value] of Object.entries(where))
      query = query.where(column, '=', value);
    return Number((await query.executeTakeFirstOrThrow()).id);
  };
  const pack = async (
    hocVienId: number,
    soBuoi: number,
    thanhTien: number,
    ngayMua: string,
    extra: object = {},
  ) => {
    await q
      .insertInto('eduGoiHoc')
      .values({
        hocVienId,
        soBuoi,
        donGia: thanhTien > 0 ? Math.floor(thanhTien / soBuoi) : 0,
        thanhTien,
        ngayMua,
        nguoiTaoId: 'seed',
        ...extra,
      })
      .execute();
    return idOf('eduGoiHoc', { hocVienId, ngayMua });
  };
  const pay = (
    goiHocId: number,
    hocVienId: number,
    coSoId: number,
    soTien: number,
    ngay: string,
  ) =>
    q
      .insertInto('eduThanhToan')
      .values({
        goiHocId,
        hocVienId,
        coSoId,
        soTien,
        hinhThuc: 'tien_mat',
        ngay,
        thang: ngay.slice(0, 7),
        nguoiGhiNhanId: 'x',
      })
      .execute();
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
    const buoiHocId = await idOf('eduBuoiHoc', { lopId, ngay });
    await q
      .insertInto('eduDiemDanh')
      .values({ buoiHocId, hocVienId, trangThai: 'co_mat', soBuoiDaTru: 1 })
      .execute();
    const diemDanhId = await idOf('eduDiemDanh', { buoiHocId, hocVienId });
    await q
      .insertInto('eduSoDuNhatKy')
      .values({
        hocVienId,
        thayDoi: -1,
        soDuSau: 0,
        lyDo: 'diem_danh',
        diemDanhId,
        createdAt: `${ngay}T11:00:00.000Z`,
      })
      .execute();
  };

  // Student A (branch A): 4 sessions for 400.000, paid at once; two taught in November: 200.000 recognised.
  const goiA = await pack(ids.hocVienA, 4, 400_000, '2026-10-01');
  await pay(goiA, ids.hocVienA, ids.coSoA, 400_000, '2026-10-01');
  await attend(ids.lopA, ids.hocVienA, '2026-11-05');
  await attend(ids.lopA, ids.hocVienA, '2026-11-12');
  // Student B (branch B): a 40 paid in two instalments of 20 sessions (3.000.000 and 2.500.000, the second still
  // waiting for the balance to run out); one session taught in November, worth 150.000.
  const goiB = await pack(ids.hocVienB, 40, 5_500_000, '2026-10-01', {
    chiaDot: true,
  });
  await pay(goiB, ids.hocVienB, ids.coSoB, 3_000_000, '2026-10-01');
  await pay(goiB, ids.hocVienB, ids.coSoB, 2_500_000, '2026-11-20');
  for (const [thuTu, hocPhi, trangThai] of [
    [1, 3_000_000, 'da_cong'],
    [2, 2_500_000, 'cho_cong'],
  ] as const)
    await q
      .insertInto('eduDotThu')
      .values({
        goiHocId: goiB,
        thuTu,
        soBuoi: 20,
        hocPhi,
        tienSach: 0,
        trangThai,
        createdAt: new Date().toISOString(),
      })
      .execute();
  await attend(ids.lopB, ids.hocVienB, '2026-11-06');
  return { admin, hlvA, managerA, keToan, ids };
}

const report = (session: any, body: object) =>
  post(session, '/baoCao/xem', {
    tuThang: '2026-10',
    denThang: '2026-12',
    ...body,
  });
const rowsOf = async (response: Response): Promise<Row[]> =>
  ((await response.json()) as { data: { rows: Row[] } }).data.rows;
const ghiNhan = (nhom?: string) => ({ loai: 'doanhThuGhiNhan', nhom });

test('the reports answer 401 without a session', async ({ request }) => {
  for (const loai of ['doanhThuGhiNhan', 'hocPhiChuaDay']) {
    const response = await request('/baoCao/xem', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
      },
      body: JSON.stringify({ loai }),
    });
    expect(response.status).toBe(401);
  }
});

test('revenue is recognised by the session taught, by branch, class and coach, to the dong', async ({
  testApp,
  connection,
}) => {
  const { admin, keToan } = await setup(testApp, connection);
  for (const session of [admin, keToan.session]) {
    const byBranch = await rowsOf(await report(session, ghiNhan('coSo')));
    expect(byBranch).toEqual([
      {
        thang: '2026-11',
        nhom: 'Cơ sở Mẫu A',
        ghiNhan: 200_000,
        soBuoi: 2,
        soBuoiChuaCoGia: 0,
      },
      {
        thang: '2026-11',
        nhom: 'Cơ sở Mẫu B',
        ghiNhan: 150_000,
        soBuoi: 1,
        soBuoiChuaCoGia: 0,
      },
    ]);
    const byClass = await rowsOf(await report(session, ghiNhan('lop')));
    expect(byClass.map((row) => [row.nhom, row.ghiNhan])).toEqual([
      ['Lớp Mẫu A1', 200_000],
      ['Lớp Mẫu B1', 150_000],
    ]);
    const byCoach = await rowsOf(await report(session, ghiNhan('hlv')));
    expect(byCoach.map((row) => [row.nhom, row.ghiNhan])).toEqual([
      ['rv-hlv-a', 200_000],
      ['rv-hlv-b', 150_000],
    ]);
  }
});

test('a branch manager sees their branch only and has no coach dimension; a coach is refused', async ({
  testApp,
  connection,
}) => {
  const { managerA, hlvA, ids } = await setup(testApp, connection);
  const byBranch = await rowsOf(await report(managerA.session, ghiNhan()));
  expect(byBranch.map((row) => [row.nhom, row.ghiNhan])).toEqual([
    ['Cơ sở Mẫu A', 200_000],
  ]);
  expect((await report(managerA.session, ghiNhan('hlv'))).status).toBe(403);
  for (const loai of ['doanhThuGhiNhan', 'hocPhiChuaDay'])
    expect((await report(hlvA.session, { loai })).status).toBe(403);
  const narrowed = await report(managerA.session, {
    ...ghiNhan(),
    coSoId: ids.coSoB,
  });
  expect(await rowsOf(narrowed)).toEqual([]);
});

test('the tuition collected for sessions not taught counts the money of an instalment still waiting', async ({
  testApp,
  connection,
}) => {
  const { admin, keToan, managerA } = await setup(testApp, connection);
  // Student A collected 400.000 and taught 200.000: 200.000 is owed. Student B collected 5.500.000 (the 2.500.000 of the
  // instalment still waiting included) and taught 150.000: 5.350.000 is owed.
  for (const session of [admin, keToan.session]) {
    const rows = await rowsOf(
      await report(session, { loai: 'hocPhiChuaDay', denNgay: '2026-12-31' }),
    );
    expect(rows).toEqual([
      { coSo: 'Tất cả cơ sở', soGoi: 2, nghiaVu: 5_550_000 },
      { coSo: 'Cơ sở Mẫu A', soGoi: 1, nghiaVu: 200_000 },
      { coSo: 'Cơ sở Mẫu B', soGoi: 1, nghiaVu: 5_350_000 },
    ]);
  }
  // On 15/11 the second instalment (paid on 20/11) was not collected yet, and only A's first session had been taught.
  const earlier = await rowsOf(
    await report(admin, { loai: 'hocPhiChuaDay', denNgay: '2026-11-15' }),
  );
  expect(earlier).toEqual([
    { coSo: 'Tất cả cơ sở', soGoi: 2, nghiaVu: 3_000_000 - 150_000 + 200_000 },
    { coSo: 'Cơ sở Mẫu A', soGoi: 1, nghiaVu: 200_000 },
    { coSo: 'Cơ sở Mẫu B', soGoi: 1, nghiaVu: 2_850_000 },
  ]);
  const manager = await rowsOf(
    await report(managerA.session, {
      loai: 'hocPhiChuaDay',
      denNgay: '2026-12-31',
    }),
  );
  expect(manager).toEqual([
    { coSo: 'Tất cả cơ sở', soGoi: 1, nghiaVu: 200_000 },
    { coSo: 'Cơ sở Mẫu A', soGoi: 1, nghiaVu: 200_000 },
  ]);
});

test('the revenue report carries the recognised revenue of the same month and branch', async ({
  testApp,
  connection,
}) => {
  const { keToan } = await setup(testApp, connection);
  const rows = await rowsOf(await report(keToan.session, { loai: 'doanhThu' }));
  const nov = rows.find(
    (row) => row.thang === '2026-11' && row.coSo === 'Cơ sở Mẫu B',
  );
  expect(nov).toMatchObject({ doanhThu: 2_500_000, ghiNhan: 150_000 });
  const oct = rows.find(
    (row) => row.thang === '2026-10' && row.coSo === 'Cơ sở Mẫu A',
  );
  expect(oct).toMatchObject({ doanhThu: 400_000, ghiNhan: 0 });
});

test('the CSV export of the new reports is logged and a span of more than 24 months is refused', async ({
  testApp,
  connection,
}) => {
  const { admin } = await setup(testApp, connection);
  const csv = await post(admin, '/baoCao/xuatCsv', {
    loai: 'doanhThuGhiNhan',
    tuThang: '2026-10',
    denThang: '2026-12',
  });
  expect(csv.status).toBe(200);
  expect(await csv.text()).toContain('Doanh thu ghi nhận (đồng)');
  const logged = await (connection as any).query
    .selectFrom('eduXuatDuLieuNhatKy')
    .select(['loai'])
    .execute();
  expect(logged.length).toBeGreaterThan(0);
  expect(
    (
      await report(admin, {
        ...ghiNhan(),
        tuThang: '2024-01',
        denThang: '2026-11',
      })
    ).status,
  ).toBe(400);
});
