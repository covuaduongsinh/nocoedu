import { expect } from 'vitest';

import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

/**
 * Sensitive actions in one list for the administrator only (V-20). Made-up names only.
 */
test('lists cancellations and a cash difference for the administrator, and for nobody else', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const keToan = await userWithRole(testApp, admin, 'nc-kt', 'edu_ke_toan');
  const managerA = await userWithRole(
    testApp,
    admin,
    'nc-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, { managerA: managerA.id });
  const q = (connection as any).query;
  await q.deleteFrom('eduBoDem').allowAllRows().execute();
  const opened = await post(admin, '/soQuy/quy/taoMoi', {
    ngayBatDau: '2027-01-01',
    soDuDau: 500_000,
    ten: 'Két A',
    loai: 'tien_mat',
    coSoId: ids.coSoA,
  });
  const quyId = ((await opened.json()) as { data: { id: number } }).data.id;
  const counted = await managerA.session.fetch('/soQuy/demQuy/ghi', {
    method: 'POST',
    headers: {
      ...jsonHeaders(),
      'idempotency-key': `${Date.now()}.${crypto.randomUUID()}`,
    },
    body: JSON.stringify({ quyId, soDem: 470_000, lyDo: 'Thiếu tiền lẻ' }),
  });
  expect(counted.status).toBe(200);
  const reopened = async (thang: string, moLuc: Date) => {
    await q
      .insertInto('eduKhoaThang')
      .values({
        thang,
        khoaBoiId: 'x',
        khoaLuc: moLuc,
        moBoiId: keToan.id,
        moLuc,
        lyDoMo: `Sửa ${thang}`,
      })
      .execute();
  };
  await reopened('2027-02', new Date(Date.now() - 86_400_000));
  // Older than 30 days: left out.
  await reopened('2027-01', new Date(Date.now() - 31 * 86_400_000));

  const response = await post(admin, '/baoCao/xem', { loai: 'viecNhayCam' });
  expect(response.status).toBe(200);
  const rows = (
    (await response.json()) as { data: { rows: Record<string, unknown>[] } }
  ).data.rows;
  expect(rows.map((row) => [row.ma, row.doiTuong, row.soTienViec])).toEqual([
    ['lechQuy', 'Két A', -30_000],
    ['moThangQuy', '2027-02', null],
  ]);
  expect(rows[0]).toMatchObject({ lyDoViec: 'Thiếu tiền lẻ' });

  for (const who of [keToan.session, managerA.session])
    expect(
      (await post(who, '/baoCao/xem', { loai: 'viecNhayCam' })).status,
    ).toBe(403);
});
