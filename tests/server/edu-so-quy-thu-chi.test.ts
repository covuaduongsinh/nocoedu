import { expect } from 'vitest';

import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const FUNDS = '/soQuy/quy/danhSach';
const NEW_FUND = '/soQuy/quy/taoMoi';
const LEDGER = '/soQuy/danhSach';
const RECORD = '/soQuy/ghi';
const CANCEL = '/soQuy/huy';
const START = '2027-01-01';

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
  const hlvA = await userWithRole(testApp, admin, 'tc-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'tc-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'tc-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'tc-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  await connection.query.deleteFrom('eduBoDem').allowAllRows().execute();
  return { admin, hlvA, managerA, keToan, ids };
}

async function openFund(
  session: Session,
  body: Record<string, unknown>,
): Promise<number> {
  const response = await post(session, NEW_FUND, {
    ngayBatDau: START,
    soDuDau: 0,
    ...body,
  });
  expect(response.status).toBe(201);
  return (await json(response)).data.id as number;
}

const balanceOf = async (session: Session, fundId: number): Promise<number> => {
  const body = await json(await post(session, FUNDS, {}));
  return body.data.quy.find((f: { id: number }) => f.id === fundId).soDu;
};

const expense = (quyId: number, soTien: number, extra = {}) => ({
  loai: 'chi',
  quyId,
  danhMuc: 'van_phong_pham',
  soTien,
  ngay: START,
  ...extra,
});

const entryRows = (connection: Q) =>
  connection.query
    .selectFrom('eduSoQuy')
    .select([
      'id',
      'loai',
      'soTien',
      'soChungTu',
      'trangThai',
      'lyDoHuy',
      'huyBoiId',
      'coSoId',
    ])
    .orderBy('id')
    .execute();

test('an expense takes money out of the fund and gets the next PC number', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const cash = await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
    soDuDau: 1_000_000,
  });
  const first = await post(
    admin,
    RECORD,
    expense(cash, 300_000, { ghiChu: 'Giấy in' }),
  );
  expect(first.status).toBe(201);
  expect((await json(first)).data).toMatchObject({
    soChungTu: 'PC-000001',
    soDuSau: 700_000,
  });
  const second = await post(admin, RECORD, expense(cash, 200_000));
  expect((await json(second)).data).toMatchObject({
    soChungTu: 'PC-000002',
    soDuSau: 500_000,
  });
  expect(await balanceOf(admin, cash)).toBe(500_000);
  const rows = await entryRows(connection);
  expect(rows.map((r) => [r.loai, Number(r.soTien), r.coSoId])).toEqual([
    ['chi', 300_000, ids.coSoA],
    ['chi', 200_000, ids.coSoA],
  ]);
});

test('a fund never goes below zero, even with two expenses at once', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const cash = await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
    soDuDau: 1_000_000,
  });
  const tooMuch = await post(admin, RECORD, expense(cash, 1_000_001));
  expect(tooMuch.status).toBeGreaterThanOrEqual(400);
  expect(await bodyText(tooMuch)).toContain('EDU_INSUFFICIENT_FUND');

  const both = await Promise.all([
    post(admin, RECORD, expense(cash, 700_000)),
    post(admin, RECORD, expense(cash, 700_000)),
  ]);
  expect(both.filter((r) => r.status === 201)).toHaveLength(1);
  expect(both.filter((r) => r.status >= 400)).toHaveLength(1);
  expect(await balanceOf(admin, cash)).toBe(300_000);
  expect(await entryRows(connection)).toHaveLength(1);
});

test('a transfer moves money between two funds with one CQ number', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const cash = await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
    soDuDau: 900_000,
  });
  const bank = await openFund(admin, {
    ten: 'Ngân hàng',
    loai: 'ngan_hang',
    soDuDau: 100_000,
  });
  const moved = await post(admin, RECORD, {
    loai: 'chuyen',
    quyId: cash,
    quyDenId: bank,
    danhMuc: 'chuyen_quy',
    soTien: 400_000,
    ngay: START,
  });
  expect(moved.status).toBe(201);
  expect((await json(moved)).data.soChungTu).toBe('CQ-000001');
  expect(await balanceOf(admin, cash)).toBe(500_000);
  expect(await balanceOf(admin, bank)).toBe(500_000);
  // A transfer to the same fund, or a transfer without a target, is refused.
  for (const quyDenId of [cash, null]) {
    const bad = await post(admin, RECORD, {
      loai: 'chuyen',
      quyId: cash,
      quyDenId,
      danhMuc: 'chuyen_quy',
      soTien: 1_000,
      ngay: START,
    });
    expect(bad.status).toBe(400);
  }
  // Only a transfer has a receiving fund.
  expect(
    (await post(admin, RECORD, expense(cash, 1_000, { quyDenId: bank })))
      .status,
  ).toBe(400);
});

test('the date, the category and the amount are checked', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const cash = await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
    soDuDau: 1_000_000,
    ngayBatDau: '2027-02-01',
  });
  const before = await post(
    admin,
    RECORD,
    expense(cash, 1_000, { ngay: '2027-01-15' }),
  );
  expect(await bodyText(before)).toContain('EDU_BEFORE_FUND_START');
  const old = await post(
    admin,
    RECORD,
    expense(cash, 1_000, { ngay: '2026-12-31' }),
  );
  expect(await bodyText(old)).toContain('EDU_BEFORE_LEDGER_START');
  // Tuition receipts come only from payments; a category of another kind is refused.
  const tuition = await post(admin, RECORD, {
    loai: 'thu',
    quyId: cash,
    danhMuc: 'hoc_phi',
    soTien: 1_000,
    ngay: '2027-02-01',
  });
  expect(await bodyText(tuition)).toContain('EDU_CATEGORY_INVALID');
  expect((await post(admin, RECORD, expense(cash, 0))).status).toBe(400);
  expect((await post(admin, RECORD, expense(cash, 1.5))).status).toBe(400);
  expect((await post(admin, RECORD, expense(cash, -5))).status).toBe(400);
  expect(await entryRows(connection)).toHaveLength(0);
});

test('a retry with the same Idempotency-Key writes nothing more', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const cash = await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
    soDuDau: 1_000_000,
  });
  const headers = jsonHeaders();
  const body = JSON.stringify(expense(cash, 250_000));
  const first = await admin.fetch(RECORD, { method: 'POST', headers, body });
  const second = await admin.fetch(RECORD, { method: 'POST', headers, body });
  expect(first.status).toBe(201);
  expect(second.status).toBe(200);
  expect((await json(second)).data.soChungTu).toBe(
    (await json(first)).data.soChungTu,
  );
  expect(await entryRows(connection)).toHaveLength(1);
  expect(await balanceOf(admin, cash)).toBe(750_000);
  // The same key with another body is not a retry: it is refused and writes nothing.
  const other = await admin.fetch(RECORD, {
    method: 'POST',
    headers,
    body: JSON.stringify(expense(cash, 1_000)),
  });
  expect(other.status).toBeGreaterThanOrEqual(400);
  expect(await entryRows(connection)).toHaveLength(1);
});

test('cancelling needs a reason, keeps the entry and gives the money back once', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const cash = await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
    soDuDau: 1_000_000,
  });
  const made = await json(await post(admin, RECORD, expense(cash, 400_000)));
  const id = made.data.id as number;

  expect((await post(admin, CANCEL, { id })).status).toBe(400);
  expect((await post(admin, CANCEL, { id, lyDo: ' ' })).status).toBe(400);
  expect((await post(admin, CANCEL, { id, lyDo: 'ab' })).status).toBe(400);
  expect(await balanceOf(admin, cash)).toBe(600_000);

  const cancelled = await post(admin, CANCEL, {
    id,
    lyDo: 'Nhập nhầm số tiền',
  });
  expect(cancelled.status).toBe(200);
  expect(await balanceOf(admin, cash)).toBe(1_000_000);
  const [row] = await entryRows(connection);
  expect(row).toMatchObject({
    trangThai: 'da_huy',
    lyDoHuy: 'Nhập nhầm số tiền',
    soChungTu: 'PC-000001',
  });
  expect(row?.huyBoiId).toBeTruthy();
  // A second cancellation is refused, the entry is still there and its number is not reused.
  const again = await post(admin, CANCEL, { id, lyDo: 'Hủy lần hai' });
  expect(await bodyText(again)).toContain('EDU_ENTRY_ALREADY_CANCELLED');
  const next = await json(await post(admin, RECORD, expense(cash, 1_000)));
  expect(next.data.soChungTu).toBe('PC-000002');
  expect(await entryRows(connection)).toHaveLength(2);
});

test('cancelling a receipt or a transfer that would overdraw its fund is refused', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const cash = await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
    soDuDau: 0,
  });
  const bank = await openFund(admin, { ten: 'Ngân hàng', loai: 'ngan_hang' });
  const receipt = await json(
    await post(admin, RECORD, {
      loai: 'thu',
      quyId: cash,
      danhMuc: 'thu_khac',
      soTien: 500_000,
      ngay: START,
    }),
  );
  expect(receipt.data.soChungTu).toBe('PT-000001');
  const spent = await post(admin, RECORD, expense(cash, 400_000));
  expect(spent.status).toBe(201);
  // Cancelling the receipt would leave the cash fund at -400.000.
  const refused = await post(admin, CANCEL, {
    id: receipt.data.id,
    lyDo: 'Thu nhầm',
  });
  expect(await bodyText(refused)).toContain('EDU_CANCEL_WOULD_OVERDRAW');
  expect(await balanceOf(admin, cash)).toBe(100_000);

  const moved = await json(
    await post(admin, RECORD, {
      loai: 'chuyen',
      quyId: cash,
      quyDenId: bank,
      danhMuc: 'chuyen_quy',
      soTien: 100_000,
      ngay: START,
    }),
  );
  // Spend the money that was moved to the bank, then cancel the transfer: the bank would go negative.
  expect(
    (await post(admin, RECORD, expense(bank, 100_000, { coSoChiuChiId: null })))
      .status,
  ).toBe(201);
  const refusedTransfer = await post(admin, CANCEL, {
    id: moved.data.id,
    lyDo: 'Chuyển nhầm',
  });
  expect(await bodyText(refusedTransfer)).toContain(
    'EDU_CANCEL_WOULD_OVERDRAW',
  );
  expect(await balanceOf(admin, bank)).toBe(0);
});

test('a branch manager records on their own funds and cannot cancel; a coach has no access', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, keToan, hlvA, ids } = await setup(
    testApp,
    connection,
  );
  const cashA = await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
    soDuDau: 1_000_000,
  });
  const cashB = await openFund(admin, {
    ten: 'Tiền mặt B',
    loai: 'tien_mat',
    coSoId: ids.coSoB,
    soDuDau: 1_000_000,
  });
  const own = await post(managerA.session, RECORD, expense(cashA, 100_000));
  expect(own.status).toBe(201);
  // Another branch's fund does not exist for this manager, and nothing is written there.
  const foreign = await post(managerA.session, RECORD, expense(cashB, 100_000));
  expect(foreign.status).toBe(404);
  expect(await balanceOf(admin, cashB)).toBe(1_000_000);
  // A transfer into a fund the manager cannot see is refused too.
  const transfer = await post(managerA.session, RECORD, {
    loai: 'chuyen',
    quyId: cashA,
    quyDenId: cashB,
    danhMuc: 'chuyen_quy',
    soTien: 1_000,
    ngay: START,
  });
  expect(transfer.status).toBe(404);
  // Cancelling is a separate right the manager does not hold.
  const id = (await json(own)).data.id as number;
  expect(
    (await post(managerA.session, CANCEL, { id, lyDo: 'Thử hủy' })).status,
  ).toBe(403);
  // The accountant may.
  expect(
    (await post(keToan.session, CANCEL, { id, lyDo: 'Kế toán hủy' })).status,
  ).toBe(200);
  // A coach reaches none of it.
  expect((await post(hlvA.session, RECORD, expense(cashA, 1_000))).status).toBe(
    403,
  );
  expect(
    (await post(hlvA.session, CANCEL, { id, lyDo: 'Không được' })).status,
  ).toBe(403);
  // The cancelled entry stays in the list, marked as such.
  const list = await json(
    await post(keToan.session, LEDGER, { trangThai: 'da_huy' }),
  );
  expect(list.data.tong).toBe(1);
  expect(list.data.phieu[0]).toMatchObject({
    lyDoHuy: 'Kế toán hủy',
    trangThai: 'da_huy',
  });
});

test('the write routes answer 401 without a session', async ({
  testApp,
  connection,
  request,
}) => {
  await setup(testApp, connection);
  for (const path of [RECORD, CANCEL]) {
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
