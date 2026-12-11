import { afterEach, beforeEach, expect, vi } from 'vitest';

import { nextReceiptNumber } from '../../server/edu/thanh-toan.js';
import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const PAY = '/thanhToan/ghiNhan';
const VOID = '/thanhToan/huy';
const SELL = '/goiHoc/taoMoi';
const NEW_FUND = '/soQuy/quy/taoMoi';
const FUNDS = '/soQuy/quy/danhSach';
const RECORD = '/soQuy/ghi';
const START = '2027-01-01';

// The cases date money in January 2027, and a payment may not be dated in the future.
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
const bodyText = async (response: Response): Promise<string> =>
  JSON.stringify(await response.json());

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Q,
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'bl-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'bl-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'bl-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'bl-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  // The counters only go up; every case starts from zero.
  await connection.query.deleteFrom('eduBoDem').allowAllRows().execute();
  return { admin, managerA, keToan, ids };
}

/** A 10-session package of the list: 1.500.000 dong. */
async function sellPackage(admin: Session, hocVienId: number): Promise<number> {
  const sold = await post(admin, SELL, { hocVienId, soBuoi: 10 });
  expect(sold.status).toBe(201);
  return (await json(sold)).data.id as number;
}

async function openFund(admin: Session, coSoId: number): Promise<number> {
  const response = await post(admin, NEW_FUND, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId,
    ngayBatDau: START,
    soDuDau: 0,
  });
  expect(response.status).toBe(201);
  return (await json(response)).data.id as number;
}

const pay = (admin: Session, goiHocId: number, soTien: number, ngay?: string) =>
  post(admin, PAY, { goiHocId, soTien, hinhThuc: 'tien_mat', ngay });

const balanceOf = async (admin: Session, fundId: number): Promise<number> => {
  const body = await json(await post(admin, FUNDS, {}));
  return body.data.quy.find((f: { id: number }) => f.id === fundId).soDu;
};

test('every payment gets the next receipt number, and a number is never reused', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const pack = await sellPackage(admin, ids.hocVienA);
  const first = await json(await pay(admin, pack, 500_000));
  const second = await json(await pay(admin, pack, 300_000));
  expect(first.data.soPhieu).toBe('BL-000001');
  expect(second.data.soPhieu).toBe('BL-000002');

  // Voiding does not free the number: the next payment gets the one after.
  expect(
    (await post(admin, VOID, { id: first.data.id, lyDo: 'Ghi nhầm' })).status,
  ).toBe(200);
  const third = await json(await pay(admin, pack, 100_000));
  expect(third.data.soPhieu).toBe('BL-000003');
});

test('after a restore the counter is gone but the next number is above every number already on a payment', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const pack = await sellPackage(admin, ids.hocVienA);
  await pay(admin, pack, 200_000);
  await pay(admin, pack, 200_000);
  // The counters are not part of a backup: a restore brings the payments back and the counter at zero.
  await connection.query.deleteFrom('eduBoDem').allowAllRows().execute();
  const next = await json(await pay(admin, pack, 200_000));
  expect(next.data.soPhieu).toBe('BL-000003');
});

test('two payments at once never get the same receipt number', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const pack = await sellPackage(admin, ids.hocVienA);
  const answers = await Promise.all(
    [1, 2, 3, 4].map(() => pay(admin, pack, 100_000)),
  );
  const done = answers.filter((answer) => answer.status === 201);
  expect(done.length).toBeGreaterThan(0);
  const rows = await connection.query
    .selectFrom('eduThanhToan')
    .select('soPhieu')
    .execute();
  const numbers = rows.map((row) => String(row.soPhieu));
  expect(new Set(numbers).size).toBe(numbers.length);
  expect(numbers).toHaveLength(done.length);
});

test('the counter helper starts at 1 and follows the highest number used', async ({
  testApp,
  connection,
}) => {
  await setup(testApp, connection);
  await connection.query
    .insertInto('eduBoDem')
    .values({ khoa: 'BL', giaTri: 0 })
    .execute();
  expect(await nextReceiptNumber(connection.query)).toBe('BL-000001');
  expect(await nextReceiptNumber(connection.query)).toBe('BL-000002');
});

test('voiding a payment needs a reason and the administrator; the row stays and the money is no longer counted', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, keToan, ids } = await setup(testApp, connection);
  const pack = await sellPackage(admin, ids.hocVienA);
  const paid = await json(await pay(admin, pack, 1_500_000));
  const id = paid.data.id as number;
  expect(paid.data.conNo).toBe(0);

  // Nobody but the administrator may void; a reason is required.
  expect((await post(keToan.session, VOID, { id, lyDo: 'Nhầm' })).status).toBe(
    403,
  );
  expect(
    (await post(managerA.session, VOID, { id, lyDo: 'Nhầm' })).status,
  ).toBe(403);
  expect((await post(admin, VOID, { id })).status).toBe(400);
  expect((await post(admin, VOID, { id, lyDo: 'ab' })).status).toBe(400);
  expect(
    (await post(admin, VOID, { id: 9_999_999, lyDo: 'Nhầm' })).status,
  ).toBe(404);

  const voided = await post(admin, VOID, { id, lyDo: 'Ghi nhầm số tiền' });
  expect(voided.status).toBe(200);
  expect((await json(voided)).data).toMatchObject({ id, soPhieu: 'BL-000001' });
  const row = await connection.query
    .selectFrom('eduThanhToan')
    .select(['trangThai', 'lyDoHuy', 'huyBoiId', 'soPhieu', 'soTien'])
    .where('id', '=', id)
    .executeTakeFirstOrThrow();
  expect(row).toMatchObject({
    trangThai: 'da_huy',
    lyDoHuy: 'Ghi nhầm số tiền',
    soPhieu: 'BL-000001',
    soTien: 1_500_000,
  });
  expect(row.huyBoiId).toBeTruthy();

  // The package owes the money again: a payment of the full amount is accepted, not an overpayment.
  const again = await pay(admin, pack, 1_500_000);
  expect(again.status).toBe(201);
  // Voiding twice is refused.
  const twice = await post(admin, VOID, { id, lyDo: 'Lần hai' });
  expect(twice.status).toBe(400);
  expect(await bodyText(twice)).toContain('EDU_PAYMENT_ALREADY_VOIDED');
});

test('voiding cancels the cash-book receipt and takes the money out of the fund', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const fund = await openFund(admin, ids.coSoA);
  const pack = await sellPackage(admin, ids.hocVienA);
  const paid = await json(await pay(admin, pack, 600_000, START));
  expect(await balanceOf(admin, fund)).toBe(600_000);

  expect(
    (await post(admin, VOID, { id: paid.data.id, lyDo: 'Ghi nhầm' })).status,
  ).toBe(200);
  expect(await balanceOf(admin, fund)).toBe(0);
  const entries = await connection.query
    .selectFrom('eduSoQuy')
    .select(['trangThai', 'lyDoHuy'])
    .where('nguon', '=', 'thanh_toan')
    .execute();
  expect(entries).toEqual([{ trangThai: 'da_huy', lyDoHuy: 'Ghi nhầm' }]);
});

test('a payment whose money has been spent cannot be voided', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const fund = await openFund(admin, ids.coSoA);
  const pack = await sellPackage(admin, ids.hocVienA);
  const paid = await json(await pay(admin, pack, 600_000, START));
  const spent = await post(admin, RECORD, {
    loai: 'chi',
    quyId: fund,
    danhMuc: 'van_phong_pham',
    soTien: 500_000,
    ngay: START,
  });
  expect(spent.status).toBe(201);
  const refused = await post(admin, VOID, {
    id: paid.data.id,
    lyDo: 'Ghi nhầm',
  });
  expect(refused.status).toBe(400);
  expect(await bodyText(refused)).toContain('EDU_CANCEL_WOULD_OVERDRAW');
  // Nothing changed: the payment is still in force.
  const row = await connection.query
    .selectFrom('eduThanhToan')
    .select('trangThai')
    .where('id', '=', paid.data.id)
    .executeTakeFirstOrThrow();
  expect(row.trangThai).toBe('hieu_luc');
});

test('a retry of the void with the same Idempotency-Key writes nothing more', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const pack = await sellPackage(admin, ids.hocVienA);
  const paid = await json(await pay(admin, pack, 300_000));
  const headers = jsonHeaders();
  const body = JSON.stringify({ id: paid.data.id, lyDo: 'Ghi nhầm' });
  const first = await admin.fetch(VOID, { method: 'POST', headers, body });
  const second = await admin.fetch(VOID, { method: 'POST', headers, body });
  expect(first.status).toBe(200);
  expect(second.status).toBe(200);
  expect(second.headers.get('idempotency-replayed')).toBe('true');
});

test('the receipt number and the void are visible on the student file', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const pack = await sellPackage(admin, ids.hocVienA);
  const paid = await json(await pay(admin, pack, 300_000));
  await post(admin, VOID, { id: paid.data.id, lyDo: 'Ghi nhầm' });
  const detail = await json(
    await post(admin, '/hocVien/hoSo360', { hocVienId: ids.hocVienA }),
  );
  const lines = JSON.stringify(detail);
  expect(lines).toContain('BL-000001');
  expect(lines).toContain('daHuy');
});
