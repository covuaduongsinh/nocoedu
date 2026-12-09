import { expect } from 'vitest';

import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

type BangJson = {
  data?: Record<string, unknown>[];
  meta?: { total?: number; page?: number; pageSize?: number };
  error?: { reason?: string };
};

test('table views enforce NocoEdu scopes, allow-listed filters/sorts, and per-user views', async ({
  testApp,
  connection,
  request,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'tv-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'tv-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'tv-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });

  // Unauthenticated access to /hocVien/bang is rejected with 401.
  const anonRes = await request('/hocVien/bang');
  expect(anonRes.status).toBe(401);

  // Branch manager only sees their own branch's students.
  const mgrRes = await managerA.session.fetch(
    '/hocVien/bang?page=1&pageSize=20',
  );
  expect(mgrRes.status).toBe(200);
  const mgrBody = (await mgrRes.json()) as BangJson;
  expect(mgrBody.data?.length).toBeGreaterThan(0);
  expect(mgrBody.data?.every((row) => Number(row.coSoId) === ids.coSoA)).toBe(
    true,
  );

  // Filtering on a non-allow-listed personal field such as ngaySinh is rejected with 400.
  const badFilter = encodeURIComponent(
    JSON.stringify([{ field: 'ngaySinh', op: 'eq', value: '2016-01-01' }]),
  );
  const rejectedRes = await admin.fetch(`/hocVien/bang?filter=${badFilter}`);
  expect(rejectedRes.status).toBe(400);
  const rejectedBody = (await rejectedRes.json()) as BangJson;
  expect(rejectedBody.error?.reason).toBe('TABLE_VIEW_FIELD_NOT_ALLOWED');

  // Create a package + payment and query /thanhToan/bang with month and enriched student fields.
  const createdStudent = await post(admin, '/hocVien/taoMoi', {
    hoTen: 'Học viên Bảng Biểu',
    namSinh: 2015,
    coSoId: ids.coSoA,
    lopId: ids.lopA,
  });
  expect(createdStudent.status).toBe(201);
  const { id: studentId } = (
    (await createdStudent.json()) as {
      data: { id: number };
    }
  ).data;

  const packRes = await post(admin, '/goiHoc/taoMoi', {
    hocVienId: studentId,
    soBuoi: 10,
    donGia: 150000,
    ngayMua: '2026-12-01',
  });
  expect(packRes.status).toBe(201);
  const { id: goiHocId } = ((await packRes.json()) as { data: { id: number } })
    .data;

  const payRes = await post(admin, '/thanhToan/ghiNhan', {
    goiHocId,
    soTien: 1000000,
    hinhThuc: 'chuyen_khoan',
    ngay: '2026-12-05',
    noiDungCk: 'TV CHECK 1205',
  });
  expect(payRes.status).toBe(201);

  const payListRes = await admin.fetch(
    '/thanhToan/bang?thang=2026-12&search=TV%20CHECK',
  );
  expect(payListRes.status).toBe(200);
  const payListBody = (await payListRes.json()) as BangJson;
  expect(payListBody.meta?.total).toBe(1);
  expect(payListBody.data?.[0]?.noiDungCk).toBe('TV CHECK 1205');
  expect(payListBody.data?.[0]?.hocVienTen).toBe('Học viên Bảng Biểu');

  // Table views settings endpoint reads and saves personal settings for edu.hocVien.
  const settingsRes = await admin.fetch('/tableViewSettings?table=edu.hocVien');
  expect(settingsRes.status).toBe(200);
  const saveRes = await admin.fetch('/tableViewSettings', {
    method: 'PUT',
    headers: jsonHeaders(),
    body: JSON.stringify({
      table: 'edu.hocVien',
      config: {
        version: 1,
        columns: [
          { id: 'ma', visible: true },
          { id: 'hoTen', visible: true },
          { id: 'namSinh', visible: false },
        ],
        freezeFirst: true,
        sort: [{ id: 'hoTen', desc: false }],
        filters: [],
        density: 'compact',
        pageSize: 50,
      },
    }),
  });
  expect(saveRes.status).toBe(200);
});
