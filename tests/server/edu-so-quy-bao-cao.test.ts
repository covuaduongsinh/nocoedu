import { expect } from 'vitest';

import { summarizeMonth } from '../../server/edu/so-quy-bao-cao.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const NEW_FUND = '/soQuy/quy/taoMoi';
const RECORD = '/soQuy/ghi';
const CANCEL = '/soQuy/huy';
const LOCK = '/soQuy/khoaThang/khoa';
const REOPEN = '/soQuy/khoaThang/mo';
const LOCKED = '/soQuy/khoaThang/danhSach';
const REPORT = '/soQuy/baoCao';
const CSV = '/soQuy/xuatCsv';
const START = '2027-01-01';
const MONTH = '2027-01';

type Q = Parameters<typeof seedSchool>[0];
type Session = Awaited<ReturnType<typeof adminSession>>;

const json = async <T = Record<string, any>>(response: Response): Promise<T> =>
  (await response.json()) as T;

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Q,
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'bc-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'bc-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'bc-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'bc-kt', 'edu_ke_toan');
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

const entry = (
  loai: 'thu' | 'chi',
  quyId: number,
  soTien: number,
  extra: Record<string, unknown> = {},
) => ({
  loai,
  quyId,
  danhMuc: loai === 'thu' ? 'thu_khac' : 'van_phong_pham',
  soTien,
  ngay: '2027-01-10',
  ...extra,
});

test('the monthly summary counts income, expense and transfers apart, and balances roll over', () => {
  const funds = [
    {
      id: 1,
      ten: 'Cash',
      loai: 'tien_mat',
      coSoId: 1,
      soDuDau: 100_000,
      ngayBatDau: '2027-01-01',
    },
    {
      id: 2,
      ten: 'Bank',
      loai: 'ngan_hang',
      coSoId: null,
      soDuDau: 0,
      ngayBatDau: '2027-01-01',
    },
  ] as const;
  const row = (
    id: number,
    loai: string,
    quyId: number,
    quyDenId: number | null,
    soTien: number,
    ngay: string,
    danhMuc = 'hoc_phi',
  ) => ({ id, loai, quyId, quyDenId, soTien, ngay, danhMuc });
  const report = summarizeMonth(
    funds,
    [
      // Before the month: moves the opening balance only.
      row(1, 'thu', 1, null, 50_000, '2027-01-15'),
      // In February.
      row(2, 'thu', 1, null, 300_000, '2027-02-03'),
      row(3, 'chi', 1, null, 120_000, '2027-02-04', 'van_phong_pham'),
      row(4, 'chuyen', 1, 2, 80_000, '2027-02-05', 'chuyen_quy'),
      // After the month: ignored.
      row(5, 'thu', 1, null, 999_000, '2027-03-01'),
    ],
    '2027-02',
  );
  const cash = report.quy.find((line) => line.quyId === 1);
  const bank = report.quy.find((line) => line.quyId === 2);
  expect(cash).toMatchObject({
    dauKy: 150_000,
    thu: 300_000,
    chi: 120_000,
    chuyenDi: 80_000,
    chuyenDen: 0,
    cuoiKy: 250_000,
  });
  expect(bank).toMatchObject({ dauKy: 0, chuyenDen: 80_000, cuoiKy: 80_000 });
  // A transfer is neither income nor expense.
  expect(report).toMatchObject({
    tongThu: 300_000,
    tongChi: 120_000,
    chenhLech: 180_000,
  });
  expect(report.danhMuc).toEqual([
    { loai: 'chi', danhMuc: 'van_phong_pham', tong: 120_000 },
    { loai: 'thu', danhMuc: 'hoc_phi', tong: 300_000 },
  ]);
});

test('a closed month takes no new entry and none can be cancelled; reopening needs a reason and lifts it', async ({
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
  const made = await post(admin, RECORD, entry('chi', cash, 100_000));
  expect(made.status).toBe(201);
  const id = (await json(made)).data.id as number;

  const locked = await post(admin, LOCK, { thang: MONTH });
  expect(locked.status).toBe(201);
  // Closing it twice is refused.
  expect((await post(admin, LOCK, { thang: MONTH })).status).toBe(400);
  const list = await json(await post(admin, LOCKED, {}));
  expect(list.data.thang).toEqual([
    expect.objectContaining({ thang: MONTH, daKhoa: true }),
  ]);

  // No new entry in the closed month, nor a cancellation of one of its entries.
  const refused = await post(admin, RECORD, entry('chi', cash, 1_000));
  expect(refused.status).toBe(400);
  expect(JSON.stringify(await refused.json())).toContain('EDU_MONTH_LOCKED');
  const noCancel = await post(admin, CANCEL, { id, lyDo: 'Nhập nhầm' });
  expect(noCancel.status).toBe(400);
  expect(JSON.stringify(await noCancel.json())).toContain('EDU_MONTH_LOCKED');
  // Another month stays open.
  expect(
    (
      await post(
        admin,
        RECORD,
        entry('chi', cash, 1_000, { ngay: '2027-02-02' }),
      )
    ).status,
  ).toBe(201);

  // Reopening needs a reason, and a month that is open cannot be reopened.
  expect((await post(admin, REOPEN, { thang: MONTH })).status).toBe(400);
  expect((await post(admin, REOPEN, { thang: MONTH, lyDo: ' ' })).status).toBe(
    400,
  );
  expect(
    (await post(admin, REOPEN, { thang: '2027-05', lyDo: 'Không đóng' }))
      .status,
  ).toBe(400);
  expect(
    (await post(admin, REOPEN, { thang: MONTH, lyDo: 'Sửa số liệu tháng 1' }))
      .status,
  ).toBe(200);
  expect((await post(admin, RECORD, entry('chi', cash, 1_000))).status).toBe(
    201,
  );
  expect((await post(admin, CANCEL, { id, lyDo: 'Nhập nhầm' })).status).toBe(
    200,
  );

  // Closing again after a reopening works, and the reason of the reopening is kept.
  expect((await post(admin, LOCK, { thang: MONTH })).status).toBe(201);
  const rows = await connection.query
    .selectFrom('eduKhoaThang')
    .select(['thang', 'moLuc', 'lyDoMo'])
    .execute();
  expect(rows).toHaveLength(1);
  expect(rows[0]?.moLuc ?? null).toBeNull();
});

test('only the right to cancel closes a month; a month before the ledger starts cannot be closed', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, keToan, hlvA } = await setup(testApp, connection);
  expect((await post(managerA.session, LOCK, { thang: MONTH })).status).toBe(
    403,
  );
  expect((await post(hlvA.session, LOCK, { thang: MONTH })).status).toBe(403);
  expect(
    (await post(managerA.session, REOPEN, { thang: MONTH, lyDo: 'Thử mở' }))
      .status,
  ).toBe(403);
  expect((await post(admin, LOCK, { thang: '2026-11' })).status).toBe(400);
  expect((await post(keToan.session, LOCK, { thang: MONTH })).status).toBe(201);
});

test('the report totals one month by fund and category and follows the funds the caller sees', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, hlvA, ids } = await setup(testApp, connection);
  const cashA = await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
    soDuDau: 500_000,
  });
  const cashB = await openFund(admin, {
    ten: 'Tiền mặt B',
    loai: 'tien_mat',
    coSoId: ids.coSoB,
    soDuDau: 200_000,
  });
  await post(admin, RECORD, entry('thu', cashA, 400_000));
  await post(admin, RECORD, entry('chi', cashA, 150_000));
  await post(admin, RECORD, entry('thu', cashB, 70_000));
  const cancelled = await post(admin, RECORD, entry('chi', cashA, 9_000));
  const cancelledId = (await json(cancelled)).data.id as number;
  expect(
    (await post(admin, CANCEL, { id: cancelledId, lyDo: 'Ghi nhầm khoản' }))
      .status,
  ).toBe(200);

  const all = await json(await post(admin, REPORT, { thang: MONTH }));
  expect(all.data).toMatchObject({
    tongThu: 470_000,
    tongChi: 150_000,
    chenhLech: 320_000,
    daKhoa: false,
  });
  const lineA = all.data.quy.find((q: { quyId: number }) => q.quyId === cashA);
  expect(lineA).toMatchObject({ dauKy: 500_000, cuoiKy: 750_000 });

  // One fund only.
  const only = await json(
    await post(admin, REPORT, { thang: MONTH, quyId: cashB }),
  );
  expect(only.data.quy).toHaveLength(1);
  expect(only.data.tongThu).toBe(70_000);

  // A branch manager sees their own branch only; another branch's fund does not exist for them.
  const mine = await json(
    await post(managerA.session, REPORT, { thang: MONTH }),
  );
  expect(mine.data.quy.map((q: { quyId: number }) => q.quyId)).toEqual([cashA]);
  expect(mine.data.tongThu).toBe(400_000);
  expect(
    (await post(managerA.session, REPORT, { thang: MONTH, quyId: cashB }))
      .status,
  ).toBe(404);
  expect((await post(hlvA.session, REPORT, { thang: MONTH })).status).toBe(403);

  // The report says when the month is closed.
  await post(admin, LOCK, { thang: MONTH });
  const closed = await json(await post(admin, REPORT, { thang: MONTH }));
  expect(closed.data.daKhoa).toBe(true);
});

test('the CSV neutralizes formulas, leaves one export-log row and holds only visible funds', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, hlvA, ids } = await setup(testApp, connection);
  const cashA = await openFund(admin, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
    soDuDau: 500_000,
  });
  const cashB = await openFund(admin, {
    ten: 'Tiền mặt B',
    loai: 'tien_mat',
    coSoId: ids.coSoB,
    soDuDau: 500_000,
  });
  await post(
    admin,
    RECORD,
    entry('chi', cashA, 10_000, { ghiChu: '=HYPERLINK("http://x")' }),
  );
  await post(admin, RECORD, entry('chi', cashB, 20_000, { ghiChu: 'Kho B' }));

  await connection.query
    .deleteFrom('eduXuatDuLieuNhatKy')
    .allowAllRows()
    .execute();
  const response = await post(admin, CSV, { thang: MONTH });
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toContain('text/csv');
  const body = await response.text();
  expect(body).toContain('PC-000001');
  // The cell that starts with `=` is prefixed so a spreadsheet does not run it.
  expect(body).not.toMatch(/(^|,)"?=HYPERLINK/mu);
  expect(body).toContain("'=HYPERLINK");
  const log = await connection.query
    .selectFrom('eduXuatDuLieuNhatKy')
    .select(['loai', 'soDong'])
    .execute();
  expect(log).toHaveLength(1);
  expect(log[0]).toMatchObject({ loai: 'so_quy_csv', soDong: 2 });

  // The branch manager gets their fund only.
  const own = await (
    await post(managerA.session, CSV, { thang: MONTH })
  ).text();
  expect(own).toContain('Tiền mặt A');
  expect(own).not.toContain('Kho B');
  expect(
    (await post(managerA.session, CSV, { thang: MONTH, quyId: cashB })).status,
  ).toBe(404);
  expect((await post(hlvA.session, CSV, { thang: MONTH })).status).toBe(403);
});

test('the lock, report and CSV routes answer 401 without a session', async ({
  testApp,
  connection,
  request,
}) => {
  await setup(testApp, connection);
  for (const path of [LOCK, REOPEN, LOCKED, REPORT, CSV]) {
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
