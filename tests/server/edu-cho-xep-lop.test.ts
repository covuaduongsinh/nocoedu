import { expect } from 'vitest';

import { addToWaitingList } from '../../server/edu/cho-xep-lop.js';
import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const LIST = '/choXepLop/danhSach';
const ADD = '/choXepLop/them';
const PLACE = '/choXepLop/xepLop';

type Q = Parameters<typeof seedSchool>[0];
type Session = Awaited<ReturnType<typeof adminSession>>;

const json = async (response: Response) => (await response.json()) as any;
const text = async (response: Response) =>
  JSON.stringify(await response.json());

const withKey = (
  who: Session,
  path: string,
  body: Record<string, unknown>,
  key = `${Date.now()}.${crypto.randomUUID()}`,
) =>
  who.fetch(path, {
    method: 'POST',
    headers: { ...jsonHeaders(), 'idempotency-key': key },
    body: JSON.stringify(body),
  });

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Q,
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'cx-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'cx-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'cx-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  // The student of branch A has left; the student of branch B is paused with no class.
  await connection.query
    .updateTable('eduHocVien')
    .set({ trangThai: 'da_nghi' })
    .where('id', '=', ids.hocVienA)
    .execute();
  await connection.query
    .updateTable('eduHocVien')
    .set({ trangThai: 'tam_nghi', lopId: null })
    .where('id', '=', ids.hocVienB)
    .execute();
  return { admin, hlvA, managerA, ids };
}

test('a student put on the waiting list becomes "chờ xếp lớp" with no class, a source and a day, and shows by branch and level', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, hlvA, ids } = await setup(testApp, connection);
  // No key, a coach and a missing student are refused.
  expect(
    (
      await admin.fetch(ADD, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost',
        },
        body: JSON.stringify({ hocVienId: ids.hocVienA }),
      })
    ).status,
  ).toBe(400);
  expect(
    (await withKey(hlvA.session, ADD, { hocVienId: ids.hocVienA })).status,
  ).toBe(403);
  expect((await withKey(admin, ADD, { hocVienId: 999_999 })).status).toBe(404);

  const key = `${Date.now()}.${crypto.randomUUID()}`;
  const body = {
    hocVienId: ids.hocVienA,
    nguon: 'quay_lai_sau_nghi',
    ghiChu: 'Phụ huynh xin học lại',
  };
  const added = await withKey(admin, ADD, body, key);
  expect(added.status).toBe(201);
  expect(await json(await withKey(admin, ADD, body, key))).toEqual({
    data: (await json(added)).data,
  });
  const student = await connection.query
    .selectFrom('eduHocVien')
    .select(['trangThai', 'lopId'])
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(student).toMatchObject({ trangThai: 'cho_xep_lop', lopId: null });
  expect(
    await connection.query
      .selectFrom('eduHocVienTrangThai')
      .select(['tuTrangThai', 'denTrangThai'])
      .where('hocVienId', '=', ids.hocVienA)
      .execute(),
  ).toEqual([{ tuTrangThai: 'da_nghi', denTrangThai: 'cho_xep_lop' }]);

  // A second entry for the same student is refused.
  const twice = await withKey(admin, ADD, body);
  expect(twice.status).toBe(400);
  expect(await text(twice)).toContain('EDU_ALREADY_WAITING');

  const list = await json(await post(admin, LIST, {}));
  expect(list.data.tong).toBe(1);
  expect(list.data.rows[0]).toMatchObject({
    id: ids.hocVienA,
    nguon: 'quay_lai_sau_nghi',
    ghiChu: 'Phụ huynh xin học lại',
  });
  expect(list.data.rows[0].ngayVaoCho).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  // The filters: another branch or another level shows nothing.
  expect(
    (await json(await post(admin, LIST, { coSoId: ids.coSoB }))).data.tong,
  ).toBe(0);
  expect(
    (await json(await post(admin, LIST, { levelKey: 'khong-co' }))).data.tong,
  ).toBe(0);
  // The branch manager sees their own branch only; a coach nothing.
  expect(
    (await json(await post(managerA.session, LIST, {}))).data.rows,
  ).toHaveLength(1);
  expect((await post(hlvA.session, LIST, {})).status).toBe(403);
});

test('a student already waiting before the list existed shows with an unknown source; a student in a class cannot be added', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  await connection.query
    .updateTable('eduHocVien')
    .set({ trangThai: 'cho_xep_lop', lopId: null })
    .where('id', '=', ids.hocVienB)
    .execute();
  const list = await json(await post(admin, LIST, {}));
  expect(list.data.rows).toHaveLength(1);
  expect(list.data.rows[0]).toMatchObject({
    id: ids.hocVienB,
    nguon: null,
    ngayVaoCho: null,
  });
  // A student learning in a class is not put on the list.
  await connection.query
    .updateTable('eduHocVien')
    .set({ trangThai: 'dang_hoc', lopId: ids.lopA })
    .where('id', '=', ids.hocVienA)
    .execute();
  const refused = await withKey(admin, ADD, { hocVienId: ids.hocVienA });
  expect(refused.status).toBe(400);
  expect(await text(refused)).toContain('EDU_STUDENT_IN_CLASS');
});

test('placing a student from the list sets the class and the status through the history, within the branch, once; a lead closed in NocoCRM enters through the same function', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, ids } = await setup(testApp, connection);
  // A lead closed in NocoCRM comes in through `addToWaitingList` (the intake gate of D2-03a calls it).
  await connection.query
    .updateTable('eduHocVien')
    .set({ trangThai: 'hoc_thu', lopId: null })
    .where('id', '=', ids.hocVienA)
    .execute();
  await addToWaitingList(connection as never, {
    student: {
      id: ids.hocVienA,
      coSoId: ids.coSoA,
      lopId: null,
      trangThai: 'hoc_thu',
    },
    nguon: 'lead_chot',
    ghiChu: undefined,
    userId: 'u1',
  });
  const list = await json(await post(admin, LIST, { coSoId: ids.coSoA }));
  expect(list.data.rows[0]).toMatchObject({
    id: ids.hocVienA,
    nguon: 'lead_chot',
  });

  // A class of another branch is refused; the class of the branch is accepted.
  const other = await withKey(admin, PLACE, {
    hocVienId: ids.hocVienA,
    lopId: ids.lopB,
  });
  expect(other.status).toBe(400);
  expect(await text(other)).toContain('EDU_CLASS_OTHER_BRANCH');
  const placed = await withKey(managerA.session, PLACE, {
    hocVienId: ids.hocVienA,
    lopId: ids.lopA,
  });
  expect(placed.status).toBe(200);
  const student = await connection.query
    .selectFrom('eduHocVien')
    .select(['trangThai', 'lopId'])
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(student).toMatchObject({ trangThai: 'dang_hoc', lopId: ids.lopA });
  expect(
    await connection.query
      .selectFrom('eduHocVienTrangThai')
      .select(['tuTrangThai', 'denTrangThai'])
      .where('hocVienId', '=', ids.hocVienA)
      .orderBy('id')
      .execute(),
  ).toEqual([
    { tuTrangThai: 'hoc_thu', denTrangThai: 'cho_xep_lop' },
    { tuTrangThai: 'cho_xep_lop', denTrangThai: 'dang_hoc' },
  ]);
  const row = await connection.query
    .selectFrom('eduChoXepLop')
    .select(['trangThai', 'lopId'])
    .where('hocVienId', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(row).toEqual({ trangThai: 'da_xep', lopId: ids.lopA });
  // He is no longer on the list and cannot be placed twice.
  expect((await json(await post(admin, LIST, {}))).data.tong).toBe(0);
  const again = await withKey(admin, PLACE, {
    hocVienId: ids.hocVienA,
    lopId: ids.lopA,
  });
  expect(again.status).toBe(400);
  expect(await text(again)).toContain('EDU_NOT_WAITING');
  // Nothing here touched money.
  expect(
    await connection.query.selectFrom('eduSoQuy').select('id').execute(),
  ).toHaveLength(0);
});
