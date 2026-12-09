import { expect } from 'vitest';

import { addDays } from '../../server/edu/thu-dot.js';
import { todayVn, weekdayOf } from '../../server/edu/so-du.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// D1-07: `/hocPhi/duBao` and the run-out day added to `/soDu/canhBao`. Dates are relative to today, so the weekly slot
// is the weekday of tomorrow: the sessions fall on tomorrow, +7, +14, +21 ...

type Q = { selectFrom: any; insertInto: any; updateTable: any };

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'db-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'db-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'db-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'db-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as unknown as { query: Q }).query;
  const today = todayVn();
  const tomorrow = addDays(today, 1);
  const slot = (lopId: number) =>
    q
      .insertInto('eduLopLich')
      .values({
        lopId,
        thu: weekdayOf(tomorrow),
        gioBatDau: '18:00',
        gioKetThuc: '19:00',
      })
      .execute();
  await slot(ids.lopA);
  await slot(ids.lopB);
  const balance = (hocVienId: number, soBuoiConLai: number) =>
    q
      .updateTable('eduHocVien')
      .set({ soBuoiConLai })
      .where('id', '=', hocVienId)
      .execute();
  const holiday = (coSoId: number | null, ngay: string) =>
    q
      .insertInto('eduNgayNghi')
      .values({
        tuNgay: ngay,
        denNgay: ngay,
        coSoId,
        lyDo: 'Nghỉ lễ mẫu',
        trangThai: 'hieu_luc',
        nguoiTaoId: 'seed',
        taoLuc: new Date().toISOString(),
      })
      .execute();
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
    extra: object = {},
  ) => {
    await q
      .insertInto('eduGoiHoc')
      .values({
        hocVienId,
        soBuoi,
        donGia: thanhTien > 0 ? Math.floor(thanhTien / soBuoi) : 0,
        thanhTien,
        ngayMua: '2026-10-01',
        nguoiTaoId: 'seed',
        ...extra,
      })
      .execute();
    return idOf('eduGoiHoc', { hocVienId });
  };
  return {
    admin,
    hlvA,
    managerA,
    keToan,
    ids,
    q,
    today,
    tomorrow,
    balance,
    holiday,
    pack,
  };
}

const forecast = async (session: any, body: object = {}) => {
  const response = await post(session, '/hocPhi/duBao', body);
  return {
    status: response.status,
    data: ((await response.json()) as { data?: any }).data,
  };
};

test('the forecast answers 401 without a session', async ({ request }) => {
  const response = await request('/hocPhi/duBao', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost' },
    body: '{}',
  });
  expect(response.status).toBe(401);
});

test('the run-out day skips a holiday of the branch and a postponed session, and not a holiday of another branch', async ({
  testApp,
  connection,
}) => {
  const s = await setup(testApp, connection);
  await s.balance(s.ids.hocVienA, 3);
  await s.balance(s.ids.hocVienB, 0);
  await s.holiday(s.ids.coSoA, addDays(s.tomorrow, 7));
  // Another branch's holiday on the first day does not touch the class of branch A.
  await s.holiday(s.ids.coSoB, s.tomorrow);
  await s.q
    .insertInto('eduBuoiHoc')
    .values({
      lopId: s.ids.lopA,
      ngay: addDays(s.tomorrow, 14),
      gioBatDau: '18:00',
      gioKetThuc: '19:00',
      trangThai: 'hoan',
    })
    .execute();
  const { status, data } = await forecast(s.admin, { soTuan: 12 });
  expect(status).toBe(200);
  const rows = data.hocVien as Record<string, unknown>[];
  const a = rows.find((row) => row.id === s.ids.hocVienA);
  // Sessions: +0, (+7 holiday), (+14 postponed), +21, +28 -> the third is +28.
  expect(a?.ngayHetBuoi).toBe(addDays(s.tomorrow, 28));
  // Student B has no balance left: overdue, listed first with no day.
  expect(rows[0]).toMatchObject({ id: s.ids.hocVienB, ngayHetBuoi: null });
  expect(data.quaHan).toBe(1);
  expect(data.coLichNghi).toBe(true);
});

test('the sessions of an instalment waiting to be credited count, and the money is the instalment still to collect', async ({
  testApp,
  connection,
}) => {
  const s = await setup(testApp, connection);
  await s.balance(s.ids.hocVienA, 2);
  await s.balance(s.ids.hocVienB, 0);
  // Student A: a 20-session package paid in full, next term costs the price of that package.
  await s.pack(s.ids.hocVienA, 20, 3_000_000);
  // Student B: a 40 paid in two instalments, the second (20 sessions) still waiting for the balance to run out.
  const goiB = await s.pack(s.ids.hocVienB, 40, 5_500_000, { chiaDot: true });
  for (const [thuTu, trangThai] of [
    [1, 'da_cong'],
    [2, 'cho_cong'],
  ] as const)
    await s.q
      .insertInto('eduDotThu')
      .values({
        goiHocId: goiB,
        thuTu,
        soBuoi: 20,
        hocPhi: thuTu === 1 ? 3_000_000 : 2_500_000,
        tienSach: 0,
        trangThai,
        createdAt: new Date().toISOString(),
      })
      .execute();
  await s.q
    .insertInto('eduThanhToan')
    .values({
      goiHocId: goiB,
      hocVienId: s.ids.hocVienB,
      coSoId: s.ids.coSoB,
      soTien: 3_000_000,
      hinhThuc: 'tien_mat',
      ngay: '2026-10-01',
      thang: '2026-10',
      nguoiGhiNhanId: 'x',
    })
    .execute();
  for (const session of [s.admin, s.keToan.session]) {
    const { data } = await forecast(session, { soTuan: 12 });
    expect(data.coTien).toBe(true);
    const rows = data.hocVien as Record<string, unknown>[];
    const b = rows.find((row) => row.id === s.ids.hocVienB);
    // 0 on the balance + 20 waiting: the 20th session is 19 weeks after the first, past the 12 weeks asked for, so
    // the student is not in the window.
    expect(b).toBeUndefined();
    const a = rows.find((row) => row.id === s.ids.hocVienA);
    expect(a).toMatchObject({
      choCong: 0,
      ngayHetBuoi: addDays(s.tomorrow, 7),
      duKienThu: 3_000_000,
    });
    const total = (data.tuan as { duKienThu: number }[]).reduce(
      (sum, week) => sum + week.duKienThu,
      0,
    );
    expect(total).toBe(3_000_000);
  }
  // Balance 0 with 20 sessions waiting is not overdue.
  const { data } = await forecast(s.admin, { soTuan: 12, lopId: s.ids.lopB });
  expect(data.quaHan).toBe(0);
  // B's instalment still to collect is the 2.500.000 left of the package; its money appears once it falls in a window.
  await s.balance(s.ids.hocVienB, -17);
  const near = await forecast(s.admin, { soTuan: 12, lopId: s.ids.lopB });
  const nearB = (near.data.hocVien as Record<string, unknown>[])[0];
  // -17 + 20 waiting = 3 sessions left: the third is 14 days after tomorrow.
  expect(nearB).toMatchObject({
    id: s.ids.hocVienB,
    choCong: 20,
    ngayHetBuoi: addDays(s.tomorrow, 14),
    duKienThu: 2_500_000,
  });
});

test('a coach sees the days of their class and no money; a branch manager sees their branch only', async ({
  testApp,
  connection,
}) => {
  const s = await setup(testApp, connection);
  await s.balance(s.ids.hocVienA, 1);
  await s.balance(s.ids.hocVienB, 1);
  await s.pack(s.ids.hocVienA, 20, 3_000_000);
  const coach = await forecast(s.hlvA.session, { soTuan: 4 });
  expect(coach.status).toBe(200);
  expect(coach.data.coTien).toBe(false);
  expect(coach.data.tuan[0]).not.toHaveProperty('duKienThu');
  expect(coach.data.hocVien).toEqual([
    expect.objectContaining({ id: s.ids.hocVienA, ngayHetBuoi: s.tomorrow }),
  ]);
  expect(coach.data.hocVien[0]).not.toHaveProperty('duKienThu');

  const manager = await forecast(s.managerA.session, { soTuan: 4 });
  expect(manager.data.hocVien.map((row: any) => row.id)).toEqual([
    s.ids.hocVienA,
  ]);
  // Asking for another branch finds nothing: outside the scope is empty, never an error that tells it exists.
  const other = await forecast(s.managerA.session, { coSoId: s.ids.coSoB });
  expect(other.data.hocVien).toEqual([]);
});

test('a class without a timetable has no run-out day, and the weeks are validated', async ({
  testApp,
  connection,
}) => {
  const s = await setup(testApp, connection);
  await s.q.deleteFrom('eduLopLich').allowAllRows().execute();
  await s.balance(s.ids.hocVienA, 2);
  await s.balance(s.ids.hocVienB, 2);
  const { data } = await forecast(s.admin, { soTuan: 4 });
  expect(data.khongCoLich).toBe(2);
  expect(data.hocVien).toEqual([]);
  expect((await forecast(s.admin, { soTuan: 13 })).status).toBe(400);
  expect((await forecast(s.admin, { soTuan: 0 })).status).toBe(400);
});

test('the low-balance warning carries the run-out day', async ({
  testApp,
  connection,
}) => {
  const s = await setup(testApp, connection);
  await s.balance(s.ids.hocVienA, 2);
  await s.balance(s.ids.hocVienB, 0);
  const response = await post(s.admin, '/soDu/canhBao', { limit: 25 });
  const { data } = (await response.json()) as { data: any };
  const a = data.hocVien.find((row: any) => row.id === s.ids.hocVienA);
  expect(a).toMatchObject({
    ngayHetBuoi: addDays(s.tomorrow, 7),
    trangThaiDuBao: 'co_ngay',
  });
  const b = data.hocVien.find((row: any) => row.id === s.ids.hocVienB);
  expect(b).toMatchObject({ ngayHetBuoi: null, trangThaiDuBao: 'qua_han' });
  expect(data.coLichNghi).toBe(false);
  // A coach gets the same list with the day, and still no money anywhere in it.
  const coach = await post(s.hlvA.session, '/soDu/canhBao', { limit: 25 });
  const coachData = ((await coach.json()) as { data: any }).data;
  expect(coachData.hocVien[0]).toMatchObject({
    ngayHetBuoi: addDays(s.tomorrow, 7),
  });
  expect(JSON.stringify(coachData)).not.toContain('duKienThu');
});
