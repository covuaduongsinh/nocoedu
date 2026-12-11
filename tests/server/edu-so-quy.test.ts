import { afterEach, beforeEach, describe, expect, vi } from 'vitest';

import {
  LEDGER_START,
  effectOn,
  voucherText,
} from '../../server/edu/so-quy.js';
import { addDays, todayVn } from '../../server/edu/so-du.js';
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
const BACKFILL = '/soQuy/nhapBu';
const PAY = '/thanhToan/ghiNhan';

// The cases date money in January 2027, and a payment may not be dated in the future.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-02-15T03:00:00Z') });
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
  const hlvA = await userWithRole(testApp, admin, 'sq-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'sq-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'sq-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'sq-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  // The voucher counters are not part of a school: every case starts with the ledger empty and the counters at zero.
  await connection.query.deleteFrom('eduBoDem').allowAllRows().execute();
  return { admin, hlvA, managerA, keToan, ids };
}

async function openFund(
  session: Session,
  body: Record<string, unknown>,
): Promise<number> {
  const response = await post(session, NEW_FUND, {
    ngayBatDau: LEDGER_START,
    soDuDau: 0,
    ...body,
  });
  expect(response.status).toBe(201);
  return (await json(response)).data.id as number;
}

let packageDay = 0;
async function packageOf(
  connection: Q,
  hocVienId: number,
  thanhTien = 2_000_000,
): Promise<number> {
  packageDay += 1;
  const ngayMua = `2026-12-${String((packageDay % 28) + 1).padStart(2, '0')}`;
  await connection.query
    .insertInto('eduGoiHoc')
    .values({
      hocVienId,
      soBuoi: 20,
      donGia: thanhTien / 20,
      thanhTien,
      ngayMua,
      nguoiTaoId: 'seed',
    })
    .execute();
  const rows = await connection.query
    .selectFrom('eduGoiHoc')
    .select('id')
    .where('hocVienId', '=', hocVienId)
    .orderBy('id', 'desc')
    .limit(1)
    .execute();
  return Number(rows[0]?.id);
}

const entriesOf = (connection: Q) =>
  connection.query
    .selectFrom('eduSoQuy')
    .select([
      'id',
      'quyId',
      'loai',
      'soTien',
      'tienTo',
      'soThuTu',
      'soChungTu',
      'nguon',
      'nguonId',
      'coSoId',
    ])
    .orderBy('id')
    .execute();

describe('the rules of the ledger (pure)', () => {
  test('a receipt adds to its fund, an expense takes out, a transfer moves between two funds', () => {
    const thu = { loai: 'thu', quyId: 1, quyDenId: null, soTien: 100 };
    const chi = { loai: 'chi', quyId: 1, quyDenId: null, soTien: 30 };
    const chuyen = { loai: 'chuyen', quyId: 1, quyDenId: 2, soTien: 50 };
    expect(effectOn(thu, 1)).toBe(100);
    expect(effectOn(thu, 2)).toBe(0);
    expect(effectOn(chi, 1)).toBe(-30);
    expect(effectOn(chuyen, 1)).toBe(-50);
    expect(effectOn(chuyen, 2)).toBe(50);
    expect(effectOn(chuyen, 3)).toBe(0);
  });

  test('a voucher number is the prefix and six digits', () => {
    expect(voucherText('PT', 7)).toBe('PT-000007');
    expect(voucherText('PC', 123456)).toBe('PC-123456');
  });
});

test('the cash book routes answer 401 without a session and 403 to a coach', async ({
  testApp,
  connection,
  request,
}) => {
  const { hlvA } = await setup(testApp, connection);
  for (const path of [FUNDS, NEW_FUND, LEDGER, BACKFILL]) {
    const anonymous = await request(path, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
      },
      body: '{}',
    });
    expect([path, anonymous.status]).toEqual([path, 401]);
    expect([path, (await post(hlvA.session, path, {})).status]).toEqual([
      path,
      403,
    ]);
  }
});

test('a fund starts on or after the first day of the ledger, and a cash fund belongs to a branch', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const early = await post(admin, NEW_FUND, {
    ten: 'Quỹ sớm',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
    soDuDau: 0,
    ngayBatDau: '2026-12-31',
  });
  expect(early.status).toBeGreaterThanOrEqual(400);
  expect(JSON.stringify(await json(early))).toContain(
    'EDU_BEFORE_LEDGER_START',
  );
  const shared = await post(admin, NEW_FUND, {
    ten: 'Quỹ tiền mặt chung',
    loai: 'tien_mat',
    coSoId: null,
    soDuDau: 0,
    ngayBatDau: LEDGER_START,
  });
  expect(shared.status).toBeGreaterThanOrEqual(400);
  expect(JSON.stringify(await json(shared))).toContain(
    'EDU_CASH_FUND_NEEDS_BRANCH',
  );
  const negative = await post(admin, NEW_FUND, {
    ten: 'Quỹ âm',
    loai: 'ngan_hang',
    soDuDau: -1,
    ngayBatDau: LEDGER_START,
  });
  expect(negative.status).toBe(400);
  expect(await entriesOf(connection)).toHaveLength(0);
});

test('opening a fund twice with the same Idempotency-Key makes one fund', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const headers = jsonHeaders();
  const body = JSON.stringify({
    ten: 'Quỹ một lần',
    loai: 'ngan_hang',
    coSoId: ids.coSoA,
    soDuDau: 5_000_000,
    ngayBatDau: LEDGER_START,
  });
  const first = await admin.fetch(NEW_FUND, { method: 'POST', headers, body });
  const second = await admin.fetch(NEW_FUND, { method: 'POST', headers, body });
  expect(first.status).toBe(201);
  expect(second.status).toBe(200);
  expect((await json(second)).data.id).toBe((await json(first)).data.id);
  const funds = await connection.query
    .selectFrom('eduQuy')
    .select('id')
    .execute();
  expect(funds).toHaveLength(1);
});

test('a branch manager sees and opens only the funds of their branch', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, keToan, ids } = await setup(testApp, connection);
  const fundA = await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
    soDuDau: 1_000_000,
  });
  await openFund(admin, {
    ten: 'Tiền mặt B',
    loai: 'tien_mat',
    coSoId: ids.coSoB,
    soDuDau: 2_000_000,
  });

  const seenByManager = await json(await post(managerA.session, FUNDS, {}));
  expect(seenByManager.data.quy.map((f: { id: number }) => f.id)).toEqual([
    fundA,
  ]);
  expect(seenByManager.data.quy[0].soDu).toBe(1_000_000);
  const seenByAccountant = await json(await post(keToan.session, FUNDS, {}));
  expect(seenByAccountant.data.quy).toHaveLength(2);

  // A manager cannot open a fund of another branch, nor a fund of no branch; nothing is left behind.
  const other = await post(managerA.session, NEW_FUND, {
    ten: 'Của B',
    loai: 'tien_mat',
    coSoId: ids.coSoB,
    soDuDau: 0,
    ngayBatDau: LEDGER_START,
  });
  expect(other.status).toBe(403);
  const sharedBank = await post(managerA.session, NEW_FUND, {
    ten: 'Ngân hàng chung',
    loai: 'ngan_hang',
    soDuDau: 0,
    ngayBatDau: LEDGER_START,
  });
  expect(sharedBank.status).toBe(403);
  expect(
    await connection.query.selectFrom('eduQuy').select('id').execute(),
  ).toHaveLength(2);
  // A manager may open one for their own branch.
  expect(
    await openFund(managerA.session, {
      ten: 'Ngân hàng A',
      loai: 'ngan_hang',
      coSoId: ids.coSoA,
    }),
  ).toBeGreaterThan(0);
});

test('a payment becomes one receipt of the right fund, with the next voucher number', async ({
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
    soDuDau: 0,
  });
  const pack = await packageOf(connection, ids.hocVienA);

  const paidCash = await post(admin, PAY, {
    goiHocId: pack,
    soTien: 600_000,
    hinhThuc: 'tien_mat',
    ngay: '2027-01-05',
  });
  expect(paidCash.status).toBe(201);
  const paidBank = await post(admin, PAY, {
    goiHocId: pack,
    soTien: 400_000,
    hinhThuc: 'chuyen_khoan',
    ngay: '2027-01-06',
  });
  expect(paidBank.status).toBe(201);

  const entries = await entriesOf(connection);
  expect(entries).toHaveLength(2);
  expect(
    entries.map((e) => [
      Number(e.quyId),
      e.loai,
      Number(e.soTien),
      e.soChungTu,
    ]),
  ).toEqual([
    [cash, 'thu', 600_000, 'PT-000001'],
    [bank, 'thu', 400_000, 'PT-000002'],
  ]);
  // The receipt of a payment names the payment and the branch of the student.
  expect(entries[0]).toMatchObject({ nguon: 'thanh_toan', coSoId: ids.coSoA });
  const funds = (await json(await post(admin, FUNDS, {}))).data.quy as {
    id: number;
    soDu: number;
  }[];
  expect(funds.find((f) => f.id === cash)?.soDu).toBe(1_600_000);
  expect(funds.find((f) => f.id === bank)?.soDu).toBe(400_000);
});

test('nothing enters the ledger before 01/01/2027, or when there is no fund yet', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const pack = await packageOf(connection, ids.hocVienA);
  // No fund exists: the payment is recorded and has no receipt.
  const noFund = await post(admin, PAY, {
    goiHocId: pack,
    soTien: 100_000,
    hinhThuc: 'tien_mat',
    ngay: '2027-01-02',
  });
  expect(noFund.status).toBe(201);
  expect(await entriesOf(connection)).toHaveLength(0);

  await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
  });
  // A payment of 2026 is never a receipt of the ledger.
  const old = await post(admin, PAY, {
    goiHocId: pack,
    soTien: 100_000,
    hinhThuc: 'tien_mat',
    ngay: '2026-12-30',
  });
  expect(old.status).toBe(201);
  expect(await entriesOf(connection)).toHaveLength(0);
  const preview = await json(await post(admin, BACKFILL, { chiXem: true }));
  // Only the payment of 2027 can be made up.
  expect(preview.data).toMatchObject({
    chiXem: true,
    thanhToan: 1,
    tongTien: 100_000,
  });
});

test('the backfill makes the missing receipts once and only for the branches the caller sees', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, ids } = await setup(testApp, connection);
  const packA = await packageOf(connection, ids.hocVienA);
  const packB = await packageOf(connection, ids.hocVienB);
  await post(admin, PAY, {
    goiHocId: packA,
    soTien: 100_000,
    hinhThuc: 'tien_mat',
    ngay: '2027-01-03',
  });
  await post(admin, PAY, {
    goiHocId: packB,
    soTien: 200_000,
    hinhThuc: 'tien_mat',
    ngay: '2027-01-03',
  });
  await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
  });
  await openFund(admin, {
    ten: 'Tiền mặt B',
    loai: 'tien_mat',
    coSoId: ids.coSoB,
  });
  expect(await entriesOf(connection)).toHaveLength(0);

  // The manager of branch A makes up the payments of branch A only.
  const mine = await json(
    await post(managerA.session, BACKFILL, { chiXem: false }),
  );
  expect(mine.data).toMatchObject({ thanhToan: 1, taoMoi: 1, chuaCoQuy: 0 });
  expect((await entriesOf(connection)).map((e) => Number(e.coSoId))).toEqual([
    ids.coSoA,
  ]);

  const all = await json(await post(admin, BACKFILL, { chiXem: false }));
  expect(all.data).toMatchObject({ thanhToan: 1, taoMoi: 1 });
  // Running it again adds nothing.
  const again = await json(await post(admin, BACKFILL, { chiXem: false }));
  expect(again.data).toMatchObject({ thanhToan: 0, taoMoi: 0 });
  const entries = await entriesOf(connection);
  expect(entries).toHaveLength(2);
  expect(new Set(entries.map((e) => e.soChungTu)).size).toBe(2);
});

test('voucher numbers never repeat: at once, and after the counters are lost', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
  });
  const packs = [];
  for (let i = 0; i < 6; i += 1)
    packs.push(await packageOf(connection, ids.hocVienA));

  // Six payments at once.
  const results = await Promise.all(
    packs.map((goiHocId, i) =>
      post(admin, PAY, {
        goiHocId,
        soTien: 10_000 * (i + 1),
        hinhThuc: 'tien_mat',
        ngay: '2027-02-01',
      }),
    ),
  );
  expect(results.map((r) => r.status)).toEqual(Array(6).fill(201));
  let entries = await entriesOf(connection);
  expect(entries).toHaveLength(6);
  expect(new Set(entries.map((e) => e.soChungTu)).size).toBe(6);
  expect(entries.map((e) => Number(e.soThuTu)).sort((a, b) => a - b)).toEqual([
    1, 2, 3, 4, 5, 6,
  ]);

  // The counters are not in a backup: after a restore they are gone and the next number still continues the ledger.
  await connection.query.deleteFrom('eduBoDem').allowAllRows().execute();
  const next = await packageOf(connection, ids.hocVienA);
  expect(
    (
      await post(admin, PAY, {
        goiHocId: next,
        soTien: 5_000,
        hinhThuc: 'tien_mat',
        ngay: '2027-02-02',
      })
    ).status,
  ).toBe(201);
  entries = await entriesOf(connection);
  expect(entries.at(-1)?.soChungTu).toBe('PT-000007');
});

test('the ledger list is scoped: a manager sees the entries of their branch, a coach none', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, hlvA, keToan, ids } = await setup(
    testApp,
    connection,
  );
  await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
  });
  await openFund(admin, {
    ten: 'Tiền mặt B',
    loai: 'tien_mat',
    coSoId: ids.coSoB,
  });
  await post(admin, PAY, {
    goiHocId: await packageOf(connection, ids.hocVienA),
    soTien: 100_000,
    hinhThuc: 'tien_mat',
    ngay: '2027-01-10',
  });
  await post(admin, PAY, {
    goiHocId: await packageOf(connection, ids.hocVienB),
    soTien: 200_000,
    hinhThuc: 'tien_mat',
    ngay: '2027-01-10',
  });

  const asManager = await json(await post(managerA.session, LEDGER, {}));
  expect(asManager.data.tong).toBe(1);
  expect(asManager.data.phieu[0]).toMatchObject({
    soTien: 100_000,
    loai: 'thu',
  });
  const asAccountant = await json(await post(keToan.session, LEDGER, {}));
  expect(asAccountant.data.tong).toBe(2);
  const filtered = await json(
    await post(keToan.session, LEDGER, { thang: '2027-02' }),
  );
  expect(filtered.data.tong).toBe(0);
  expect((await post(hlvA.session, LEDGER, {})).status).toBe(403);
});

// V-03: the three ways a payment meets the cash book, and pressing twice.
const INSTALMENT = '/thanhToan/thuDot';

const paymentsOf = (connection: Q) =>
  connection.query
    .selectFrom('eduThanhToan')
    .select(['id', 'soTien'])
    .orderBy('id')
    .execute();

const closeMonth = (connection: Q, thang: string) =>
  connection.query
    .insertInto('eduKhoaThang')
    .values({ thang, khoaBoiId: 'seed', khoaLuc: new Date() })
    .execute();

test('a payment dated in a closed month is refused and leaves nothing behind', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
  });
  await closeMonth(connection, '2027-01');
  const pack = await packageOf(connection, ids.hocVienA);
  const body = {
    goiHocId: pack,
    soTien: 100_000,
    hinhThuc: 'tien_mat',
    ngay: '2027-01-05',
  };
  const plain = await post(admin, PAY, body);
  expect(plain.status).toBe(400);
  expect((await json(plain)).error.reason).toBe('EDU_MONTH_LOCKED');

  await connection.query
    .updateTable('eduGoiHoc')
    .set({ chiaDot: true })
    .where('id', '=', pack)
    .execute();
  const part = await post(admin, INSTALMENT, body);
  expect(part.status).toBe(400);
  expect((await json(part)).error.reason).toBe('EDU_MONTH_LOCKED');

  expect(await paymentsOf(connection)).toHaveLength(0);
  expect(await entriesOf(connection)).toHaveLength(0);
  expect(
    await connection.query.selectFrom('eduDotThu').select('id').execute(),
  ).toHaveLength(0);
});

test('without a fund the payment is saved, says so, and waits on the home page', async ({
  testApp,
  connection,
}) => {
  const { admin, keToan, hlvA, ids } = await setup(testApp, connection);
  const pack = await packageOf(connection, ids.hocVienA);
  const waiting = async (session: Session) =>
    (await json(await post(session, '/trangChu/homNay', {}))).data
      .phieuChoVaoQuy as number | null;
  expect(await waiting(admin)).toBe(0);
  const saved = await post(admin, PAY, {
    goiHocId: pack,
    soTien: 100_000,
    hinhThuc: 'tien_mat',
    ngay: '2027-01-05',
  });
  expect(saved.status).toBe(201);
  expect((await json(saved)).data.chuaVaoQuy).toBe(true);
  expect(await waiting(admin)).toBe(1);
  expect(await waiting(keToan.session)).toBe(1);
  // A coach sees no money.
  expect(await waiting(hlvA.session)).toBeNull();

  await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
  });
  const next = await post(admin, PAY, {
    goiHocId: pack,
    soTien: 100_000,
    hinhThuc: 'tien_mat',
    ngay: '2027-01-06',
  });
  expect((await json(next)).data.chuaVaoQuy).toBe(false);
  // The day before the ledger starts needs no fund and is not waiting for one.
  const old = await post(admin, PAY, {
    goiHocId: pack,
    soTien: 100_000,
    hinhThuc: 'chuyen_khoan',
    ngay: '2026-12-31',
  });
  expect(old.status).toBe(201);
  expect((await json(old)).data.chuaVaoQuy).toBe(false);
  expect(await waiting(admin)).toBe(1);
});

test('the same key sent twice makes one payment and one receipt', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
  });
  const pack = await packageOf(connection, ids.hocVienA);
  const instalments = await packageOf(connection, ids.hocVienA);
  await connection.query
    .updateTable('eduGoiHoc')
    .set({ chiaDot: true })
    .where('id', '=', instalments)
    .execute();
  const twice = async (path: string, goiHocId: number) => {
    const key = `${Date.now()}.${crypto.randomUUID()}`;
    const send = async () => {
      const response = await admin.fetch(path, {
        method: 'POST',
        headers: { ...jsonHeaders(), 'idempotency-key': key },
        body: JSON.stringify({
          goiHocId,
          soTien: 500_000,
          hinhThuc: 'tien_mat',
          ngay: '2027-01-05',
        }),
      });
      expect(response.status).toBe(201);
      return (await json(response)).data.soPhieu as string;
    };
    expect(await send()).toBe(await send());
  };
  await twice(PAY, pack);
  await twice(INSTALMENT, instalments);
  // The payment screen fills in what is still owed, not the price.
  const owed = await post(admin, '/goiHoc/dotThu', { goiHocId: pack });
  expect((await json(owed)).data.conPhaiThu).toBe(1_500_000);
  expect(await paymentsOf(connection)).toHaveLength(2);
  expect(await entriesOf(connection)).toHaveLength(2);
  expect(
    await connection.query.selectFrom('eduDotThu').select('id').execute(),
  ).toHaveLength(1);
});

// V-03 part 2: the day the money was received.
test('the day money was received is today or up to seven days back; the administrator may go further', async ({
  testApp,
  connection,
}) => {
  const { admin, keToan, ids } = await setup(testApp, connection);
  await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
  });
  const pack = await packageOf(connection, ids.hocVienA);
  const pay = async (session: Session, daysFromToday: number) => {
    const response = await post(session, PAY, {
      goiHocId: pack,
      soTien: 100_000,
      hinhThuc: 'tien_mat',
      ngay: addDays(todayVn(), daysFromToday),
    });
    const body = await json(response);
    return response.status === 201 ? 'saved' : String(body.error.reason);
  };
  expect(await pay(admin, 1)).toBe('EDU_RECEIVED_IN_FUTURE');
  expect(await pay(keToan.session, 1)).toBe('EDU_RECEIVED_IN_FUTURE');
  expect(await pay(keToan.session, -8)).toBe('EDU_RECEIVED_TOO_OLD');
  expect(await pay(keToan.session, -7)).toBe('saved');
  expect(await pay(keToan.session, -2)).toBe('saved');
  expect(await pay(admin, -8)).toBe('saved');
  // Dated two days back, the receipt of the cash book is dated the same.
  const days = await connection.query
    .selectFrom('eduSoQuy')
    .select('ngay')
    .orderBy('id')
    .execute();
  expect(days.map((row) => String(row.ngay).slice(0, 10))).toContain(
    addDays(todayVn(), -2),
  );
});
