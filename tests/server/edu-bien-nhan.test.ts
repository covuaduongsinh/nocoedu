import { expect } from 'vitest';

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
const RECEIPT = '/thanhToan/bienNhan';

type Q = Parameters<typeof seedSchool>[0];

const json = async <T = Record<string, any>>(response: Response): Promise<T> =>
  (await response.json()) as T;

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Q,
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'bn-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'bn-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'bn-ql-a',
    'edu_quan_ly_co_so',
  );
  const managerB = await userWithRole(
    testApp,
    admin,
    'bn-ql-b',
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
  return { admin, hlvA, managerA, managerB, ids };
}

test('the receipt of the first instalment of a 40 shows tuition, the waived books, the gift, the words and the debt', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const sold = await post(admin, SELL, { hocVienId: ids.hocVienA, soBuoi: 40 });
  const goiHocId = (await json(sold)).data.id as number;
  const paid = await json(
    await post(admin, INSTALMENT, {
      goiHocId,
      soTien: 3_000_000,
      hinhThuc: 'tien_mat',
    }),
  );

  const receipt = await json(await post(admin, RECEIPT, { id: paid.data.id }));
  expect(receipt.data).toMatchObject({
    soPhieu: paid.data.soPhieu,
    soTien: 3_000_000,
    soTienBangChu: 'Ba triệu đồng',
    daHuy: false,
    daThu: 3_000_000,
    conNo: 2_500_000,
    hinhThuc: 'tien_mat',
    goi: { soBuoi: 40, dot: 1, tietKiem: 500_000 },
  });
  expect(receipt.data.goi.hanNopDot2).toBeTruthy();
  expect(receipt.data.hocVien).toMatchObject({ hoTen: expect.any(String) });
  // Tuition, the waived books (worth 300.000) and the gift (worth 100.000, 0 dong).
  expect(
    receipt.data.dong.map((l: Record<string, unknown>) => [
      l.loai,
      l.soTien,
      l.giaTri,
    ]),
  ).toEqual([
    ['hocPhi', 3_000_000, 0],
    ['sachMien', 0, 300_000],
    ['qua', 0, 100_000],
  ]);
  // No address of the branch, no tax code and no sessions left on the sheet.
  const text = JSON.stringify(receipt.data);
  expect(text).not.toMatch(/diaChi|maSoThue|soBuoiConLai/);
});

test('a 20 shows its books as a line of money, and a voided payment says so', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const sold = await post(admin, SELL, {
    hocVienId: ids.hocVienA,
    soBuoi: 20,
    chiaDot: true,
  });
  const goiHocId = (await json(sold)).data.id as number;
  const paid = await json(
    await post(admin, INSTALMENT, {
      goiHocId,
      soTien: 1_700_000,
      hinhThuc: 'chuyen_khoan',
    }),
  );
  const receipt = await json(await post(admin, RECEIPT, { id: paid.data.id }));
  expect(receipt.data.soTienBangChu).toBe('Một triệu bảy trăm nghìn đồng');
  expect(
    receipt.data.dong.map((l: Record<string, unknown>) => [
      l.loai,
      l.soTien,
      l.giaTri,
    ]),
  ).toEqual([
    ['hocPhi', 1_500_000, 0],
    ['sach', 200_000, 0],
    ['qua', 0, 200_000],
  ]);
  expect(receipt.data.goi.tietKiem).toBeNull();
  expect(receipt.data.conNo).toBe(1_500_000);

  await post(admin, VOID, { id: paid.data.id, lyDo: 'Ghi nhầm số tiền' });
  const voided = await json(await post(admin, RECEIPT, { id: paid.data.id }));
  expect(voided.data.daHuy).toBe(true);
});

test('the receipt follows the policies: a payment of another branch is not found, an unknown one neither', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, managerB, ids } = await setup(testApp, connection);
  const sold = await post(admin, SELL, { hocVienId: ids.hocVienA, soBuoi: 10 });
  const goiHocId = (await json(sold)).data.id as number;
  // A 10-session package is paid with the plain payment route.
  const plain = await json(
    await post(admin, '/thanhToan/ghiNhan', {
      goiHocId,
      soTien: 1_500_000,
      hinhThuc: 'tien_mat',
    }),
  );
  const id = plain.data.id as number;
  expect((await post(managerA.session, RECEIPT, { id })).status).toBe(200);
  expect([403, 404]).toContain(
    (await post(managerB.session, RECEIPT, { id })).status,
  );
  expect((await post(admin, RECEIPT, { id: 9_999_999 })).status).toBe(404);
  expect((await post(admin, RECEIPT, { id: 'abc' })).status).toBe(400);
});
