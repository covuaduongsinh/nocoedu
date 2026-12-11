import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// V-17: one press drafts the monthly comment of every student of a class who has none. Every name is made up.

test('drafts the missing comments of a class once, overwriting none and publishing none', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'cl-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'cl-hlv-b', 'edu_hlv');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: hlvB.id,
  });
  const q = connection.query;
  const student = async (ma: string, hoTen: string): Promise<number> => {
    await q
      .insertInto('eduHocVien')
      .values({
        ma,
        hoTen,
        namSinh: 2016,
        levelKey: 'tot',
        levelOrder: 1,
        lopId: ids.lopA,
        coSoId: ids.coSoA,
      })
      .execute();
    const row = await q
      .selectFrom('eduHocVien')
      .select('id')
      .where('ma', '=', ma)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  const written = await student('HS-CL2', 'Học viên Mẫu Hai');
  const nobody = await student('HS-CL3', 'Học viên Mẫu Ba');
  await q
    .insertInto('eduBuoiHoc')
    .values({
      lopId: ids.lopA,
      ngay: '2026-11-02',
      gioBatDau: '17:30',
      gioKetThuc: '19:00',
      hlvId: hlvA.id,
      trangThai: 'da_diem_danh',
    })
    .execute();
  const session = Number(
    (
      await q
        .selectFrom('eduBuoiHoc')
        .select('id')
        .where('ngay', '=', '2026-11-02')
        .where('lopId', '=', ids.lopA)
        .executeTakeFirstOrThrow()
    ).id,
  );
  for (const hocVienId of [ids.hocVienA, written])
    await q
      .insertInto('eduDiemDanh')
      .values({ buoiHocId: session, hocVienId, trangThai: 'co_mat' })
      .execute();
  // Somebody else already wrote about the second student this month.
  expect(
    (
      await post(admin, '/nhanXet/luu', {
        hocVienId: written,
        thang: '2026-11',
        noiDung: 'Bản viết tay.',
      })
    ).status,
  ).toBe(201);

  const draft = () =>
    post(hlvA.session, '/nhanXet/nhapCaLop', {
      lopId: ids.lopA,
      thang: '2026-11',
    });
  const first = await draft();
  expect(first.status).toBe(200);
  expect(((await first.json()) as { data: unknown }).data).toEqual({
    taoMoi: 1,
    daCo: 1,
    thieuDuLieu: 1,
  });
  const second = await draft();
  expect(((await second.json()) as { data: unknown }).data).toEqual({
    taoMoi: 0,
    daCo: 2,
    thieuDuLieu: 1,
  });
  const rows = await q
    .selectFrom('eduNhanXetThang')
    .select(['hocVienId', 'noiDung', 'trangThai'])
    .where('thang', '=', '2026-11')
    .execute();
  expect(rows).toHaveLength(2);
  expect(rows.every((row) => row.trangThai === 'nhap')).toBe(true);
  expect(rows.find((row) => Number(row.hocVienId) === written)?.noiDung).toBe(
    'Bản viết tay.',
  );
  expect(rows.some((row) => Number(row.hocVienId) === nobody)).toBe(false);

  // The coach of another class drafts nothing here; a review that is not monthly is refused.
  const other = await post(hlvB.session, '/nhanXet/nhapCaLop', {
    lopId: ids.lopA,
    thang: '2026-11',
  });
  expect(other.status).toBe(404);
  expect(
    (
      await post(hlvA.session, '/nhanXet/nhapCaLop', {
        lopId: ids.lopA,
        thang: '2026-K1',
      })
    ).status,
  ).toBe(400);
});
