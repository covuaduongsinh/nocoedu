import { expect } from 'vitest';

import { addDays } from '../../server/edu/so-du.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// The deeper admissions reports (G4): conversion time, backlog and workload. Every name is made up.

type Row = Record<string, string | number | null>;
interface Report {
  data: { columns: { key: string }[]; rows: Row[] };
}

const today = () =>
  new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const boss = await userWithRole(testApp, admin, 'tsd-qt', 'edu_quan_tri');
  const hlvA = await userWithRole(testApp, admin, 'tsd-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'tsd-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'tsd-ql-a',
    'edu_quan_ly_co_so',
  );
  const accountant = await userWithRole(
    testApp,
    admin,
    'tsd-kt',
    'edu_ke_toan',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = connection.query;
  const now = today();
  const contact = async (values: {
    hoTen: string;
    coSoId: number;
    trangThai: string;
    ngayTao: string;
    chuyenDoiLuc?: Date | null;
    nguoiPhuTrachId?: string | null;
  }) => {
    await q
      .insertInto('eduLienHe')
      .values({
        soDienThoai: '0900000002',
        chuyenDoiLuc: null,
        nguoiPhuTrachId: null,
        ...values,
      })
      .execute();
    const row = await q
      .selectFrom('eduLienHe')
      .select('id')
      .where('hoTen', '=', values.hoTen)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  await contact({
    hoTen: 'Liên hệ Mới A',
    coSoId: ids.coSoA,
    trangThai: 'moi',
    ngayTao: now,
  });
  await contact({
    hoTen: 'Liên hệ Chăm A',
    coSoId: ids.coSoA,
    trangThai: 'dang_cham_soc',
    ngayTao: addDays(now, -40),
  });
  await contact({
    hoTen: 'Liên hệ Chốt A',
    coSoId: ids.coSoA,
    trangThai: 'da_chot',
    ngayTao: addDays(now, -10),
    // Noon in Vietnam, six days ago: four days after it arrived.
    chuyenDoiLuc: new Date(`${addDays(now, -6)}T05:00:00Z`),
  });
  await contact({
    hoTen: 'Liên hệ Cũ A',
    coSoId: ids.coSoA,
    trangThai: 'da_chot',
    ngayTao: addDays(now, -10),
  });
  const booked = await contact({
    hoTen: 'Liên hệ Hẹn A',
    coSoId: ids.coSoA,
    trangThai: 'hen_hoc_thu',
    ngayTao: addDays(now, -3),
    nguoiPhuTrachId: hlvA.id,
  });
  await contact({
    hoTen: 'Liên hệ Mới B',
    coSoId: ids.coSoB,
    trangThai: 'moi',
    ngayTao: now,
  });
  await q
    .insertInto('eduViec')
    .values({
      noiDung: 'Gọi lại nhà này',
      coSoId: ids.coSoA,
      nguoiTaoId: boss.id,
      nguoiDuocGiaoId: hlvA.id,
      trangThai: 'mo',
      hanXuLy: addDays(now, -1),
      lienHeId: booked,
      ngayTao: addDays(now, -2),
      createdAt: new Date(),
    })
    .execute();
  return { boss, hlvA, managerA, accountant, ids };
}

type Session = Awaited<ReturnType<typeof userWithRole>>['session'];
const range = () => ({
  tuThang: addDays(today(), -150).slice(0, 7),
  denThang: today().slice(0, 7),
});
const report = async (session: Session, loai: string): Promise<Report> => {
  const response = await post(session, '/baoCao/xem', {
    loai,
    ...(loai === 'tuyenSinhThoiGianChot' ? range() : {}),
  });
  expect(response.status).toBe(200);
  return (await response.json()) as Report;
};
const sum = (rows: Row[], key: string) =>
  rows.reduce((total, row) => total + Number(row[key] ?? 0), 0);

test('conversion time counts the known days, flags the unknown, and stays inside the branch', async ({
  testApp,
  connection,
}) => {
  const { boss, managerA } = await setup(testApp, connection);

  const all = (await report(boss.session, 'tuyenSinhThoiGianChot')).data.rows;
  expect(sum(all, 'lienHe')).toBe(6);
  expect(sum(all, 'daChuyenDoi')).toBe(1);
  expect(sum(all, 'khongRo')).toBe(1);
  expect(all.find((row) => row.daChuyenDoi === 1)?.trungBinhNgay).toBe(4);

  const own = (await report(managerA.session, 'tuyenSinhThoiGianChot')).data
    .rows;
  expect(own.every((row) => row.coSo === 'Cơ sở Mẫu A')).toBe(true);
  expect(sum(own, 'lienHe')).toBe(5);
});

test('the backlog is the open contacts of the board, by stage and age', async ({
  testApp,
  connection,
}) => {
  const { boss, managerA, ids } = await setup(testApp, connection);

  const all = (await report(boss.session, 'tuyenSinhTonDong')).data.rows;
  // The report agrees with the board: the same open contacts a person counts by hand.
  const open = await connection.query
    .selectFrom('eduLienHe')
    .select('id')
    .where('trangThai', 'in', ['moi', 'dang_cham_soc', 'hen_hoc_thu'])
    .execute();
  expect(sum(all, 'tongLienHe')).toBe(open.length);
  expect(sum(all, 'tongLienHe')).toBe(4);
  const branchA = all.filter((row) => row.coSo === 'Cơ sở Mẫu A');
  expect(sum(branchA, 'tongLienHe')).toBe(3);
  expect(branchA.map((row) => row.giaiDoan)).toEqual([
    '1. Mới, chưa ai trả lời',
    '2. Đã liên hệ',
    '3. Đã hẹn học thử',
  ]);
  // The one in care arrived 40 days ago.
  expect(branchA.find((row) => row.giaiDoan === '2. Đã liên hệ')?.d31_90).toBe(
    1,
  );

  const own = (await report(managerA.session, 'tuyenSinhTonDong')).data.rows;
  expect(own.every((row) => row.coSo === 'Cơ sở Mẫu A')).toBe(true);
  expect(sum(own, 'tongLienHe')).toBe(3);
  expect(ids.coSoA).not.toBe(ids.coSoB);
});

test('the workload names each person and shows the work nobody has taken', async ({
  testApp,
  connection,
}) => {
  const { boss, managerA } = await setup(testApp, connection);

  const all = (await report(boss.session, 'tuyenSinhTaiViec')).data.rows;
  const person = all.find((row) => Number(row.viecQuaHan) === 1);
  expect(person).toMatchObject({
    lienHeDangPhuTrach: 1,
    viecMo: 1,
    viecQuaHan: 1,
  });
  expect(String(person?.nguoiPhuTrach)).not.toBe('');
  // Two contacts of branch A and one of branch B have nobody in charge.
  expect(
    all.find((row) => row.nguoiPhuTrach === 'Chưa ai phụ trách'),
  ).toMatchObject({
    lienHeDangPhuTrach: 3,
  });
  // No task text and no contact name is in the answer.
  expect(JSON.stringify(all)).not.toContain('Gọi lại nhà này');
  expect(JSON.stringify(all)).not.toContain('Liên hệ');

  const own = (await report(managerA.session, 'tuyenSinhTaiViec')).data.rows;
  expect(
    own.find((row) => row.nguoiPhuTrach === 'Chưa ai phụ trách'),
  ).toMatchObject({
    lienHeDangPhuTrach: 2,
  });
});

test('the three reports are refused without the admissions, and need a session', async ({
  testApp,
  request,
  connection,
}) => {
  const { hlvA, accountant } = await setup(testApp, connection);

  for (const loai of [
    'tuyenSinhThoiGianChot',
    'tuyenSinhTonDong',
    'tuyenSinhTaiViec',
  ]) {
    expect((await post(hlvA.session, '/baoCao/xem', { loai })).status).toBe(
      403,
    );
    expect(
      (await post(accountant.session, '/baoCao/xem', { loai })).status,
    ).toBe(403);
    const anonymous = await request('/baoCao/xem', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
      },
      body: JSON.stringify({ loai }),
    });
    expect(anonymous.status).toBe(401);
  }
});
