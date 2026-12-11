import { afterEach, beforeEach, expect, vi } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const SELL = '/goiHoc/taoMoi';
const INSTALMENT = '/thanhToan/thuDot';
const VOID = '/thanhToan/huy';
const NEW_FUND = '/soQuy/quy/taoMoi';
const FUNDS = '/soQuy/quy/danhSach';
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

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Q,
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'ts-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'ts-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'ts-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  await connection.query.deleteFrom('eduBoDem').allowAllRows().execute();
  await connection.query
    .deleteFrom('eduBangGia')
    .where('tuNgay', '>', '2026-01-01')
    .execute();
  await connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: 0 })
    .where('id', '=', ids.hocVienA)
    .execute();
  return { admin, ids };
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

const fundBalance = async (admin: Session, fundId: number): Promise<number> => {
  const body = await json(await post(admin, FUNDS, {}));
  return body.data.quy.find((f: { id: number }) => f.id === fundId).soDu;
};

const bookMoney = async (connection: Q, hocVienId: number) =>
  (
    await connection.query
      .selectFrom('eduNopSach')
      .select('soTien')
      .where('hocVienId', '=', hocVienId)
      .execute()
  ).reduce((sum, row) => sum + Number(row.soTien), 0);

test('the book money of an instalment is book money in the book fund and its own receipt in the cash book', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const fund = await openFund(admin, ids.coSoA);
  const sold = await post(admin, SELL, {
    hocVienId: ids.hocVienA,
    soBuoi: 20,
    chiaDot: true,
  });
  expect(sold.status).toBe(201);
  const goiHocId = (await json(sold)).data.id as number;

  // 1.700.000 = 200.000 of books + 1.500.000 of tuition.
  const paid = await post(admin, INSTALMENT, {
    goiHocId,
    soTien: 1_700_000,
    hinhThuc: 'tien_mat',
    ngay: START,
  });
  expect(paid.status).toBe(201);
  const paymentId = (await json(paid)).data.id as number;

  expect(await bookMoney(connection, ids.hocVienA)).toBe(200_000);
  const receipts = await connection.query
    .selectFrom('eduSoQuy')
    .select(['danhMuc', 'soTien', 'nguon', 'trangThai'])
    .where('nguonId', '=', paymentId)
    .orderBy('id')
    .execute();
  expect(
    receipts.map((r) => [r.danhMuc, Number(r.soTien), r.trangThai]),
  ).toEqual([
    ['hoc_phi', 1_500_000, 'da_ghi'],
    ['sach', 200_000, 'da_ghi'],
  ]);
  expect(await fundBalance(admin, fund)).toBe(1_700_000);

  // The second instalment has no books: one receipt, no new book money.
  const second = await post(admin, INSTALMENT, {
    goiHocId,
    soTien: 600_000,
    hinhThuc: 'tien_mat',
    ngay: START,
  });
  expect(second.status).toBe(201);
  expect(await bookMoney(connection, ids.hocVienA)).toBe(200_000);

  // Voiding the first is refused while a later one counts; void the later one, then the first.
  const secondId = (await json(second)).data.id as number;
  expect(
    (await post(admin, VOID, { id: paymentId, lyDo: 'Ghi nhầm' })).status,
  ).toBe(400);
  expect(
    (await post(admin, VOID, { id: secondId, lyDo: 'Ghi nhầm' })).status,
  ).toBe(200);
  expect(
    (await post(admin, VOID, { id: paymentId, lyDo: 'Ghi nhầm' })).status,
  ).toBe(200);

  // Both receipts are cancelled, the fund is back to 0 and the book money is taken back by a row, not deleted.
  expect(await fundBalance(admin, fund)).toBe(0);
  const after = await connection.query
    .selectFrom('eduSoQuy')
    .select('trangThai')
    .where('nguonId', '=', paymentId)
    .execute();
  expect(after.map((r) => r.trangThai)).toEqual(['da_huy', 'da_huy']);
  expect(await bookMoney(connection, ids.hocVienA)).toBe(0);
  const rows = await connection.query
    .selectFrom('eduNopSach')
    .select('externalId')
    .where('hocVienId', '=', ids.hocVienA)
    .orderBy('id')
    .execute();
  expect(rows.map((r) => r.externalId)).toEqual([
    `thanhToan:${paymentId}`,
    `thanhToan:${paymentId}:huy`,
  ]);
});
