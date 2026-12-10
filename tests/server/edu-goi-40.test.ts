import { expect } from 'vitest';

import { todayVn } from '../../server/edu/so-du.js';
import { addDays } from '../../server/edu/thu-dot.js';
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
const LIST = '/goi40/danhSach';
const CONVERT = '/goi40/chuyenGoi20';
const GIFT = '/goiHoc/traoQua';
const COST = '/baoCao/chiPhiQua';
const NEW_FUND = '/soQuy/quy/taoMoi';
const FUNDS = '/soQuy/quy/danhSach';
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
  const hlvA = await userWithRole(testApp, admin, 'g40-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'g40-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'g40-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'g40-kt', 'edu_ke_toan');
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
  return { admin, managerA, keToan, ids };
}

async function sellForty(admin: Session, hocVienId: number): Promise<number> {
  const sold = await post(admin, SELL, { hocVienId, soBuoi: 40 });
  expect(sold.status).toBe(201);
  return (await json(sold)).data.id as number;
}

const pay = (admin: Session, goiHocId: number, soTien: number) =>
  post(admin, INSTALMENT, { goiHocId, soTien, hinhThuc: 'tien_mat' });

const makeOverdue = (connection: Q, goiHocId: number) =>
  connection.query
    .updateTable('eduGoiHoc')
    .set({ hanNopDot2: addDays(todayVn(), -1) })
    .where('id', '=', goiHocId)
    .execute();

const packageRow = (connection: Q, goiHocId: number) =>
  connection.query
    .selectFrom('eduGoiHoc')
    .select([
      'soBuoi',
      'thanhTien',
      'tienSach',
      'qua',
      'giaTriQua',
      'giaTriSachMien',
      'soNgayHanNop',
      'hanNopDot2',
      'chuyenGoi20BoiId',
      'chiaDot',
    ])
    .where('id', '=', goiHocId)
    .executeTakeFirstOrThrow();

test('the first instalment of a 40 is exactly 3.000.000 and starts the deadline of the second', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const pack = await sellForty(admin, ids.hocVienA);
  const row = await packageRow(connection, pack);
  expect(Number(row.soNgayHanNop)).toBe(7);
  expect(row.hanNopDot2).toBeNull();

  const less = await pay(admin, pack, 2_000_000);
  expect(less.status).toBe(400);
  expect(await bodyText(less)).toContain('EDU_FORTY_FIRST_INSTALMENT');

  const first = await json(await pay(admin, pack, 3_000_000));
  expect(first.data).toMatchObject({
    soBuoi: 20,
    tienSach: 0,
    soBuoiConLai: 20,
    hanNopDot2: addDays(todayVn(), 7),
  });
  expect((await packageRow(connection, pack)).hanNopDot2).toBe(
    addDays(todayVn(), 7),
  );

  // The rest, in time, finishes the package with the other 20 sessions.
  const second = await json(await pay(admin, pack, 2_500_000));
  expect(second.data).toMatchObject({ soBuoi: 20, conNo: 0, cuoi: true });
  const instalments = await connection.query
    .selectFrom('eduDotThu')
    .select(['soBuoi', 'hocPhi', 'tienSach'])
    .where('goiHocId', '=', pack)
    .orderBy('thuTu')
    .execute();
  expect(instalments.map((r) => [Number(r.soBuoi), Number(r.hocPhi)])).toEqual([
    [20, 3_000_000],
    [20, 2_500_000],
  ]);
});

test('an overdue 40 is listed, never converted by itself, and only the manager or the administrator may convert it', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, keToan, ids } = await setup(testApp, connection);
  const pack = await sellForty(admin, ids.hocVienA);
  await pay(admin, pack, 3_000_000);

  // Not overdue yet: listed, not late, and not convertible.
  const early = await json(await post(admin, LIST, {}));
  expect(early.data.goi).toHaveLength(1);
  expect(early.data.goi[0]).toMatchObject({
    goiHocId: pack,
    conNo: 2_500_000,
    quaHan: false,
  });
  const tooEarly = await post(admin, CONVERT, { goiHocId: pack });
  expect(tooEarly.status).toBe(400);
  expect(await bodyText(tooEarly)).toContain('EDU_FORTY_NOT_OVERDUE');

  await makeOverdue(connection, pack);
  const late = await json(await post(admin, LIST, {}));
  expect(late.data).toMatchObject({ tong: 1, quaHan: 1 });
  // Overdue, and still a 40 until somebody presses the button.
  expect(Number((await packageRow(connection, pack)).soBuoi)).toBe(40);
  // The "Hôm nay" page counts it for the manager of the branch, and for nobody asking about another branch.
  const today = async (who: Session, body = {}) =>
    (await json(await post(who, '/trangChu/homNay', body))).data.goi40;
  expect(await today(managerA.session)).toEqual({ sapDenHan: 0, quaHan: 1 });
  expect(await today(admin, { coSoId: ids.coSoB })).toEqual({
    sapDenHan: 0,
    quaHan: 0,
  });

  expect((await post(keToan.session, CONVERT, { goiHocId: pack })).status).toBe(
    403,
  );

  // The preview changes nothing.
  const preview = await json(
    await post(managerA.session, CONVERT, { goiHocId: pack, xemTruoc: true }),
  );
  expect(preview.data).toMatchObject({
    xemTruoc: true,
    soBuoi: 20,
    hocPhi: 3_000_000,
    daThu: 3_000_000,
    tienSachPhaiNop: 200_000,
    conNo: 200_000,
    quaCu: 'Bộ domino',
    quaMoi: 'Bộ cờ',
  });
  expect(Number((await packageRow(connection, pack)).soBuoi)).toBe(40);

  const done = await post(managerA.session, CONVERT, { goiHocId: pack });
  expect(done.status).toBe(200);
  const row = await packageRow(connection, pack);
  expect(Number(row.soBuoi)).toBe(20);
  expect(Number(row.thanhTien)).toBe(3_000_000);
  expect(Number(row.tienSach)).toBe(200_000);
  expect(row.qua).toBe('Bộ cờ');
  expect(Number(row.giaTriSachMien)).toBe(0);
  expect(row.soNgayHanNop).toBeNull();
  expect(row.hanNopDot2).toBeNull();
  expect(row.chuyenGoi20BoiId).toBeTruthy();
  expect((await post(admin, CONVERT, { goiHocId: pack })).status).toBe(400);
  expect((await json(await post(admin, LIST, {}))).data.goi).toHaveLength(0);

  // The parent pays the 200.000 of books like for a 20: no new session, and the books go to the book fund.
  const books = await json(await pay(admin, pack, 200_000));
  expect(books.data).toMatchObject({ tienSach: 200_000, soBuoi: 0, conNo: 0 });
  const fund = await connection.query
    .selectFrom('eduNopSach')
    .select('soTien')
    .where('hocVienId', '=', ids.hocVienA)
    .execute();
  expect(fund.reduce((sum, r) => sum + Number(r.soTien), 0)).toBe(200_000);
});

test('an overdue 40 that was paid up before the button stays a 40, and one with a second payment is not converted', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const paidUp = await sellForty(admin, ids.hocVienA);
  await pay(admin, paidUp, 3_000_000);
  await makeOverdue(connection, paidUp);
  expect((await pay(admin, paidUp, 2_500_000)).status).toBe(201);
  const refused = await post(admin, CONVERT, { goiHocId: paidUp });
  expect(refused.status).toBe(400);
  expect(await bodyText(refused)).toContain('EDU_FORTY_ALREADY_PAID');
  expect(Number((await packageRow(connection, paidUp)).soBuoi)).toBe(40);
  expect((await json(await post(admin, LIST, {}))).data.goi).toHaveLength(0);

  const part = await sellForty(admin, ids.hocVienA);
  await pay(admin, part, 3_000_000);
  expect((await pay(admin, part, 500_000)).status).toBe(201);
  await makeOverdue(connection, part);
  const partial = await post(admin, CONVERT, { goiHocId: part });
  expect(partial.status).toBe(400);
  expect(await bodyText(partial)).toContain(
    'EDU_CONVERT_NEEDS_FIRST_INSTALMENT_ONLY',
  );
});

test('the gift is handed over once the package is paid up, voiding reminds to collect it, and gifts are never money', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const fundResponse = await post(admin, NEW_FUND, {
    ten: 'Tiền mặt A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
    ngayBatDau: START,
    soDuDau: 0,
  });
  expect(fundResponse.status).toBe(201);
  const fund = (await json(fundResponse)).data.id as number;
  const pack = await sellForty(admin, ids.hocVienA);
  await pay(admin, pack, 3_000_000);

  const early = await post(admin, GIFT, { goiHocId: pack });
  expect(early.status).toBe(400);
  expect(await bodyText(early)).toContain('EDU_PACKAGE_NOT_PAID_UP');

  const last = await json(await pay(admin, pack, 2_500_000));
  expect((await post(admin, GIFT, { goiHocId: pack })).status).toBe(200);
  const twice = await post(admin, GIFT, { goiHocId: pack });
  expect(twice.status).toBe(400);
  expect(await bodyText(twice)).toContain('EDU_GIFT_ALREADY_HANDED');

  // Voiding the last payment only reminds to take the gift back.
  const voided = await json(
    await post(admin, VOID, { id: last.data.id, lyDo: 'Ghi nhầm số tiền' }),
  );
  expect(voided.data.nhacThuLaiQua).toBe(true);

  // The cost of the gift (100.000) and of the waived books (300.000) is a report, not a cash-book entry.
  const cost = await json(await post(admin, COST, {}));
  expect(cost.data.thang).toEqual([
    {
      thang: todayVn().slice(0, 7),
      soGoi: 1,
      giaTriQua: 100_000,
      giaTriSachMien: 300_000,
    },
  ]);
  const entries = await connection.query
    .selectFrom('eduSoQuy')
    .select(['soTien', 'nguon'])
    .execute();
  expect(entries.every((e) => e.nguon === 'thanh_toan')).toBe(true);
  const funds = await json(await post(admin, FUNDS, {}));
  expect(
    funds.data.quy.find((f: { id: number }) => f.id === fund).soDu,
  ).toBeLessThanOrEqual(3_000_000);
});
