import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// A task about an admissions contact (G1, M13). Every name and phone is made up.

interface Row {
  id: number;
  coSoId: number | null;
  lienHeId: number | null;
  tenLienHe: string | null;
}
interface ListBody {
  data: { rows: Row[]; tong: number };
}

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const boss = await userWithRole(testApp, admin, 'vlh-qt', 'edu_quan_tri');
  const hlvA = await userWithRole(testApp, admin, 'vlh-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'vlh-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'vlh-ql-a',
    'edu_quan_ly_co_so',
  );
  const accountant = await userWithRole(
    testApp,
    admin,
    'vlh-kt',
    'edu_ke_toan',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const contact = async (
    coSoId: number,
    hoTen: string,
    ngayTao = '2026-12-01',
  ) => {
    await connection.query
      .insertInto('eduLienHe')
      .values({
        hoTen,
        soDienThoai: '0900000001',
        coSoId,
        trangThai: 'moi',
        ngayTao,
      })
      .execute();
    const row = await connection.query
      .selectFrom('eduLienHe')
      .select('id')
      .where('hoTen', '=', hoTen)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  return { boss, hlvA, hlvB, managerA, accountant, ids, contact };
}

type Session = Awaited<ReturnType<typeof userWithRole>>['session'];

const create = async (session: Session, body: object) =>
  post(session, '/viec/tao', body);
const list = async (session: Session, body: object = {}): Promise<Row[]> => {
  const response = await post(session, '/viec/danhSach', {
    loc: 'tat_ca',
    ...body,
  });
  expect(response.status).toBe(200);
  return ((await response.json()) as ListBody).data.rows;
};

test('a task about a contact takes the branch of the contact and refuses a contact out of reach', async ({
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

  // Not signed in.
  const anonymous = await request('/viec/tao', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost' },
    body: JSON.stringify({ noiDung: 'Gọi lại', lienHeId: inA }),
  });
  expect(anonymous.status).toBe(401);

  // The manager of A makes a task for a contact of A: the branch of the task is the branch of the contact.
  const made = await create(managerA.session, {
    noiDung: 'Gọi lại hẹn học thử',
    lienHeId: inA,
  });
  expect(made.status).toBe(201);
  const stored = await connection.query
    .selectFrom('eduViec')
    .select(['coSoId', 'lienHeId'])
    .executeTakeFirstOrThrow();
  expect(stored).toMatchObject({ coSoId: ids.coSoA, lienHeId: inA });

  // A contact of B is "not found" for the manager of A, as is one that does not exist.
  for (const lienHeId of [inB, 999999]) {
    const refused = await create(managerA.session, {
      noiDung: 'Gọi nhà khác',
      lienHeId,
    });
    expect(refused.status).toBe(404);
    expect(await refused.json()).toMatchObject({
      error: { reason: 'EDU_CONTACT_NOT_FOUND' },
    });
  }

  // A coach and an accountant hold the to-do list but not the admissions: a contact is refused (403).
  for (const person of [hlvA, accountant]) {
    expect(
      (await create(person.session, { noiDung: 'Gọi', lienHeId: inA })).status,
    ).toBe(403);
  }

  // A branch that is not the branch of the contact is refused; the administrator may name the right one.
  const mismatch = await create(boss.session, {
    noiDung: 'Gọi',
    lienHeId: inB,
    coSoId: ids.coSoA,
  });
  expect(mismatch.status).toBe(400);
  expect(await mismatch.json()).toMatchObject({
    error: { reason: 'EDU_TASK_BRANCH_MISMATCH' },
  });
  expect(
    (
      await create(boss.session, {
        noiDung: 'Gọi nhà B',
        lienHeId: inB,
        coSoId: ids.coSoB,
      })
    ).status,
  ).toBe(201);
});

test('the list shows the name of a contact only to who sees the contact, and filters by contact', async ({
  testApp,
  connection,
}) => {
  const { boss, hlvA, managerA, ids, contact } = await setup(
    testApp,
    connection,
  );
  const inA = await contact(ids.coSoA, 'Phụ huynh Mẫu A');
  const inB = await contact(ids.coSoB, 'Phụ huynh Mẫu B');
  const forA = await create(boss.session, {
    noiDung: 'Việc nhà A',
    lienHeId: inA,
    nguoiDuocGiaoId: hlvA.id,
  });
  expect(forA.status).toBe(201);
  expect(
    (await create(boss.session, { noiDung: 'Việc nhà B', lienHeId: inB }))
      .status,
  ).toBe(201);
  expect(
    (await create(boss.session, { noiDung: 'Việc không gắn liên hệ' })).status,
  ).toBe(201);

  // The administrator sees the three tasks and both names; the filter keeps one contact's tasks.
  const all = await list(boss.session);
  expect(all).toHaveLength(3);
  expect(all.map((row) => row.tenLienHe).filter(Boolean)).toEqual(
    expect.arrayContaining(['Phụ huynh Mẫu A', 'Phụ huynh Mẫu B']),
  );
  const onlyA = await list(boss.session, { lienHeId: inA });
  expect(onlyA).toHaveLength(1);
  expect(onlyA[0]).toMatchObject({
    lienHeId: inA,
    tenLienHe: 'Phụ huynh Mẫu A',
  });

  // The coach it was given to still sees the task, but neither the name nor the id of the contact.
  const mine = await list(hlvA.session);
  expect(mine).toHaveLength(1);
  expect(mine[0]).toMatchObject({ lienHeId: null, tenLienHe: null });
  // …and a filter by a contact they do not see matches nothing.
  expect(await list(hlvA.session, { lienHeId: inA })).toHaveLength(0);

  // The manager of A sees the tasks of their branch, with the name of the contact of A only.
  const manager = await list(managerA.session);
  expect(manager.map((row) => row.coSoId)).not.toContain(ids.coSoB);
  expect(manager.every((row) => row.tenLienHe !== 'Phụ huynh Mẫu B')).toBe(
    true,
  );
  expect(await list(managerA.session, { lienHeId: inB })).toHaveLength(0);
});

test('deleting a contact, or the retention purge, keeps its tasks and clears the link', async ({
  testApp,
  connection,
}) => {
  const { boss, ids, contact } = await setup(testApp, connection);
  const first = await contact(ids.coSoA, 'Phụ huynh Mẫu A');
  const old = await contact(ids.coSoA, 'Phụ huynh Mẫu Cũ', '2020-01-01');
  for (const lienHeId of [first, old]) {
    expect(
      (await create(boss.session, { noiDung: `Việc ${lienHeId}`, lienHeId }))
        .status,
    ).toBe(201);
  }

  expect((await post(boss.session, '/lienHe/xoa', { id: first })).status).toBe(
    200,
  );
  expect((await post(boss.session, '/lienHe/donQuaHan', {})).status).toBe(200);

  const rows = await connection.query
    .selectFrom('eduViec')
    .select(['noiDung', 'lienHeId'])
    .execute();
  expect(rows).toHaveLength(2);
  expect(rows.every((row) => row.lienHeId === null)).toBe(true);
  expect(
    await connection.query.selectFrom('eduLienHe').select('id').execute(),
  ).toHaveLength(0);
});
