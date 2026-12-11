import { afterEach, beforeEach, expect, vi } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// V-04: book money taken once reaches the cash book, and is never taken twice for the same package.
const PAY = '/nopSach/ghi';
const VOID = '/nopSach/huy';
const LIST = '/nopSach/danhSach';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-20T03:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

type Q = Parameters<typeof seedSchool>[0];
type Session = Awaited<ReturnType<typeof adminSession>>;

const json = async (response: Response) => (await response.json()) as any;

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Q,
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'ns-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'ns-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'ns-ql-a',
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
  return { admin, managerA, ids };
}

const openCash = async (admin: Session, coSoId: number) => {
  const response = await post(admin, '/soQuy/quy/taoMoi', {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId,
    ngayBatDau: '2027-01-01',
    soDuDau: 0,
  });
  expect(response.status).toBe(201);
};

const entries = async (connection: Q) =>
  (
    await connection.query
      .selectFrom('eduSoQuy')
      .select(['danhMuc', 'soTien', 'nguon', 'trangThai'])
      .orderBy('id')
      .execute()
  ).map((row) => [
    String(row.nguon),
    String(row.danhMuc),
    Number(row.soTien),
    String(row.trangThai),
  ]);

const bookFund = async (session: Session) =>
  (await json(await post(session, '/quySach/xem', {}))).data.rows[0]?.daNop ??
  0;

test('a 20-session package paid at once puts tuition and books in the fund and cannot take the books again', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  await openCash(admin, ids.coSoA);
  const sold = await post(admin, '/goiHoc/taoMoi', {
    hocVienId: ids.hocVienA,
    soBuoi: 20,
    chiaDot: true,
  });
  expect(sold.status).toBe(201);
  const goiHocId = (await json(sold)).data.id as number;
  // The books of this package are still to be collected: taking them on their own would take them twice.
  const early = await post(admin, PAY, {
    hocVienId: ids.hocVienA,
    soTien: 200_000,
    hinhThuc: 'tien_mat',
  });
  expect((await json(early)).error.reason).toBe('EDU_BOOK_MONEY_IN_PACKAGE');

  const paid = await post(admin, '/thanhToan/thuDot', {
    goiHocId,
    soTien: 3_200_000,
    hinhThuc: 'tien_mat',
  });
  expect(paid.status).toBe(201);
  expect(await entries(connection)).toEqual([
    ['thanh_toan', 'hoc_phi', 3_000_000, 'da_ghi'],
    ['thanh_toan_sach', 'sach', 200_000, 'da_ghi'],
  ]);
  const student = await connection.query
    .selectFrom('eduHocVien')
    .select('soBuoiConLai')
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(Number(student.soBuoiConLai)).toBe(20);
  expect(await bookFund(admin)).toBe(200_000);
});

test('an extra book makes one receipt in the fund, once, and only the administrator voids it', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, ids } = await setup(testApp, connection);
  await openCash(admin, ids.coSoA);
  const body = {
    hocVienId: ids.hocVienA,
    soTien: 90_000,
    hinhThuc: 'tien_mat',
  };
  const key = `${Date.now()}.${crypto.randomUUID()}`;
  const send = async () => {
    const response = await managerA.session.fetch(PAY, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
        'idempotency-key': key,
      },
      body: JSON.stringify(body),
    });
    expect(response.status).toBe(201);
    return (await json(response)).data;
  };
  const first = await send();
  expect(first).toMatchObject({ soPhieu: 'NS-000001', chuaVaoQuy: false });
  expect(await send()).toEqual(first);
  expect(await entries(connection)).toEqual([
    ['nop_sach', 'sach', 90_000, 'da_ghi'],
  ]);

  // Not cancelled from the cash book: it is undone where it came from.
  const entry = await connection.query
    .selectFrom('eduSoQuy')
    .select('id')
    .executeTakeFirstOrThrow();
  const fromBook = await post(admin, '/soQuy/huy', {
    id: Number(entry.id),
    lyDo: 'Ghi nhầm tiền',
  });
  expect((await json(fromBook)).error.reason).toBe('EDU_ENTRY_FROM_BOOK_SALE');

  const voidBody = { id: first.id, lyDo: 'Ghi nhầm em khác' };
  expect((await post(managerA.session, VOID, voidBody)).status).toBe(403);
  expect((await post(admin, VOID, voidBody)).status).toBe(200);
  expect((await post(admin, VOID, voidBody)).status).toBe(400);
  expect(await entries(connection)).toEqual([
    ['nop_sach', 'sach', 90_000, 'da_huy'],
  ]);
  expect(await bookFund(admin)).toBe(0);
  const listed = (await json(await post(admin, LIST, {}))).data.rows;
  expect(listed).toMatchObject([{ soPhieu: 'NS-000001', daHuy: true }]);
});

test('book money follows the three ways into the cash book', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const body = {
    hocVienId: ids.hocVienA,
    soTien: 90_000,
    hinhThuc: 'tien_mat',
  };
  // No fund yet: saved, said so, and made up later.
  const saved = await post(admin, PAY, body);
  expect((await json(saved)).data.chuaVaoQuy).toBe(true);
  const home = async () =>
    (await json(await post(admin, '/trangChu/homNay', {}))).data.phieuChoVaoQuy;
  expect(await home()).toBe(1);
  await openCash(admin, ids.coSoA);
  const backfill = await post(admin, '/soQuy/nhapBu', { chiXem: false });
  expect((await json(backfill)).data).toMatchObject({ taoMoi: 1 });
  expect(await home()).toBe(0);
  // A closed month takes nothing.
  await connection.query
    .insertInto('eduKhoaThang')
    .values({ thang: '2027-01', khoaBoiId: 'seed', khoaLuc: new Date() })
    .execute();
  const closed = await post(admin, PAY, body);
  expect((await json(closed)).error.reason).toBe('EDU_MONTH_LOCKED');
  expect(
    await connection.query.selectFrom('eduNopSach').select('id').execute(),
  ).toHaveLength(1);
});
