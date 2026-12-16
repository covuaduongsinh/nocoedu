import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// The status history and the timeline of an admissions contact (G2, M14). Every name and phone is made up.

interface Timeline {
  data: {
    tong: number;
    dem: Record<string, number>;
    rows: { khoa: string; loai: string; chiTiet: Record<string, unknown> }[];
  };
}

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const boss = await userWithRole(testApp, admin, 'ls-qt', 'edu_quan_tri');
  const hlvA = await userWithRole(testApp, admin, 'ls-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'ls-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'ls-ql-a',
    'edu_quan_ly_co_so',
  );
  const accountant = await userWithRole(testApp, admin, 'ls-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const contact = async (coSoId: number, hoTen: string) => {
    await connection.query
      .insertInto('eduLienHe')
      .values({
        hoTen,
        soDienThoai: '0900000001',
        coSoId,
        trangThai: 'moi',
        ngayTao: '2026-12-01',
      })
      .execute();
    const row = await connection.query
      .selectFrom('eduLienHe')
      .select('id')
      .where('hoTen', '=', hoTen)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  return { boss, hlvA, managerA, accountant, ids, contact };
}

const history = (
  connection: Parameters<typeof seedSchool>[0],
  lienHeId: number,
) =>
  connection.query
    .selectFrom('eduLienHeLichSu')
    .selectAll()
    .where('lienHeId', '=', lienHeId)
    .orderBy('id')
    .execute();

test('every change of status writes one history row, and the same status writes none', async ({
  testApp,
  connection,
}) => {
  const { boss, ids, contact } = await setup(testApp, connection);
  const id = await contact(ids.coSoA, 'Phụ huynh Mẫu A');

  expect(
    (await post(boss.session, '/lienHe/doiTrangThai', { id, trangThai: 'moi' }))
      .status,
  ).toBe(200);
  expect(await history(connection, id)).toHaveLength(0);

  // Closing without enrolling needs a reason; a refused change leaves no row.
  expect(
    (
      await post(boss.session, '/lienHe/doiTrangThai', {
        id,
        trangThai: 'khong_chot',
      })
    ).status,
  ).toBe(400);
  expect(await history(connection, id)).toHaveLength(0);

  expect(
    (
      await post(boss.session, '/lienHe/doiTrangThai', {
        id,
        trangThai: 'khong_chot',
        lyDoKhongChot: 'hoc_phi',
      })
    ).status,
  ).toBe(200);
  const rows = await history(connection, id);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    coSoId: ids.coSoA,
    tuTrangThai: 'moi',
    denTrangThai: 'khong_chot',
    lyDoKhongChot: 'hoc_phi',
    nguon: 'giao_dien',
    nguoiThucHienId: boss.id,
  });
});

test('a first outgoing talk moves a new contact on and leaves a history row from the care log', async ({
  testApp,
  connection,
}) => {
  const { boss, ids, contact } = await setup(testApp, connection);
  const id = await contact(ids.coSoA, 'Phụ huynh Mẫu A');
  const logged = await post(boss.session, '/tuongTac/ghi', {
    lienHeId: id,
    kenh: 'goi',
    chieu: 'di',
    ketQua: 'lien_lac_duoc',
    noiDung: 'Đã trao đổi về lịch học.',
  });
  expect(logged.status).toBe(201);
  const rows = await history(connection, id);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    tuTrangThai: 'moi',
    denTrangThai: 'dang_cham_soc',
    nguon: 'cham_soc',
  });
});

test('the timeline merges the sources, by the rights of the caller', async ({
  testApp,
  request,
  connection,
}) => {
  const { boss, hlvA, managerA, accountant, ids, contact } = await setup(
    testApp,
    connection,
  );
  const inA = await contact(ids.coSoA, 'Phụ huynh Mẫu A');
  const inB = await contact(ids.coSoB, 'Phụ huynh Mẫu B');

  expect(
    (
      await post(boss.session, '/tuongTac/ghi', {
        lienHeId: inA,
        kenh: 'zalo',
        chieu: 'di',
        ketQua: 'lien_lac_duoc',
        noiDung: 'Gửi lịch học thử.',
      })
    ).status,
  ).toBe(201);
  expect(
    (
      await post(boss.session, '/viec/tao', {
        noiDung: 'Gọi lại hẹn học thử',
        lienHeId: inA,
      })
    ).status,
  ).toBe(201);
  await connection.query
    .insertInto('eduHocThu')
    .values({
      lienHeId: inA,
      hocVienId: ids.hocVienA,
      lopId: ids.lopA,
      coSoId: ids.coSoA,
      ngay: '2026-12-20',
      gio: '17:00',
      trangThai: 'da_hen',
      nguoiTaoId: boss.id,
      createdAt: new Date(),
    })
    .execute();

  const anonymous = await request('/lienHe/dongThoiGian', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost' },
    body: JSON.stringify({ lienHeId: inA }),
  });
  expect(anonymous.status).toBe(401);

  const answer = (await (
    await post(boss.session, '/lienHe/dongThoiGian', { lienHeId: inA })
  ).json()) as Timeline;
  expect(answer.data.dem).toEqual({
    tao: 1,
    cham_soc: 1,
    hoc_thu: 1,
    viec: 1,
    trang_thai: 1,
  });
  // The newest day first: the lesson of the 20th, then the 1st with its several events.
  expect(answer.data.rows[0]?.loai).toBe('hoc_thu');
  expect(JSON.stringify(answer)).not.toContain('0900000001');

  const onlyCare = (await (
    await post(boss.session, '/lienHe/dongThoiGian', {
      lienHeId: inA,
      loai: 'cham_soc',
    })
  ).json()) as Timeline;
  expect(onlyCare.data.rows.map((row) => row.loai)).toEqual(['cham_soc']);
  expect(onlyCare.data.dem.viec).toBe(1);

  // The manager of A reads the contact of A only; B is "not found", exactly as one that does not exist.
  expect(
    (await post(managerA.session, '/lienHe/dongThoiGian', { lienHeId: inA }))
      .status,
  ).toBe(200);
  for (const lienHeId of [inB, 999999]) {
    const refused = await post(managerA.session, '/lienHe/dongThoiGian', {
      lienHeId,
    });
    expect(refused.status).toBe(404);
  }
  // A coach and an accountant hold nothing of the admissions.
  for (const person of [hlvA, accountant]) {
    expect(
      (await post(person.session, '/lienHe/dongThoiGian', { lienHeId: inA }))
        .status,
    ).toBe(403);
  }
});

test('deleting a contact, or the purge, removes its history rows', async ({
  testApp,
  connection,
}) => {
  const { boss, ids, contact } = await setup(testApp, connection);
  const first = await contact(ids.coSoA, 'Phụ huynh Mẫu A');
  const old = await contact(ids.coSoA, 'Phụ huynh Mẫu Cũ');
  await connection.query
    .updateTable('eduLienHe')
    .set({ ngayTao: '2020-01-01' })
    .where('id', '=', old)
    .execute();
  for (const id of [first, old]) {
    expect(
      (
        await post(boss.session, '/lienHe/doiTrangThai', {
          id,
          trangThai: 'dang_cham_soc',
        })
      ).status,
    ).toBe(200);
  }
  expect((await post(boss.session, '/lienHe/xoa', { id: first })).status).toBe(
    200,
  );
  expect((await post(boss.session, '/lienHe/donQuaHan', {})).status).toBe(200);
  expect(
    await connection.query.selectFrom('eduLienHeLichSu').select('id').execute(),
  ).toHaveLength(0);
});
