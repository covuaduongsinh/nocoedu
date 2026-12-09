import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const LIST = '/bangGia/danhSach';
const CURRENT = '/bangGia/hienHanh';
const NEW_PRICE = '/bangGia/taoMoi';
const STOP = '/bangGia/ngung';
const SELL = '/goiHoc/taoMoi';

type Q = Parameters<typeof seedSchool>[0];

const json = async <T = Record<string, any>>(response: Response): Promise<T> =>
  (await response.json()) as T;
const bodyText = async (response: Response): Promise<string> =>
  JSON.stringify(await response.json());

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Q,
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'bg-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'bg-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'bg-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'bg-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  // Back to the three standard prices of the seed, whatever an earlier case added.
  await connection.query
    .deleteFrom('eduBangGia')
    .where('tuNgay', '>', '2026-01-01')
    .execute();
  return { admin, hlvA, managerA, keToan, ids };
}

const today = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
    new Date(),
  );

const packageRow = (connection: Q, id: number) =>
  connection.query
    .selectFrom('eduGoiHoc')
    .select([
      'soBuoi',
      'donGia',
      'thanhTien',
      'bangGiaId',
      'tienSach',
      'qua',
      'giaTriQua',
      'giaTriSachMien',
      'giaNgoaiBang',
      'lyDoGiaNgoai',
    ])
    .where('id', '=', id)
    .executeTakeFirstOrThrow();

test('the seed holds the three standard packages with their gifts and waived books', async ({
  testApp,
  connection,
}) => {
  const { admin } = await setup(testApp, connection);
  const body = await json(await post(admin, CURRENT, {}));
  const list = body.data.bangGia as Record<string, unknown>[];
  expect(list.map((p) => p.soBuoi)).toEqual([10, 20, 40]);
  expect(list[0]).toMatchObject({
    hocPhi: 1_500_000,
    tienSach: 200_000,
    qua: null,
  });
  expect(list[1]).toMatchObject({
    hocPhi: 3_000_000,
    tienSach: 200_000,
    qua: 'Bộ cờ',
    giaTriQua: 200_000,
  });
  expect(list[2]).toMatchObject({
    hocPhi: 5_500_000,
    tienSach: 0,
    giaTriSachMien: 300_000,
    qua: 'Bộ domino',
    giaTriQua: 100_000,
    soNgayHanNop: 7,
  });
});

test('a package is priced by the server from the list and keeps a snapshot; the typed price is ignored', async ({
  testApp,
  connection,
}) => {
  const { admin, keToan, ids } = await setup(testApp, connection);
  // The cashier types 1 dong per session; the list says 150.000.
  const cheap = await post(keToan.session, SELL, {
    hocVienId: ids.hocVienA,
    soBuoi: 10,
    donGia: 1,
  });
  expect(cheap.status).toBe(201);
  const cheapId = (await json(cheap)).data.id as number;
  expect(await packageRow(connection, cheapId)).toMatchObject({
    donGia: 150_000,
    thanhTien: 1_500_000,
    tienSach: 200_000,
    giaNgoaiBang: false,
  });
  const forty = await post(admin, SELL, {
    hocVienId: ids.hocVienA,
    soBuoi: 40,
    donGia: 999,
  });
  expect(forty.status).toBe(201);
  expect(
    await packageRow(connection, (await json(forty)).data.id),
  ).toMatchObject({
    donGia: 137_500,
    thanhTien: 5_500_000,
    tienSach: 0,
    giaTriSachMien: 300_000,
    qua: 'Bộ domino',
    giaTriQua: 100_000,
  });
});

test('a new price from a day applies to later packages and leaves the sold ones as they were', async ({
  testApp,
  connection,
}) => {
  const { admin, keToan, ids } = await setup(testApp, connection);
  const before = await post(keToan.session, SELL, {
    hocVienId: ids.hocVienA,
    soBuoi: 20,
  });
  const beforeId = (await json(before)).data.id as number;

  // The administrator sets 3.400.000 for 20 sessions from today.
  const set = await post(admin, NEW_PRICE, {
    soBuoi: 20,
    hocPhi: 3_400_000,
    tienSach: 250_000,
    qua: 'Bộ cờ lớn',
    giaTriQua: 300_000,
    tuNgay: today(),
  });
  expect(set.status).toBe(201);
  const after = await post(keToan.session, SELL, {
    hocVienId: ids.hocVienA,
    soBuoi: 20,
  });
  expect(
    await packageRow(connection, (await json(after)).data.id),
  ).toMatchObject({
    donGia: 170_000,
    thanhTien: 3_400_000,
    tienSach: 250_000,
    qua: 'Bộ cờ lớn',
  });
  // The package sold before kept its price, even after the list changed.
  expect(await packageRow(connection, beforeId)).toMatchObject({
    donGia: 150_000,
    thanhTien: 3_000_000,
    tienSach: 200_000,
  });
  // A sale dated before the new price still gets the old one.
  const old = await post(keToan.session, SELL, {
    hocVienId: ids.hocVienA,
    soBuoi: 20,
    ngayMua: '2026-06-01',
  });
  expect(await packageRow(connection, (await json(old)).data.id)).toMatchObject(
    {
      thanhTien: 3_000_000,
    },
  );
  // The list says which version is in force.
  const list = await json(await post(admin, LIST, {}));
  const twenty = list.data.bangGia.filter(
    (row: { soBuoi: number }) => row.soBuoi === 20,
  );
  expect(twenty.map((row: { hienHanh: boolean }) => row.hienHanh)).toEqual([
    true,
    false,
  ]);
});

test('a package outside the list is sold only by the administrator, with a unit price and a reason', async ({
  testApp,
  connection,
}) => {
  const { admin, keToan, managerA, ids } = await setup(testApp, connection);
  const body = { hocVienId: ids.hocVienA, soBuoi: 5, donGia: 100_000 };
  expect((await post(keToan.session, SELL, body)).status).toBe(403);
  expect((await post(managerA.session, SELL, body)).status).toBe(403);
  // The administrator needs a reason and a price.
  expect((await post(admin, SELL, body)).status).toBe(400);
  expect((await post(admin, SELL, { ...body, lyDo: 'ab' })).status).toBe(400);
  expect(
    (await post(admin, SELL, { ...body, donGia: undefined, lyDo: 'Học bổng' }))
      .status,
  ).toBe(400);
  const sold = await post(admin, SELL, { ...body, lyDo: 'Học bổng toàn phần' });
  expect(sold.status).toBe(201);
  expect(
    await packageRow(connection, (await json(sold)).data.id),
  ).toMatchObject({
    soBuoi: 5,
    donGia: 100_000,
    thanhTien: 500_000,
    bangGiaId: null,
    giaNgoaiBang: true,
    lyDoGiaNgoai: 'Học bổng toàn phần',
  });
});

test('a price is validated: a whole unit price, not in the past, one per package and day, stopped only before it starts', async ({
  testApp,
  connection,
}) => {
  const { admin } = await setup(testApp, connection);
  const good = {
    soBuoi: 30,
    hocPhi: 4_200_000,
    tienSach: 200_000,
    tuNgay: '2099-01-01',
  };
  expect(
    (await post(admin, NEW_PRICE, { ...good, hocPhi: 4_200_001 })).status,
  ).toBe(400);
  expect(
    (await post(admin, NEW_PRICE, { ...good, tuNgay: '2020-01-01' })).status,
  ).toBe(400);
  const made = await post(admin, NEW_PRICE, good);
  expect(made.status).toBe(201);
  const id = (await json(made)).data.id as number;
  const again = await post(admin, NEW_PRICE, good);
  expect(again.status).toBe(409);
  expect(await bodyText(again)).toContain('EDU_PRICE_EXISTS');

  // A price that has not started can be stopped once; one that started cannot.
  expect((await post(admin, STOP, { id })).status).toBe(200);
  expect((await post(admin, STOP, { id })).status).toBe(400);
  const seeded = await connection.query
    .selectFrom('eduBangGia')
    .select('id')
    .where('soBuoi', '=', 10)
    .executeTakeFirstOrThrow();
  expect((await post(admin, STOP, { id: Number(seeded.id) })).status).toBe(400);
  expect((await post(admin, STOP, { id: 9_999_999 })).status).toBe(404);
});

test('who may read and who may change the list; every route answers 401 without a session', async ({
  testApp,
  connection,
  request,
}) => {
  const { keToan, managerA, hlvA } = await setup(testApp, connection);
  for (const session of [keToan.session, managerA.session]) {
    expect((await post(session, LIST, {})).status).toBe(200);
    expect((await post(session, CURRENT, {})).status).toBe(200);
    expect(
      (
        await post(session, NEW_PRICE, {
          soBuoi: 12,
          hocPhi: 1_800_000,
          tuNgay: '2099-01-01',
        })
      ).status,
    ).toBe(403);
    expect((await post(session, STOP, { id: 1 })).status).toBe(403);
  }
  // A coach never sees prices.
  expect((await post(hlvA.session, LIST, {})).status).toBe(403);
  expect((await post(hlvA.session, CURRENT, {})).status).toBe(403);
  for (const path of [LIST, CURRENT, NEW_PRICE, STOP]) {
    const response = await request(path, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
      },
      body: '{}',
    });
    expect([path, response.status]).toEqual([path, 401]);
  }
});
