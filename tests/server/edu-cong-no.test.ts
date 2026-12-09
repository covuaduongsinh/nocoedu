import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const SELL = '/goiHoc/taoMoi';
const PAY = '/thanhToan/ghiNhan';
const LIST = '/congNo/danhSach';
const ENTER = '/congNo/nhapConNo';
const PROFILE = '/hocVien/hoSo360';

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
  const hlvA = await userWithRole(testApp, admin, 'cn-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'cn-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'cn-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'cn-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  await connection.query.deleteFrom('eduBoDem').allowAllRows().execute();
  await connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: 0 })
    .allowAllRows()
    .execute();
  return { admin, hlvA, managerA, keToan, ids };
}

async function sell(
  session: Session,
  hocVienId: number,
  soBuoi: number,
): Promise<number> {
  const sold = await post(session, SELL, { hocVienId, soBuoi });
  expect(sold.status).toBe(201);
  return (await json(sold)).data.id as number;
}

/** A 20-session package that looks like one loaded from Lark. */
async function larkPackage(
  session: Session,
  connection: Q,
  hocVienId: number,
): Promise<number> {
  const id = await sell(session, hocVienId, 20);
  await connection.query
    .updateTable('eduGoiHoc')
    .set({ ghiChu: 'chuyen_tu_lark', loai: 'mua' })
    .where('id', '=', id)
    .execute();
  return id;
}

const balanceOf = async (connection: Q, hocVienId: number): Promise<number> =>
  Number(
    (
      await connection.query
        .selectFrom('eduHocVien')
        .select('soBuoiConLai')
        .where('id', '=', hocVienId)
        .executeTakeFirstOrThrow()
    ).soBuoiConLai,
  );

test('a package that is not fully paid is on the debt list with what it owes, largest first', async ({
  testApp,
  connection,
}) => {
  const { keToan, ids } = await setup(testApp, connection);
  const small = await sell(keToan.session, ids.hocVienA, 10);
  const big = await sell(keToan.session, ids.hocVienB, 20);
  await post(keToan.session, PAY, {
    goiHocId: small,
    soTien: 500_000,
    hinhThuc: 'tien_mat',
  });
  const listed = await json(await post(keToan.session, LIST, {}));
  expect(listed.data.tong).toBe(2);
  expect(listed.data.tongNo).toBe(1_000_000 + 3_000_000);
  expect(listed.data.goi.map((g: { goiHocId: number }) => g.goiHocId)).toEqual([
    big,
    small,
  ]);
  expect(listed.data.goi[1]).toMatchObject({
    phaiThu: 1_500_000,
    daThu: 500_000,
    conNo: 1_000_000,
    tuLark: false,
    daNhapNo: false,
  });
  // Paid in full: it leaves the list.
  await post(keToan.session, PAY, {
    goiHocId: small,
    soTien: 1_000_000,
    hinhThuc: 'tien_mat',
  });
  const after = await json(await post(keToan.session, LIST, {}));
  expect(after.data.tong).toBe(1);
});

test('only who may see money reads the list; a branch manager sees their own branch only', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, managerA, ids } = await setup(testApp, connection);
  await sell(admin, ids.hocVienA, 10);
  await sell(admin, ids.hocVienB, 10);
  expect((await post(hlvA.session, LIST, {})).status).toBe(403);
  const own = await json(await post(managerA.session, LIST, {}));
  expect(own.data.tong).toBe(1);
  expect(own.data.goi[0].hocVienId).toBe(ids.hocVienA);
});

test('entering "còn nợ" keeps the sessions, writes no payment and no cash-book entry, and the rest is collected without sessions', async ({
  testApp,
  connection,
}) => {
  const { admin, keToan, ids } = await setup(testApp, connection);
  const pack = await larkPackage(keToan.session, connection, ids.hocVienA);
  // The Lark import had added the sessions of the package.
  await connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: 12 })
    .where('id', '=', ids.hocVienA)
    .execute();

  // The preview writes nothing.
  const preview = await json(
    await post(keToan.session, ENTER, {
      goiHocId: pack,
      conNo: 1_000_000,
      xemTruoc: true,
    }),
  );
  expect(preview.data).toMatchObject({
    xemTruoc: true,
    phaiThu: 3_000_000,
    daThuTruoc: 2_000_000,
    conNo: 1_000_000,
  });
  const untouched = await connection.query
    .selectFrom('eduGoiHoc')
    .select('daThuTruoc')
    .where('id', '=', pack)
    .executeTakeFirstOrThrow();
  expect(Number(untouched.daThuTruoc)).toBe(0);

  const entered = await post(keToan.session, ENTER, {
    goiHocId: pack,
    conNo: 1_000_000,
  });
  expect(entered.status).toBe(200);
  expect(await balanceOf(connection, ids.hocVienA)).toBe(12);
  expect(
    await connection.query.selectFrom('eduThanhToan').select('id').execute(),
  ).toHaveLength(0);
  expect(
    await connection.query.selectFrom('eduSoQuy').select('id').execute(),
  ).toHaveLength(0);

  // The list and the student file now say 1.000.000 is owed.
  const listed = await json(await post(keToan.session, LIST, { tuLark: true }));
  expect(listed.data.goi[0]).toMatchObject({
    goiHocId: pack,
    daThu: 2_000_000,
    conNo: 1_000_000,
    tuLark: true,
    daNhapNo: true,
  });
  const profile = await json(
    await post(admin, PROFILE, { hocVienId: ids.hocVienA }),
  );
  expect(profile.data.tongHop.tongConNoHocPhi).toBe(1_000_000);

  // Collecting the rest: more than what is left is refused; the exact amount closes the debt and adds no session.
  const over = await post(keToan.session, PAY, {
    goiHocId: pack,
    soTien: 1_000_001,
    hinhThuc: 'tien_mat',
  });
  expect(over.status).toBe(400);
  expect(await bodyText(over)).toContain('EDU_OVERPAYMENT');
  const rest = await post(keToan.session, PAY, {
    goiHocId: pack,
    soTien: 1_000_000,
    hinhThuc: 'tien_mat',
  });
  expect(rest.status).toBe(201);
  expect(await balanceOf(connection, ids.hocVienA)).toBe(12);
  const done = await json(await post(keToan.session, LIST, {}));
  expect(done.data.tong).toBe(0);
});

test('a debt is entered once, never more than what is left, and not for a package paid in instalments', async ({
  testApp,
  connection,
}) => {
  const { keToan, hlvA, ids } = await setup(testApp, connection);
  const pack = await larkPackage(keToan.session, connection, ids.hocVienA);
  await post(keToan.session, PAY, {
    goiHocId: pack,
    soTien: 500_000,
    hinhThuc: 'tien_mat',
  });
  // More than what is left (3.000.000 − 500.000).
  const tooMuch = await post(keToan.session, ENTER, {
    goiHocId: pack,
    conNo: 2_500_001,
  });
  expect(tooMuch.status).toBe(400);
  expect(await bodyText(tooMuch)).toContain('EDU_DEBT_MORE_THAN_DUE');
  expect(
    (await post(hlvA.session, ENTER, { goiHocId: pack, conNo: 1 })).status,
  ).toBe(403);

  expect(
    (await post(keToan.session, ENTER, { goiHocId: pack, conNo: 1_500_000 }))
      .status,
  ).toBe(200);
  const again = await post(keToan.session, ENTER, {
    goiHocId: pack,
    conNo: 1_000_000,
  });
  expect(again.status).toBe(400);
  expect(await bodyText(again)).toContain('EDU_DEBT_ALREADY_ENTERED');

  const instalments = await post(keToan.session, SELL, {
    hocVienId: ids.hocVienA,
    soBuoi: 20,
    chiaDot: true,
  });
  const instalmentId = (await json(instalments)).data.id as number;
  const refused = await post(keToan.session, ENTER, {
    goiHocId: instalmentId,
    conNo: 100_000,
  });
  expect(refused.status).toBe(400);
  expect(await bodyText(refused)).toContain('EDU_DEBT_IS_INSTALMENTS');
});
