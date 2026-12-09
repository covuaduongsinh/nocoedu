import { describe, expect } from 'vitest';

import { moveBalance } from '../../server/edu/balance.js';
import {
  splitInstalment,
  totalDueOf,
  type InstalmentPackage,
} from '../../server/edu/thu-dot.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const SELL = '/goiHoc/taoMoi';
const PAY = '/thanhToan/ghiNhan';
const INSTALMENT = '/thanhToan/thuDot';
const VOID = '/thanhToan/huy';
const LIST = '/goiHoc/dotThu';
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
  const hlvA = await userWithRole(testApp, admin, 'td-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'td-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'td-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'td-kt', 'edu_ke_toan');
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
  await setBalance(connection, ids.hocVienA, 0);
  return { admin, hlvA, keToan, ids };
}

const setBalance = (connection: Q, hocVienId: number, soBuoiConLai: number) =>
  connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai })
    .where('id', '=', hocVienId)
    .execute();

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

/** A 20-session package of the list (3.000.000 of tuition + 200.000 of books) sold to be paid in instalments. */
async function sellTwenty(
  session: Session,
  hocVienId: number,
  chiaDot = true,
): Promise<number> {
  const sold = await post(session, SELL, { hocVienId, soBuoi: 20, chiaDot });
  expect(sold.status).toBe(201);
  return (await json(sold)).data.id as number;
}

const instalment = (
  session: Session,
  goiHocId: number,
  soTien: number,
  extra: Record<string, unknown> = {},
) =>
  post(session, INSTALMENT, {
    goiHocId,
    soTien,
    hinhThuc: 'tien_mat',
    ...extra,
  });

const rowsOf = (connection: Q, goiHocId: number) =>
  connection.query
    .selectFrom('eduDotThu')
    .select(['thuTu', 'soBuoi', 'hocPhi', 'tienSach', 'trangThai'])
    .where('goiHocId', '=', goiHocId)
    .orderBy('thuTu')
    .execute();

describe('splitInstalment', () => {
  const twenty: InstalmentPackage = {
    soBuoi: 20,
    donGia: 150_000,
    thanhTien: 3_000_000,
    tienSach: 200_000,
  };

  test('the first money pays the books, the rest is tuition divided by the unit price', () => {
    expect(totalDueOf(twenty)).toBe(3_200_000);
    expect(
      splitInstalment(
        twenty,
        { paid: 0, bookPaid: 0, allocated: 0 },
        1_700_000,
      ),
    ).toMatchObject({
      tienSach: 200_000,
      hocPhi: 1_500_000,
      soBuoi: 10,
      conNo: 1_500_000,
      cuoi: false,
    });
  });

  test('the instalment that finishes the package gets every session that is left', () => {
    expect(
      splitInstalment(
        twenty,
        { paid: 1_700_000, bookPaid: 200_000, allocated: 10 },
        1_500_000,
      ),
    ).toMatchObject({ soBuoi: 10, conNo: 0, cuoi: true, tienSach: 0 });
    // A part that is not a whole number of sessions rounds down; the last part makes up for it.
    const odd = splitInstalment(
      twenty,
      { paid: 0, bookPaid: 0, allocated: 0 },
      1_000_000,
    );
    expect(odd.soBuoi).toBe(5);
    expect(
      splitInstalment(
        twenty,
        { paid: 1_000_000, bookPaid: 200_000, allocated: 5 },
        2_200_000,
      ),
    ).toMatchObject({ soBuoi: 15, cuoi: true });
  });

  test('money below the book money unlocks no session', () => {
    expect(
      splitInstalment(twenty, { paid: 0, bookPaid: 0, allocated: 0 }, 150_000),
    ).toMatchObject({ tienSach: 150_000, hocPhi: 0, soBuoi: 0 });
  });
});

test('a package of 20 paid in two instalments runs through (1.700.000 → 10 sessions, 1.500.000 → 10 sessions)', async ({
  testApp,
  connection,
}) => {
  const { admin, keToan, ids } = await setup(testApp, connection);
  const pack = await sellTwenty(keToan.session, ids.hocVienA);
  // Selling credits nothing: the sessions come with the instalments.
  expect(await balanceOf(connection, ids.hocVienA)).toBe(0);

  const first = await json(await instalment(keToan.session, pack, 1_700_000));
  expect(first.data).toMatchObject({
    soPhieu: 'BL-000001',
    thuTu: 1,
    soBuoi: 10,
    trangThai: 'da_cong',
    soBuoiConLai: 10,
    conNo: 1_500_000,
  });
  expect(await balanceOf(connection, ids.hocVienA)).toBe(10);

  // The second instalment is paid while 10 sessions remain: it waits.
  const second = await json(await instalment(keToan.session, pack, 1_500_000));
  expect(second.data).toMatchObject({
    thuTu: 2,
    soBuoi: 10,
    trangThai: 'cho_cong',
    choCong: 10,
    conNo: 0,
  });
  expect(await balanceOf(connection, ids.hocVienA)).toBe(10);
  expect(await rowsOf(connection, pack)).toEqual([
    {
      thuTu: 1,
      soBuoi: 10,
      hocPhi: 1_500_000,
      tienSach: 200_000,
      trangThai: 'da_cong',
    },
    {
      thuTu: 2,
      soBuoi: 10,
      hocPhi: 1_500_000,
      tienSach: 0,
      trangThai: 'cho_cong',
    },
  ]);

  // The cash book and the file of the student see both payments; the tuition owed is 0 and 10 sessions wait.
  const profile = await json(
    await post(admin, PROFILE, { hocVienId: ids.hocVienA }),
  );
  expect(profile.data.tongHop.soBuoiChoCong).toBe(10);
  expect(profile.data.tongHop.tongConNoHocPhi).toBe(0);
  const listed = await json(
    await post(keToan.session, LIST, { goiHocId: pack }),
  );
  expect(listed.data).toMatchObject({
    chiaDot: true,
    phaiThu: 3_200_000,
    daThu: 3_200_000,
    conNo: 0,
    choCong: 10,
  });
});

test('the waiting instalment is credited when attendance runs the balance out, exactly once', async ({
  testApp,
  connection,
}) => {
  const { keToan, ids } = await setup(testApp, connection);
  const pack = await sellTwenty(keToan.session, ids.hocVienA);
  await instalment(keToan.session, pack, 1_700_000);
  await instalment(keToan.session, pack, 1_500_000);

  // Nine sessions are taught: the balance is 1 and the instalment still waits.
  await moveBalance(connection, {
    hocVienId: ids.hocVienA,
    before: 10,
    after: 1,
    reason: 'diem_danh',
    userId: keToan.id,
  });
  expect((await rowsOf(connection, pack))[1]?.trangThai).toBe('cho_cong');

  // The tenth: the balance reaches 0 and the next 10 sessions are credited.
  await moveBalance(connection, {
    hocVienId: ids.hocVienA,
    before: 1,
    after: 0,
    reason: 'diem_danh',
    userId: keToan.id,
  });
  expect(await balanceOf(connection, ids.hocVienA)).toBe(10);
  expect((await rowsOf(connection, pack))[1]?.trangThai).toBe('da_cong');

  // Another move down to 0 finds nothing waiting: nothing is added again.
  await moveBalance(connection, {
    hocVienId: ids.hocVienA,
    before: 10,
    after: 0,
    reason: 'diem_danh',
    userId: keToan.id,
  });
  expect(await balanceOf(connection, ids.hocVienA)).toBe(0);
});

test('two attendance rows at once credit the waiting instalment once', async ({
  testApp,
  connection,
}) => {
  const { keToan, ids } = await setup(testApp, connection);
  const pack = await sellTwenty(keToan.session, ids.hocVienA);
  await instalment(keToan.session, pack, 1_700_000);
  await instalment(keToan.session, pack, 1_500_000);
  await setBalance(connection, ids.hocVienA, 1);

  const move = () =>
    moveBalance(connection, {
      hocVienId: ids.hocVienA,
      before: 1,
      after: 0,
      reason: 'diem_danh',
      userId: keToan.id,
    });
  const outcomes = await Promise.allSettled([move(), move()]);
  // Only one move can start from a balance of 1; the other is a conflict and writes nothing.
  expect(outcomes.filter((o) => o.status === 'fulfilled')).toHaveLength(1);
  expect(await balanceOf(connection, ids.hocVienA)).toBe(10);
  const credits = await connection.query
    .selectFrom('eduSoDuNhatKy')
    .select('thayDoi')
    .where('lyDo', '=', 'cong_dot')
    .where('goiHocId', '=', pack)
    .execute();
  // One credit for the first instalment (at collection) and one for the second.
  expect(credits).toHaveLength(2);
});

test('an instalment paid while the balance is 0 or below is credited at once and makes up the debt of sessions', async ({
  testApp,
  connection,
}) => {
  const { keToan, ids } = await setup(testApp, connection);
  const pack = await sellTwenty(keToan.session, ids.hocVienA);
  await instalment(keToan.session, pack, 1_700_000);
  // The student used 12 sessions on credit: the balance is -2 when the second instalment arrives.
  await setBalance(connection, ids.hocVienA, -2);
  const second = await json(await instalment(keToan.session, pack, 1_500_000));
  expect(second.data).toMatchObject({
    trangThai: 'da_cong',
    soBuoiConLai: 8,
    choCong: 0,
  });
  expect(await balanceOf(connection, ids.hocVienA)).toBe(8);
});

test('a payment more than what is owed is refused, the preview writes nothing, and the ordinary payment is refused', async ({
  testApp,
  connection,
}) => {
  const { keToan, ids } = await setup(testApp, connection);
  const pack = await sellTwenty(keToan.session, ids.hocVienA);

  const over = await instalment(keToan.session, pack, 3_200_001);
  expect(over.status).toBe(400);
  expect(await bodyText(over)).toContain('EDU_OVERPAYMENT');

  const preview = await instalment(keToan.session, pack, 1_700_000, {
    xemTruoc: true,
  });
  expect(preview.status).toBe(200);
  expect((await json(preview)).data).toMatchObject({
    xemTruoc: true,
    thuTu: 1,
    tienSach: 200_000,
    hocPhi: 1_500_000,
    soBuoi: 10,
    congNgay: true,
  });
  expect(await rowsOf(connection, pack)).toHaveLength(0);
  expect(
    await connection.query.selectFrom('eduThanhToan').select('id').execute(),
  ).toHaveLength(0);

  // A package sold in instalments is not collected with the ordinary payment; one that is not, is not collected here.
  const ordinary = await post(keToan.session, PAY, {
    goiHocId: pack,
    soTien: 100_000,
    hinhThuc: 'tien_mat',
  });
  expect(ordinary.status).toBe(400);
  expect(await bodyText(ordinary)).toContain('EDU_USE_INSTALMENTS');
  const plain = await sellTwenty(keToan.session, ids.hocVienA, false);
  const wrong = await instalment(keToan.session, plain, 100_000);
  expect(wrong.status).toBe(400);
  expect(await bodyText(wrong)).toContain('EDU_NOT_INSTALMENT_PACKAGE');
});

test('two payments at once never take more than the package owes', async ({
  testApp,
  connection,
}) => {
  const { keToan, ids } = await setup(testApp, connection);
  const pack = await sellTwenty(keToan.session, ids.hocVienA);
  const answers = await Promise.all([
    instalment(keToan.session, pack, 2_000_000),
    instalment(keToan.session, pack, 2_000_000),
  ]);
  const done = answers.filter((answer) => answer.status === 201);
  expect(done.length).toBeLessThanOrEqual(1);
  const paid = await connection.query
    .selectFrom('eduThanhToan')
    .select('soTien')
    .where('goiHocId', '=', pack)
    .execute();
  expect(
    paid.reduce((sum, row) => sum + Number(row.soTien), 0),
  ).toBeLessThanOrEqual(3_200_000);
});

test('voiding an instalment: only the latest one, a waiting one leaves the queue, a credited one gives its sessions back', async ({
  testApp,
  connection,
}) => {
  const { admin, keToan, ids } = await setup(testApp, connection);
  const pack = await sellTwenty(keToan.session, ids.hocVienA);
  const first = await json(await instalment(keToan.session, pack, 1_700_000));
  const second = await json(await instalment(keToan.session, pack, 1_500_000));

  // The earlier instalment cannot be voided while a later one stands.
  const early = await post(admin, VOID, {
    id: first.data.id,
    lyDo: 'Ghi nhầm',
  });
  expect(early.status).toBe(400);
  expect(await bodyText(early)).toContain('EDU_VOID_LATEST_INSTALMENT_FIRST');

  // The waiting one: no session was added, none is taken back.
  const voidSecond = await json(
    await post(admin, VOID, { id: second.data.id, lyDo: 'Ghi nhầm' }),
  );
  expect(voidSecond.data.soDuAm).toBe(false);
  expect(await balanceOf(connection, ids.hocVienA)).toBe(10);
  expect((await rowsOf(connection, pack))[1]?.trangThai).toBe('da_huy');

  // The credited one: its 10 sessions leave, and when some were already taught the balance goes below 0 (a warning).
  await setBalance(connection, ids.hocVienA, 4);
  const voidFirst = await json(
    await post(admin, VOID, { id: first.data.id, lyDo: 'Ghi nhầm' }),
  );
  expect(voidFirst.data.soDuAm).toBe(true);
  expect(await balanceOf(connection, ids.hocVienA)).toBe(-6);

  // The number of an instalment is never reused: collecting again makes instalment 3, and the debt is back to the full price.
  const again = await json(await instalment(keToan.session, pack, 1_700_000));
  expect(again.data).toMatchObject({ thuTu: 3, soBuoi: 10 });
});

test('a coach cannot collect, an accountant can', async ({
  testApp,
  connection,
}) => {
  const { hlvA, keToan, ids } = await setup(testApp, connection);
  const pack = await sellTwenty(keToan.session, ids.hocVienA);
  expect((await instalment(hlvA.session, pack, 1_700_000)).status).toBe(403);
  expect((await post(hlvA.session, LIST, { goiHocId: pack })).status).toBe(403);
  expect((await instalment(keToan.session, pack, 1_700_000)).status).toBe(201);
});
