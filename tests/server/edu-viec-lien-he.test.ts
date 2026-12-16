import { expect } from 'vitest';

import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// A task about an admissions contact (M13, G1). Every name is made up.

interface Row {
  id: number;
  lienHeId: number | null;
  tenLienHe: string | null;
}

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0] & {
    query: any;
  },
) {
  const admin = await adminSession(testApp);
  const boss = await userWithRole(testApp, admin, 'vl-qt', 'edu_quan_tri');
  const hlvA = await userWithRole(testApp, admin, 'vl-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'vl-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'vl-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const contact = async (coSoId: number, name: string, phone: string) => {
    await connection.query
      .insertInto('eduLienHe')
      .values({
        hoTen: name,
        soDienThoai: phone,
        coSoId,
        trangThai: 'moi',
        ngayTao: '2026-12-10',
      })
      .execute();
    const row = await connection.query
      .selectFrom('eduLienHe')
      .select('id')
      .where('soDienThoai', '=', phone)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  const contactA = await contact(ids.coSoA, 'Phụ huynh Mẫu A', '0900000021');
  const contactB = await contact(ids.coSoB, 'Phụ huynh Mẫu B', '0900000022');
  return { boss, hlvA, hlvB, managerA, ids, contactA, contactB };
}

type Session = Awaited<ReturnType<typeof userWithRole>>['session'];

const list = async (session: Session, body: object = {}) => {
  const response = await post(session, '/viec/danhSach', body);
  expect(response.status).toBe(200);
  return ((await response.json()) as { data: { rows: Row[]; tong: number } })
    .data;
};

test('a task is made about a contact the caller sees, and listed with the contact name', async ({
  testApp,
  connection,
}) => {
  const { boss, managerA, contactA, contactB } = await setup(
    testApp,
    connection,
  );

  const made = await post(managerA.session, '/viec/tao', {
    noiDung: 'Gọi lại hẹn học thử',
    lienHeId: contactA,
  });
  expect(made.status).toBe(201);
  const id = ((await made.json()) as { data: { id: number } }).data.id;

  const mine = await list(managerA.session);
  expect(mine.rows).toEqual([
    expect.objectContaining({
      id,
      lienHeId: contactA,
      tenLienHe: 'Phụ huynh Mẫu A',
    }),
  ]);
  // The list of one contact keeps only its tasks.
  expect((await list(managerA.session, { lienHeId: contactA })).tong).toBe(1);
  expect((await list(managerA.session, { lienHeId: contactB })).tong).toBe(0);

  // A contact of another branch is "not found" for the manager of branch A: no hint that it exists.
  const outside = await post(managerA.session, '/viec/tao', {
    noiDung: 'Gọi nhà ở cơ sở khác',
    lienHeId: contactB,
  });
  expect(outside.status).toBe(404);
  expect(await outside.json()).toMatchObject({
    error: { reason: 'EDU_CONTACT_NOT_FOUND' },
  });
  // A contact that does not exist is "not found" too.
  expect(
    (
      await post(boss.session, '/viec/tao', {
        noiDung: 'Không có',
        lienHeId: contactB + 1000,
      })
    ).status,
  ).toBe(404);
  // The administrator sees both branches.
  expect(
    (
      await post(boss.session, '/viec/tao', {
        noiDung: 'Việc ở cơ sở B',
        lienHeId: contactB,
      })
    ).status,
  ).toBe(201);
});

test('a coach holds no admissions right, so cannot link a task and never reads a contact name', async ({
  testApp,
  connection,
}) => {
  const { boss, hlvA, contactA } = await setup(testApp, connection);

  const refused = await post(hlvA.session, '/viec/tao', {
    noiDung: 'Việc về một liên hệ',
    lienHeId: contactA,
  });
  expect(refused.status).toBe(403);

  // A task given to a coach about a contact is listed to them with no contact: neither id nor name.
  const given = await post(boss.session, '/viec/tao', {
    noiDung: 'Hỏi giúp phụ huynh',
    lienHeId: contactA,
    nguoiDuocGiaoId: hlvA.id,
  });
  expect(given.status).toBe(201);
  const rows = (await list(hlvA.session)).rows;
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ lienHeId: null, tenLienHe: null });
  expect(JSON.stringify(rows)).not.toContain('Phụ huynh Mẫu A');
});

test('a signed-out caller and an account with no NocoEdu set are refused', async ({
  testApp,
  connection,
}) => {
  const { contactA } = await setup(testApp, connection);
  const anonymous = await testApp.request('/viec/tao', {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ noiDung: 'Không đăng nhập', lienHeId: contactA }),
  });
  expect(anonymous.status).toBe(401);

  const admin = await adminSession(testApp);
  const api = await userWithRole(testApp, admin, 'vl-api', 'edu_api_doc');
  expect(
    (
      await post(api.session, '/viec/tao', {
        noiDung: 'Không được',
        lienHeId: contactA,
      })
    ).status,
  ).toBe(403);
});

test('deleting a contact leaves its tasks, which forget the contact', async ({
  testApp,
  connection,
}) => {
  const { boss, managerA, contactA } = await setup(testApp, connection);
  const made = await post(managerA.session, '/viec/tao', {
    noiDung: 'Gọi lại sau Tết',
    lienHeId: contactA,
  });
  const id = ((await made.json()) as { data: { id: number } }).data.id;

  expect(
    (await post(managerA.session, '/lienHe/xoa', { id: contactA })).status,
  ).toBe(200);
  const after = await list(boss.session);
  expect(after.rows).toEqual([
    expect.objectContaining({ id, lienHeId: null, tenLienHe: null }),
  ]);
});

test('purging old contacts leaves their tasks too', async ({
  testApp,
  connection,
}) => {
  const { boss, contactA } = await setup(testApp, connection);
  // The contact is older than a year, so the purge deletes it.
  await connection.query
    .updateTable('eduLienHe')
    .set({ ngayTao: '2020-01-01' })
    .where('id', '=', contactA)
    .execute();
  const made = await post(boss.session, '/viec/tao', {
    noiDung: 'Việc của liên hệ cũ',
    lienHeId: contactA,
  });
  const id = ((await made.json()) as { data: { id: number } }).data.id;

  const purged = await post(boss.session, '/lienHe/donQuaHan', {});
  expect(purged.status).toBe(200);
  const row = await connection.query
    .selectFrom('eduViec')
    .select(['id', 'lienHeId'])
    .where('id', '=', id)
    .executeTakeFirstOrThrow();
  expect(row.lienHeId).toBeNull();
});
