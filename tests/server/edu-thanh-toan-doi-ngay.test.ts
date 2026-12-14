import { afterEach, beforeEach, expect, vi } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const PAY = '/thanhToan/ghiNhan';
const VOID = '/thanhToan/huy';
const SELL = '/goiHoc/taoMoi';
const CHANGE = '/thanhToan/doiNgay';
const HISTORY = '/thanhToan/lichSuDoiNgay';

// Money is dated in January 2027, and a day in the future is refused.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-20T03:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

type Q = Parameters<typeof seedSchool>[0];
type Session = Awaited<ReturnType<typeof adminSession>>;

const json = async <T = Record<string, any>>(response: Response): Promise<T> =>
  (await response.json()) as T;

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Q,
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'dn-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'dn-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'dn-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'dn-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  await connection.query.deleteFrom('eduBoDem').allowAllRows().execute();
  return { admin, hlvA, managerA, keToan, ids };
}

async function newPayment(
  admin: Session,
  hocVienId: number,
  ngay = '2027-01-19',
): Promise<number> {
  const sold = await post(admin, SELL, { hocVienId, soBuoi: 10 });
  expect(sold.status).toBe(201);
  const goiHocId = (await json(sold)).data.id as number;
  const paid = await post(admin, PAY, {
    goiHocId,
    soTien: 500_000,
    hinhThuc: 'chuyen_khoan',
    ngay,
  });
  expect(paid.status).toBe(201);
  return (await json(paid)).data.id as number;
}

const dayOf = async (connection: Q, id: number): Promise<string> =>
  String(
    (
      await connection.query
        .selectFrom('eduThanhToan')
        .select('ngay')
        .where('id', '=', id)
        .executeTakeFirstOrThrow()
    ).ngay,
  );

const historyRows = (connection: Q, id: number) =>
  connection.query
    .selectFrom('eduThanhToanDoiNgay')
    .selectAll()
    .where('thanhToanId', '=', id)
    .orderBy('id')
    .execute();

test('the administrator corrects the day, and the correction is recorded with who did it', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const id = await newPayment(admin, ids.hocVienA, '2027-01-19');

  const changed = await post(admin, CHANGE, { id, ngay: '2027-01-15' });
  expect(changed.status).toBe(200);
  expect((await json(changed)).data).toMatchObject({
    id,
    ngay: '2027-01-15',
    ngayCu: '2027-01-19',
    daDoi: true,
  });
  expect(await dayOf(connection, id)).toBe('2027-01-15');

  const rows = await historyRows(connection, id);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    ngayCu: '2027-01-19',
    ngayMoi: '2027-01-15',
  });
  expect(rows[0].nguoiThucHienId).toBe(admin.user.id);

  // A second correction is appended, never overwritten; the list is newest first.
  expect((await post(admin, CHANGE, { id, ngay: '2027-01-12' })).status).toBe(
    200,
  );
  const listed = await json(await post(admin, HISTORY, { id }));
  expect(
    listed.data.map((row: { ngayCu: string; ngayMoi: string }) => [
      row.ngayCu,
      row.ngayMoi,
    ]),
  ).toEqual([
    ['2027-01-15', '2027-01-12'],
    ['2027-01-19', '2027-01-15'],
  ]);
  expect(listed.data[0].nguoiThucHien).toBeTruthy();
});

const buyDayOf = async (connection: Q, goiHocId: number): Promise<string> =>
  String(
    (
      await connection.query
        .selectFrom('eduGoiHoc')
        .select('ngayMua')
        .where('id', '=', goiHocId)
        .executeTakeFirstOrThrow()
    ).ngayMua,
  );

test('the package follows the payment when its buying day was the payment day, and not otherwise', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);

  // Sold and paid on the same day: the buying day follows the correction, and the history says so.
  const sold = await post(admin, SELL, {
    hocVienId: ids.hocVienA,
    soBuoi: 10,
    ngayMua: '2027-01-19',
  });
  const goiHocId = (await json(sold)).data.id as number;
  const paid = await post(admin, PAY, {
    goiHocId,
    soTien: 500_000,
    hinhThuc: 'chuyen_khoan',
    ngay: '2027-01-19',
  });
  const id = (await json(paid)).data.id as number;
  const changed = await post(admin, CHANGE, { id, ngay: '2027-01-10' });
  expect(changed.status).toBe(200);
  expect((await json(changed)).data.ngayMuaMoi).toBe('2027-01-10');
  expect(await buyDayOf(connection, goiHocId)).toBe('2027-01-10');
  const rows = await historyRows(connection, id);
  expect(rows[0]).toMatchObject({
    goiHocId,
    ngayMuaCu: '2027-01-19',
    ngayMuaMoi: '2027-01-10',
  });

  // A package bought on another day than it was paid is left alone.
  const other = await post(admin, SELL, {
    hocVienId: ids.hocVienA,
    soBuoi: 10,
    ngayMua: '2027-01-20',
  });
  const otherId = (await json(other)).data.id as number;
  const otherPay = (
    await json(
      await post(admin, PAY, {
        goiHocId: otherId,
        soTien: 500_000,
        hinhThuc: 'chuyen_khoan',
        ngay: '2027-01-19',
      }),
    )
  ).data.id as number;
  const kept = await post(admin, CHANGE, { id: otherPay, ngay: '2027-01-05' });
  expect(kept.status).toBe(200);
  expect((await json(kept)).data.ngayMuaMoi).toBeNull();
  expect(await buyDayOf(connection, otherId)).toBe('2027-01-20');
});

test('the same day again writes nothing', async ({ testApp, connection }) => {
  const { admin, ids } = await setup(testApp, connection);
  const id = await newPayment(admin, ids.hocVienA, '2027-01-19');
  const again = await post(admin, CHANGE, { id, ngay: '2027-01-19' });
  expect(again.status).toBe(200);
  expect((await json(again)).data.daDoi).toBe(false);
  expect(await historyRows(connection, id)).toHaveLength(0);
});

test('the accountant may correct a day far back, and a closed seven-day window does not stop anybody', async ({
  testApp,
  connection,
}) => {
  const { admin, keToan, ids } = await setup(testApp, connection);
  const id = await newPayment(admin, ids.hocVienA, '2027-01-19');
  // Sixty days back: a new payment of an accountant could not be dated so far back, a correction can.
  const changed = await post(keToan.session, CHANGE, {
    id,
    ngay: '2026-11-21',
  });
  expect(changed.status).toBe(200);
  expect(await dayOf(connection, id)).toBe('2026-11-21');
  expect((await post(keToan.session, HISTORY, { id })).status).toBe(200);
});

test('a branch manager and a coach are refused', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, hlvA, ids } = await setup(testApp, connection);
  const id = await newPayment(admin, ids.hocVienA, '2027-01-19');
  for (const who of [managerA.session, hlvA.session]) {
    expect((await post(who, CHANGE, { id, ngay: '2027-01-10' })).status).toBe(
      403,
    );
    expect((await post(who, HISTORY, { id })).status).toBe(403);
  }
  expect(await dayOf(connection, id)).toBe('2027-01-19');
  expect(await historyRows(connection, id)).toHaveLength(0);
});

test('a day in the future, an impossible day, a voided payment and an unknown payment are refused', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const id = await newPayment(admin, ids.hocVienA, '2027-01-19');

  const future = await post(admin, CHANGE, { id, ngay: '2027-01-21' });
  expect(future.status).toBe(400);
  expect(JSON.stringify(await future.json())).toContain(
    'EDU_RECEIVED_IN_FUTURE',
  );

  const impossible = await post(admin, CHANGE, { id, ngay: '2027-02-30' });
  expect(impossible.status).toBe(400);
  expect(JSON.stringify(await impossible.json())).toContain('EDU_INVALID_DAY');

  expect(
    (await post(admin, CHANGE, { id: 999_999, ngay: '2027-01-10' })).status,
  ).toBe(404);

  expect((await post(admin, VOID, { id, lyDo: 'Ghi nhầm' })).status).toBe(200);
  const voided = await post(admin, CHANGE, { id, ngay: '2027-01-10' });
  expect(voided.status).toBe(400);
  expect(JSON.stringify(await voided.json())).toContain('EDU_PAYMENT_VOIDED');
  expect(await dayOf(connection, id)).toBe('2027-01-19');
});
