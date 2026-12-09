import { expect } from 'vitest';

import { todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const PATH = '/trangChu/homNay';
const shift = (days: number) =>
  new Date(Date.parse(`${todayVn()}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'hn-hlv-a', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'hn-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  const session = async (lopId: number, ngay: string, gioBatDau: string) => {
    await q
      .insertInto('eduBuoiHoc')
      .values({ lopId, ngay, gioBatDau, gioKetThuc: '23:00' })
      .execute();
    const row = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .orderBy('id', 'desc')
      .limit(1)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  await q
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: -1 })
    .where('id', '=', ids.hocVienA)
    .execute();
  return { admin, hlvA, managerA, ids, q, session };
}

const read = async (session: Parameters<typeof post>[0], body = {}) => {
  const response = await post(session, PATH, body);
  expect(response.status).toBe(200);
  return ((await response.json()) as { data: any }).data;
};

test('today counts the register, absences and balances of the caller scope', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, managerA, ids, session } = await setup(
    testApp,
    connection,
  );
  for (const days of [-3, -2]) {
    const past = await session(ids.lopA, shift(days), '08:00');
    await post(hlvA.session, '/diemDanh/luu', {
      buoiHocId: past,
      danhSach: [{ hocVienId: ids.hocVienA, trangThai: 'vang_co_phep' }],
    });
  }
  const today = await session(ids.lopA, todayVn(), '00:00');
  await session(ids.lopB, todayVn(), '00:00');

  let own = await read(managerA.session);
  expect(own.lich.map((row: any) => row.id)).toEqual([today]);
  expect(own.diemDanh).toMatchObject({ daDiemDanh: 0 });
  expect(own.diemDanh.tong).toBeGreaterThan(0);
  expect(own.sapHet.vuotGoi).toBe(1);
  expect(own.canThu.tong).toBeGreaterThanOrEqual(1);
  expect(own.nghiNhieu.tong).toBe(0);
  expect((await read(admin)).lich).toHaveLength(2);

  await post(hlvA.session, '/diemDanh/luu', {
    buoiHocId: today,
    danhSach: [{ hocVienId: ids.hocVienA, trangThai: 'vang_khong_phep' }],
  });
  own = await read(managerA.session);
  expect(own.diemDanh.daDiemDanh).toBe(1);
  expect(own.lich[0].trangThai).toBe('da_diem_danh');
  expect(own.nghiNhieu.hocVien).toMatchObject([
    { id: ids.hocVienA, soBuoiVang: 3 },
  ]);
});

test('a coach gets no money part; holidays and called-off sessions are named', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, ids, session, q } = await setup(testApp, connection);
  const off = await session(ids.lopA, todayVn(), '00:00');
  await q
    .updateTable('eduBuoiHoc')
    .set({ trangThai: 'huy', lyDoNghi: 'HLV ốm' })
    .where('id', '=', off)
    .execute();

  const coach = await read(hlvA.session);
  expect(coach.canThu).toBeNull();
  expect(coach.thietLap).toEqual([]);
  expect(coach.lich).toMatchObject([{ trangThai: 'huy', lyDo: 'HLV ốm' }]);
  expect(coach.diemDanh.tong).toBe(0);

  await post(admin, '/lichNghi/tao', {
    tuNgay: todayVn(),
    denNgay: todayVn(),
    coSoId: null,
    lyDo: 'Nghỉ lễ',
  });
  await session(ids.lopA, todayVn(), '10:00');
  const closed = await read(hlvA.session);
  expect(closed.lich[1]).toMatchObject({
    trangThai: 'nghi_le',
    lyDo: 'Nghỉ lễ',
  });
});

test('an empty branch has no setup step done', async ({
  testApp,
  connection,
}) => {
  const { admin, q } = await setup(testApp, connection);
  await q
    .insertInto('eduCoSo')
    .values({ ma: 'CS-TRONG', ten: 'Cơ sở trống' })
    .execute();

  const answer = await read(admin);
  expect(
    answer.thietLap.find((row: any) => row.ten === 'Cơ sở trống').buoc,
  ).toEqual({
    lop: false,
    lich: false,
    hlv: false,
    hocVien: false,
    buoiHoc: false,
  });
});
