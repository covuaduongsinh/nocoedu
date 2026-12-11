import { afterEach, beforeEach, expect, vi } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// V-01: an entry made by a payment or by the payroll is undone where it came from, never in the cash book; the
// backfill leaves voided payments alone; money out of a shared fund says which branch it is for.

const NEW_FUND = '/soQuy/quy/taoMoi';
const RECORD = '/soQuy/ghi';
const CANCEL = '/soQuy/huy';
const LEDGER = '/soQuy/danhSach';
const BACKFILL = '/soQuy/nhapBu';
const CSV = '/soQuy/xuatCsv';
const PAY = '/thanhToan/ghiNhan';
const VOID = '/thanhToan/huy';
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
  const hlvA = await userWithRole(testApp, admin, 'ng-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'ng-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'ng-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  await connection.query.deleteFrom('eduBoDem').allowAllRows().execute();
  return { admin, managerA, ids };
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

async function pay(
  session: Session,
  connection: Q,
  hocVienId: number,
): Promise<number> {
  await connection.query
    .insertInto('eduGoiHoc')
    .values({
      hocVienId,
      soBuoi: 20,
      donGia: 100_000,
      thanhTien: 2_000_000,
      ngayMua: '2026-12-01',
      nguoiTaoId: 'seed',
    })
    .execute();
  const pack = await connection.query
    .selectFrom('eduGoiHoc')
    .select('id')
    .where('hocVienId', '=', hocVienId)
    .executeTakeFirstOrThrow();
  const response = await post(session, PAY, {
    goiHocId: Number(pack.id),
    soTien: 500_000,
    hinhThuc: 'tien_mat',
    ngay: '2027-01-05',
  });
  expect(response.status).toBe(201);
  const row = await connection.query
    .selectFrom('eduThanhToan')
    .select('id')
    .orderBy('id', 'desc')
    .limit(1)
    .executeTakeFirstOrThrow();
  return Number(row.id);
}

const entries = (connection: Q) =>
  connection.query
    .selectFrom('eduSoQuy')
    .select(['id', 'loai', 'nguon', 'trangThai', 'coSoId', 'coSoChiuChiId'])
    .orderBy('id')
    .execute();

const expense = (quyId: number, extra: Record<string, unknown> = {}) => ({
  loai: 'chi',
  quyId,
  danhMuc: 'dien_nuoc',
  soTien: 100_000,
  ngay: START,
  ...extra,
});

test('a receipt made by a payment cannot be cancelled in the cash book', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
  });
  await pay(admin, connection, ids.hocVienA);
  const [receipt] = await entries(connection);
  expect(receipt).toMatchObject({ nguon: 'thanh_toan' });

  const response = await post(admin, CANCEL, {
    id: Number(receipt?.id),
    lyDo: 'ghi nhầm',
  });
  expect(response.status).toBe(400);
  expect(JSON.stringify(await json(response))).toContain(
    'EDU_ENTRY_FROM_PAYMENT',
  );
  expect((await entries(connection))[0]).toMatchObject({ trangThai: 'da_ghi' });
});

test('a salary entry cannot be cancelled yet; an entry typed by hand still can', async ({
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
  expect((await post(admin, RECORD, expense(cash))).status).toBe(201);
  expect((await post(admin, RECORD, expense(cash))).status).toBe(201);
  const [salary, typed] = await entries(connection);
  await connection.query
    .updateTable('eduSoQuy')
    .set({ nguon: 'luong', nguonId: 1 })
    .where('id', '=', Number(salary?.id))
    .execute();
  // An empty source is a typed entry, like no source at all.
  await connection.query
    .updateTable('eduSoQuy')
    .set({ nguon: '' })
    .where('id', '=', Number(typed?.id))
    .execute();

  const refused = await post(admin, CANCEL, {
    id: Number(salary?.id),
    lyDo: 'ghi nhầm',
  });
  expect(refused.status).toBe(400);
  expect(JSON.stringify(await json(refused))).toContain(
    'EDU_ENTRY_FROM_PAYROLL',
  );
  const accepted = await post(admin, CANCEL, {
    id: Number(typed?.id),
    lyDo: 'ghi nhầm',
  });
  expect(accepted.status).toBe(200);
});

test('the backfill makes no receipt for a voided payment', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  // No fund yet, so the payment has no receipt; then it is voided.
  const payment = await pay(admin, connection, ids.hocVienA);
  expect(
    (await post(admin, VOID, { id: payment, lyDo: 'thu nhầm' })).status,
  ).toBe(200);
  await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
  });

  const done = await json(await post(admin, BACKFILL, { chiXem: false }));
  expect(done.data).toMatchObject({ thanhToan: 0, taoMoi: 0 });
  expect(await entries(connection)).toHaveLength(0);
});

test('money out of a shared fund says which branch it is for', async ({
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
  const bank = await openFund(admin, {
    ten: 'Ngân hàng chung',
    loai: 'ngan_hang',
    soDuDau: 1_000_000,
  });

  const missing = await post(admin, RECORD, expense(bank));
  expect(missing.status).toBe(400);
  expect(JSON.stringify(await json(missing))).toContain(
    'EDU_COST_BRANCH_REQUIRED',
  );
  const unknown = await post(
    admin,
    RECORD,
    expense(bank, { coSoChiuChiId: 999_999 }),
  );
  expect(unknown.status).toBe(404);

  // A branch of the club, then the club as a whole.
  expect(
    (await post(admin, RECORD, expense(bank, { coSoChiuChiId: ids.coSoB })))
      .status,
  ).toBe(201);
  expect(
    (await post(admin, RECORD, expense(bank, { coSoChiuChiId: null }))).status,
  ).toBe(201);
  // A fund of a branch fills it in itself, and takes no other branch.
  expect((await post(admin, RECORD, expense(cash))).status).toBe(201);
  expect(
    (await post(admin, RECORD, expense(cash, { coSoChiuChiId: ids.coSoB })))
      .status,
  ).toBe(400);

  const rows = await entries(connection);
  expect(
    rows.map((row) => [
      row.coSoId === null ? null : Number(row.coSoId),
      row.coSoChiuChiId === null ? null : Number(row.coSoChiuChiId),
    ]),
  ).toEqual([
    // Who may see the entry is still decided by the fund, not by who pays.
    [null, ids.coSoB],
    [null, null],
    [ids.coSoA, ids.coSoA],
  ]);

  const listed = await json(await post(admin, LEDGER, {}));
  expect(
    listed.data.phieu.map(
      (row: { coSoChiuChiId: number | null }) => row.coSoChiuChiId,
    ),
  ).toEqual(expect.arrayContaining([ids.coSoB, null, ids.coSoA]));
  const csv = await (await post(admin, CSV, { thang: '2027-01' })).text();
  expect(csv.split('\n')[0]).toContain('co_so_chiu_chi');
  expect(csv).toContain('Chung CLB');
});
