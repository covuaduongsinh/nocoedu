import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

type Sample = { loai: string; id: number; nhan: string };
type Groups = {
  data: { nhom: { nhom: string; soLuong: number; mau: Sample[] }[] };
};

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'dlt-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'dlt-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'dlt-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  const parent = async (ma: string, phone: string) => {
    await q
      .insertInto('eduPhuHuynh')
      .values({ ma, hoTen: `Phụ huynh ${ma}`, soDienThoai: phone })
      .execute();
    return Number(
      (
        await q
          .selectFrom('eduPhuHuynh')
          .select('id')
          .where('ma', '=', ma)
          .executeTakeFirstOrThrow()
      ).id,
    );
  };
  // One phone shared by the parents of two students of two branches; one parent with no student.
  const shared = await parent('PH-1', '0900000111');
  const shared2 = await parent('PH-2', '0900 000 111');
  await parent('PH-3', '0900000333');
  await q
    .insertInto('eduHocVienPhuHuynh')
    .values({
      hocVienId: ids.hocVienA,
      phuHuynhId: shared,
      quanHe: 'me',
      lienHeChinh: false,
    })
    .execute();
  await q
    .insertInto('eduHocVienPhuHuynh')
    .values({
      hocVienId: ids.hocVienB,
      phuHuynhId: shared2,
      quanHe: 'me',
      lienHeChinh: true,
    })
    .execute();
  await q
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: -2 })
    .where('id', '=', ids.hocVienA)
    .execute();
  await q
    .insertInto('eduHocVien')
    .values({
      ma: 'HS-C',
      hoTen: 'Học viên Mẫu C',
      namSinh: 2014,
      levelKey: 'tot',
      levelOrder: 1,
      coSoId: ids.coSoA,
      trangThai: 'cho_xep_lop',
    })
    .execute();
  await q
    .insertInto('eduGoiHoc')
    .values({
      hocVienId: ids.hocVienA,
      soBuoi: 10,
      donGia: 0,
      thanhTien: 0,
      ngayMua: '2026-12-01',
      nguoiTaoId: admin.user.id,
    })
    .execute();
  await q
    .insertInto('eduThanhToan')
    .values({
      goiHocId: null,
      hocVienId: ids.hocVienA,
      coSoId: ids.coSoA,
      soTien: 100000,
      hinhThuc: 'tien_mat',
      ngay: '2026-12-01',
      thang: '2026-12',
      nguoiGhiNhanId: admin.user.id,
    })
    .execute();
  return { admin, hlvA, managerA, ids };
}

const countsOf = (body: Groups) =>
  Object.fromEntries(body.data.nhom.map((g) => [g.nhom, g.soLuong]));

test('the report answers 401 without a session', async ({ request }) => {
  const response = await request('/baoCao/duLieuThieu', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
    },
    body: '{}',
  });
  expect(response.status).toBe(401);
});

test('an administrator gets every group with counts and samples, and no full phone number', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const response = await post(admin, '/baoCao/duLieuThieu', {});
  expect(response.status).toBe(200);
  const body = (await response.json()) as Groups;
  expect(countsOf(body)).toEqual({
    // HS-A and HS-B each have a parent with a phone; HS-C is not active, so it is not asked for one.
    thieuPhuHuynhSdt: 0,
    choXepLop: 1,
    goiGiaBang0: 1,
    thanhToanKhongGoi: 1,
    soDuAmChuaBao: 1,
    sdtDungChung: 1,
    khongLienHeChinh: 1,
    phuHuynhChuaLienKet: 1,
  });
  const shared = body.data.nhom.find((g) => g.nhom === 'sdtDungChung');
  expect(shared?.mau[0]?.nhan).toBe('***111 · 2');
  expect(JSON.stringify(body)).not.toContain('0900000111');
  const negative = body.data.nhom.find((g) => g.nhom === 'soDuAmChuaBao');
  expect(negative?.mau.map((m) => m.id)).toEqual([ids.hocVienA]);

  // A notice already sent takes the student out of "negative balance without a notice".
  await (connection as any).query
    .insertInto('eduPhieuBao')
    .values({
      hocVienId: ids.hocVienA,
      ngay: '2026-12-02',
      soBuoiConLai: -2,
      createdAt: new Date(),
    })
    .execute();
  const again = (await (
    await post(admin, '/baoCao/duLieuThieu', {})
  ).json()) as Groups;
  expect(countsOf(again).soDuAmChuaBao).toBe(0);
});

test('a branch manager sees only their branch, and a coach only the groups of what a coach reads', async ({
  testApp,
  connection,
}) => {
  const { managerA, hlvA, ids } = await setup(testApp, connection);
  const manager = (await (
    await post(managerA.session, '/baoCao/duLieuThieu', {})
  ).json()) as Groups;
  const negative = manager.data.nhom.find((g) => g.nhom === 'soDuAmChuaBao');
  expect(negative?.mau.map((m) => m.id)).toEqual([ids.hocVienA]);
  const noMain = manager.data.nhom.find((g) => g.nhom === 'khongLienHeChinh');
  expect(noMain?.mau.map((m) => m.id)).toEqual([ids.hocVienA]);

  const coach = await post(hlvA.session, '/baoCao/duLieuThieu', {});
  if (coach.status === 200) {
    const names = ((await coach.json()) as Groups).data.nhom.map((g) => g.nhom);
    for (const group of [
      'sdtDungChung',
      'thieuPhuHuynhSdt',
      'phuHuynhChuaLienKet',
      'thanhToanKhongGoi',
      'goiGiaBang0',
    ]) {
      expect(names).not.toContain(group);
    }
  } else {
    expect(coach.status).toBe(403);
  }
});

test('the today page carries the total for people who manage a branch, and not for a coach', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA } = await setup(testApp, connection);
  const asAdmin = (await (
    await post(admin, '/trangChu/homNay', {})
  ).json()) as {
    data: { duLieuThieu: { tong: number } | null };
  };
  expect(asAdmin.data.duLieuThieu?.tong).toBe(7);
  const asCoach = (await (
    await post(hlvA.session, '/trangChu/homNay', {})
  ).json()) as {
    data: { duLieuThieu: { tong: number } | null };
  };
  expect(asCoach.data.duLieuThieu).toBeNull();
});
