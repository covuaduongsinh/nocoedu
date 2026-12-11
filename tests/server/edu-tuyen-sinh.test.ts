import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// Admissions (DS-61 phase D). Every name and phone is made up.

test('admissions belong to a branch: its manager works there, nobody else sees them', async ({
  testApp,
  request,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'ts-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'ts-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'ts-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'ts-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const anonymous = await request('/lienHe/findMany', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost' },
    body: '{}',
  });
  expect(anonymous.status).toBe(401);

  const values = (coSoId: number, extra: object = {}) => ({
    values: {
      hoTen: 'Phụ huynh Mẫu',
      soDienThoai: '0900000001',
      coSoId,
      trangThai: 'moi',
      ngayTao: '2026-05-01',
      ...extra,
    },
  });

  // The manager of A creates a contact in A, never in B.
  const created = await post(
    managerA.session,
    '/lienHe/createOne',
    values(ids.coSoA),
  );
  expect([200, 201]).toContain(created.status);
  const elsewhere = await post(
    managerA.session,
    '/lienHe/createOne',
    values(ids.coSoB),
  );
  expect(elsewhere.status).toBe(403);
  // The administrator creates one in B.
  expect([200, 201]).toContain(
    (await post(admin, '/lienHe/createOne', values(ids.coSoB))).status,
  );

  // A status outside the list, a phone that is not a phone and a bad day are refused.
  for (const extra of [
    { trangThai: 'la' },
    { soDienThoai: 'abc' },
    { ngayNhac: '10/05/2026' },
  ]) {
    const bad = await post(
      managerA.session,
      '/lienHe/createOne',
      values(ids.coSoA, extra),
    );
    expect(bad.status).toBe(400);
  }

  // Coaches and accountants hold nothing here; the manager sees A only; the administrator sees both.
  for (const person of [hlvA, keToan]) {
    expect((await post(person.session, '/lienHe/findMany', {})).status).toBe(
      403,
    );
    expect(
      (await post(person.session, '/lienHe/createOne', values(ids.coSoA)))
        .status,
    ).toBe(403);
  }
  const count = async (session: typeof admin) =>
    (
      (await (await post(session, '/lienHe/findMany', {})).json()) as {
        data: { id: number }[];
      }
    ).data.length;
  expect(await count(managerA.session)).toBe(1);
  expect(await count(admin)).toBe(2);

  // The manager moves a contact to "da_chot", and deletes it; the contact of B is out of reach.
  const mine = (
    (await (await post(managerA.session, '/lienHe/findMany', {})).json()) as {
      data: { id: number }[];
    }
  ).data[0];
  const edit = await post(managerA.session, '/lienHe/doiTrangThai', {
    id: mine?.id,
    trangThai: 'da_chot',
  });
  expect(edit.status).toBe(200);
  const del = await post(managerA.session, '/lienHe/xoa', {
    id: mine?.id,
  });
  expect(del.status).toBe(200);
  expect(await count(managerA.session)).toBe(0);
  expect(await count(admin)).toBe(1);

  // The retention rule: a contact made over a year ago is deleted on request, a recent one stays; a coach may not ask.
  await post(
    admin,
    '/lienHe/createOne',
    values(ids.coSoB, { ngayTao: '2020-01-01' }),
  );
  await post(admin, '/lienHe/createOne', values(ids.coSoB));
  expect((await post(hlvA.session, '/lienHe/donQuaHan', {})).status).toBe(403);
  const purged = await post(admin, '/lienHe/donQuaHan', {});
  expect(purged.status).toBe(200);
  expect(
    ((await purged.json()) as { data: { daXoa: number } }).data.daXoa,
  ).toBe(1);
  expect(await count(admin)).toBe(2);
});

test('a contact is closed with a reason, put off with a day, and closed by enrolling the child', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlv = await userWithRole(testApp, admin, 'ts2-hlv', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'ts2-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlv.id,
    hlvB: hlv.id,
    managerA: managerA.id,
  });
  const make = async (coSoId: number, soDienThoai: string): Promise<number> => {
    const response = await post(admin, '/lienHe/createOne', {
      values: {
        hoTen: 'Phụ huynh Mẫu',
        soDienThoai,
        coSoId,
        trangThai: 'moi',
        ngayTao: '2026-05-01',
      },
    });
    expect([200, 201]).toContain(response.status);
    const row = await connection.query
      .selectFrom('eduLienHe')
      .select('id')
      .where('soDienThoai', '=', soDienThoai)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  const read = (id: number) =>
    connection.query
      .selectFrom('eduLienHe')
      .select(['trangThai', 'lyDoKhongChot', 'ngayNhac', 'hocVienId'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
  const move = (session: typeof admin, body: object) =>
    post(session, '/lienHe/doiTrangThai', body);

  const lost = await make(ids.coSoA, '0900000011');
  // The generic update no longer changes the status, and no contact is born closed without a reason.
  const direct = await post(managerA.session, '/lienHe/updateOne', {
    filter: { id: lost },
    values: { trangThai: 'khong_chot' },
  });
  expect(direct.status).toBe(400);
  expect(
    (
      await post(admin, '/lienHe/createOne', {
        values: {
          hoTen: 'Phụ huynh Mẫu',
          soDienThoai: '0900000099',
          coSoId: ids.coSoA,
          trangThai: 'khong_chot',
          ngayTao: '2026-05-01',
        },
      })
    ).status,
  ).toBe(400);
  // Closing needs a reason.
  const bare = await move(managerA.session, {
    id: lost,
    trangThai: 'khong_chot',
  });
  expect(bare.status).toBe(400);
  expect(JSON.stringify(await bare.json())).toContain(
    'EDU_CONTACT_LOST_REASON_REQUIRED',
  );
  expect((await read(lost)).trangThai).toBe('moi');
  // Putting off keeps it open with a day.
  const later = await post(managerA.session, '/lienHe/updateOne', {
    filter: { id: lost },
    values: { ngayNhac: '2027-01-20' },
  });
  expect(later.status).toBe(200);
  expect(await read(lost)).toMatchObject({
    trangThai: 'moi',
    ngayNhac: '2027-01-20',
  });
  expect(
    (
      await move(managerA.session, {
        id: lost,
        trangThai: 'khong_chot',
        lyDoKhongChot: 'hoc_phi',
      })
    ).status,
  ).toBe(200);
  expect(await read(lost)).toMatchObject({
    trangThai: 'khong_chot',
    lyDoKhongChot: 'hoc_phi',
    ngayNhac: null,
  });
  // Reopening forgets the reason.
  expect(
    (
      await move(managerA.session, {
        id: lost,
        trangThai: 'dang_cham_soc',
      })
    ).status,
  ).toBe(200);
  expect(await read(lost)).toMatchObject({
    trangThai: 'dang_cham_soc',
    lyDoKhongChot: null,
  });
  // Another branch's contact is out of reach, and a coach may not ask.
  const other = await make(ids.coSoB, '0900000012');
  expect(
    (await move(managerA.session, { id: other, trangThai: 'dang_cham_soc' }))
      .status,
  ).toBe(404);
  expect(
    (await move(hlv.session, { id: lost, trangThai: 'dang_cham_soc' })).status,
  ).toBe(403);

  // Enrolling from the board closes the contact with the new child.
  const enrol = (session: typeof admin, lienHeId: number, coSoId: number) =>
    post(session, '/hocVien/taoMoi', {
      hoTen: 'Con Mẫu',
      namSinh: 2018,
      coSoId,
      lienHeId,
    });
  const refused = await enrol(managerA.session, other, ids.coSoA);
  expect(refused.status).toBe(404);
  const before = await connection.query
    .selectFrom('eduHocVien')
    .select('id')
    .execute();
  const done = await enrol(managerA.session, lost, ids.coSoA);
  expect(done.status).toBe(201);
  const student = ((await done.json()) as { data: { id: number } }).data.id;
  expect(await read(lost)).toMatchObject({
    trangThai: 'da_chot',
    ngayNhac: null,
    hocVienId: student,
  });
  // The refused attempt made no child.
  expect(
    (await connection.query.selectFrom('eduHocVien').select('id').execute())
      .length,
  ).toBe(before.length + 1);

  // The same number again is pointed out, however it is typed.
  const twice = await post(managerA.session, '/lienHe/trungSo', {
    soDienThoai: '090 000 0011',
  });
  expect(twice.status).toBe(200);
  expect(
    ((await twice.json()) as { data: { lienHe: { id: number }[] } }).data
      .lienHe,
  ).toEqual([expect.objectContaining({ id: lost })]);
  expect(
    (await post(hlv.session, '/lienHe/trungSo', { soDienThoai: '0900000011' }))
      .status,
  ).toBe(403);
});

test('a contact may name the parent who referred it, and forgets them when that parent is deleted', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlv = await userWithRole(testApp, admin, 'ts3-hlv', 'edu_hlv');
  const ids = await seedSchool(connection, {
    hlvA: hlv.id,
    hlvB: hlv.id,
    managerA: hlv.id,
  });
  await connection.query
    .insertInto('eduPhuHuynh')
    .values({
      ma: 'PH90001',
      hoTen: 'Phụ huynh Giới Thiệu',
      soDienThoai: '0900000031',
    })
    .execute();
  const parent = Number(
    (
      await connection.query
        .selectFrom('eduPhuHuynh')
        .select('id')
        .where('ma', '=', 'PH90001')
        .executeTakeFirstOrThrow()
    ).id,
  );
  const created = await post(admin, '/lienHe/createOne', {
    values: {
      hoTen: 'Phụ huynh Mẫu',
      soDienThoai: '0900000032',
      coSoId: ids.coSoA,
      trangThai: 'moi',
      ngayTao: '2026-05-01',
      gioiThieuPhuHuynhId: parent,
    },
  });
  expect([200, 201]).toContain(created.status);
  const listed = async () =>
    (
      (await (await post(admin, '/lienHe/findMany', {})).json()) as {
        data: { gioiThieuPhuHuynhId: number | null }[];
      }
    ).data.map((row) =>
      row.gioiThieuPhuHuynhId == null ? null : Number(row.gioiThieuPhuHuynhId),
    );
  expect(await listed()).toEqual([parent]);
  expect((await post(admin, '/phuHuynh/xoa', { id: parent })).status).toBe(200);
  expect(await listed()).toEqual([null]);
});
