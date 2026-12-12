import { expect } from 'vitest';

import {
  ABSENT_STATUSES,
  ATTENDANCE_STATUSES,
  isPresentStatus,
  noMakeupAllowedOn,
  sessionsToDeduct,
} from '../../server/edu/so-du.js';
import {
  addMarks,
  emptyCounts,
  rateOf,
} from '../../server/edu/so-diem-danh.js';
import { recentDays } from '../../server/edu/vang-lien-tiep.js';
import { HOC_THU_BOOKED } from '../../shared/edu-hoc-thu.js';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const NO_MAKEUP = 'vang_phep_khong_bu';

test('excused, no make-up always uses one session and counts as an absence', () => {
  // The history of attendance corrections keeps a status in 20 characters (`eduDiemDanhNhatKy.trangThaiCu/Moi`):
  // PostgreSQL refuses a longer one, SQLite does not.
  for (const status of ATTENDANCE_STATUSES) {
    expect(status.length).toBeLessThanOrEqual(20);
  }
  // Whatever the branch says about an excused or an unexcused absence.
  for (const excused of [false, true]) {
    for (const unexcused of [false, true]) {
      expect(sessionsToDeduct(NO_MAKEUP, excused, unexcused)).toBe(1);
    }
  }
  expect((ABSENT_STATUSES as readonly string[]).includes(NO_MAKEUP)).toBe(true);
  expect(isPresentStatus(NO_MAKEUP)).toBe(false);
  // The register lookup and its attendance rate.
  const counts = emptyCounts();
  addMarks(counts, 'co_mat', 1);
  addMarks(counts, NO_MAKEUP, 1);
  expect(counts.vangKhongBu).toBe(1);
  expect(rateOf(counts)).toBe(50);
  // Missed days in a row (risk list, care queue).
  expect(
    recentDays([{ ngay: '2026-11-02', trangThai: NO_MAKEUP, tuLark: false }]),
  ).toEqual([{ ngay: '2026-11-02', loai: 'vang' }]);
  // Off until the branch sets a day; from that day on.
  expect(noMakeupAllowedOn('2026-11-02', null)).toBe(false);
  expect(noMakeupAllowedOn('2026-11-02', '')).toBe(false);
  expect(noMakeupAllowedOn('2026-11-02', '2026-11-03')).toBe(false);
  expect(noMakeupAllowedOn('2026-11-03', '2026-11-03')).toBe(true);
  expect(noMakeupAllowedOn('2026-11-02', '2026-02-30')).toBe(false);
});

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'vkb-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'vkb-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'vkb-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = connection.query;
  const session = async (lopId: number, ngay: string) => {
    await q
      .insertInto('eduBuoiHoc')
      .values({ lopId, ngay, gioBatDau: '17:30', gioKetThuc: '19:00' })
      .execute();
    return Number(
      (
        await q
          .selectFrom('eduBuoiHoc')
          .select('id')
          .where('lopId', '=', lopId)
          .where('ngay', '=', ngay)
          .executeTakeFirstOrThrow()
      ).id,
    );
  };
  await q
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: 10 })
    .where('id', '=', ids.hocVienA)
    .execute();
  return { admin, hlvA, managerA, ids, q, session };
}

const balanceOf = async (q: any, hocVienId: number) =>
  Number(
    (
      await q
        .selectFrom('eduHocVien')
        .select('soBuoiConLai')
        .where('id', '=', hocVienId)
        .executeTakeFirstOrThrow()
    ).soBuoiConLai,
  );

const reasonOf = async (response: Response) =>
  ((await response.json()) as { error?: { reason?: string } }).error?.reason;

test('the branch turns it on from a day; it uses one session and a later make-up uses one as usual', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, ids, q, session } = await setup(testApp, connection);
  const first = await session(ids.lopA, '2026-11-02');
  const second = await session(ids.lopA, '2026-11-09');
  const mark = (buoiHocId: number, trangThai = NO_MAKEUP) =>
    post(hlvA.session, '/diemDanh/luu', {
      buoiHocId,
      danhSach: [{ hocVienId: ids.hocVienA, trangThai }],
    });
  const offered = async (buoiHocId: number) =>
    (
      (await (
        await post(hlvA.session, '/buoiHoc/danhSachDiemDanh', { buoiHocId })
      ).json()) as { data: { vangKhongBu: boolean } }
    ).data.vangKhongBu;

  // Off when the migration runs: not offered, and refused if sent anyway.
  expect(await offered(first)).toBe(false);
  const refused = await mark(first);
  expect(refused.status).toBe(400);
  expect(await reasonOf(refused)).toBe('EDU_NO_MAKEUP_OFF');
  expect(await balanceOf(q, ids.hocVienA)).toBe(10);
  expect(await q.selectFrom('eduDiemDanh').select('id').execute()).toHaveLength(
    0,
  );

  // Turned on from the 9th: the lesson of the 2nd still refuses it.
  const setFrom = (day: string | null) =>
    post(admin, '/coSo/updateOne', {
      filter: { id: ids.coSoA },
      values: { vangKhongBuTuNgay: day },
    });
  expect((await setFrom('2026-11-31')).status).toBe(400);
  expect((await setFrom('2026-11-09')).status).toBe(200);
  expect(await offered(first)).toBe(false);
  expect(await reasonOf(await mark(first))).toBe('EDU_NO_MAKEUP_OFF');
  expect(await offered(second)).toBe(true);

  // An excused absence uses nothing in this branch, but "no make-up" uses one session.
  expect(await reasonOf(await mark(second, 'vang_co_phep'))).toBeUndefined();
  expect(await balanceOf(q, ids.hocVienA)).toBe(10);
  expect((await mark(second)).status).toBe(200);
  expect(await balanceOf(q, ids.hocVienA)).toBe(9);
  // Saving the same register again changes nothing.
  expect((await mark(second)).status).toBe(200);
  expect(await balanceOf(q, ids.hocVienA)).toBe(9);

  // A make-up in another class of the branch afterwards is not paired with it: one session as usual.
  await q
    .insertInto('eduLop')
    .values({
      ma: 'L-A2',
      ten: 'Lớp Mẫu A2',
      coSoId: ids.coSoA,
      hlvId: hlvA.id,
      levelKey: 'tot',
      levelOrder: 1,
    })
    .execute();
  const lopA2 = Number(
    (
      await q
        .selectFrom('eduLop')
        .select('id')
        .where('ma', '=', 'L-A2')
        .executeTakeFirstOrThrow()
    ).id,
  );
  const makeUp = await session(lopA2, '2026-11-10');
  expect(
    (
      await post(admin, '/buoiHoc/themHocVienBu', {
        buoiHocId: makeUp,
        hocVienId: ids.hocVienA,
      })
    ).status,
  ).toBe(200);
  expect((await mark(makeUp, 'hoc_bu')).status).toBe(200);
  expect(await balanceOf(q, ids.hocVienA)).toBe(8);

  // Turning it off later does not block saving the old register again, and gives nothing back.
  expect((await setFrom(null)).status).toBe(200);
  expect(await offered(second)).toBe(false);
  expect((await mark(second)).status).toBe(200);
  expect(await balanceOf(q, ids.hocVienA)).toBe(8);

  // The attendance report counts it as an absence of its own.
  const report = (await (
    await post(admin, '/baoCao/xem', {
      loai: 'chuyenCan',
      tuNgay: '2026-11-01',
      denNgay: '2026-11-30',
    })
  ).json()) as { data: { rows: Record<string, unknown>[] } };
  const a1 = report.data.rows.find((row) => row.lop === 'Lớp Mẫu A1');
  expect(a1).toMatchObject({
    tong: 1,
    coMat: 0,
    vangKhongBu: 1,
    vangKhongPhep: 0,
    tyLe: 0,
  });
});

test('a trial child is never marked excused, no make-up', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, ids, q, session } = await setup(testApp, connection);
  expect(
    (
      await post(admin, '/coSo/updateOne', {
        filter: { id: ids.coSoA },
        values: { vangKhongBuTuNgay: '2026-11-01' },
      })
    ).status,
  ).toBe(200);
  const lesson = await session(ids.lopA, '2026-11-02');
  // The child came to try this lesson (D2-02a).
  await q
    .updateTable('eduHocVien')
    .set({ trangThai: 'hoc_thu' })
    .where('id', '=', ids.hocVienA)
    .execute();
  await q
    .insertInto('eduHocThu')
    .values({
      hocVienId: ids.hocVienA,
      lopId: ids.lopA,
      coSoId: ids.coSoA,
      ngay: '2026-11-02',
      gio: '17:30',
      trangThai: HOC_THU_BOOKED,
      nguoiTaoId: 'u1',
      createdAt: new Date('2026-11-01T01:00:00.000Z'),
    })
    .execute();
  const send = (trangThai: string) =>
    post(hlvA.session, '/diemDanh/luu', {
      buoiHocId: lesson,
      danhSach: [{ hocVienId: ids.hocVienA, trangThai }],
    });
  const refused = await send(NO_MAKEUP);
  expect(refused.status).toBe(400);
  expect(await reasonOf(refused)).toBe('EDU_NO_MAKEUP_OFF');
  expect(await balanceOf(q, ids.hocVienA)).toBe(10);
  // The same line as an excused absence is taken and costs nothing.
  expect((await send('vang_co_phep')).status).toBe(200);
  expect(await balanceOf(q, ids.hocVienA)).toBe(10);
});

test('a backup carries the switch and the marks, a restore brings them back, the export names them', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, ids, q, session } = await setup(testApp, connection);
  await q
    .updateTable('eduCoSo')
    .set({ vangKhongBuTuNgay: '2026-11-01' })
    .where('id', '=', ids.coSoA)
    .execute();
  const lesson = await session(ids.lopA, '2026-11-02');
  expect(
    (
      await post(hlvA.session, '/diemDanh/luu', {
        buoiHocId: lesson,
        danhSach: [{ hocVienId: ids.hocVienA, trangThai: NO_MAKEUP }],
      })
    ).status,
  ).toBe(200);

  const csv = await (
    await post(admin, '/diemDanh/xuatCsv', { thang: '2026-11' })
  ).text();
  expect(csv).toContain('Vắng có phép, không bù');

  const snapshot = (await (
    await post(admin, '/heThong/backup/exportJson', {})
  ).json()) as {
    data: { phienBan: string; duLieu: Record<string, unknown[]> };
  };
  for (const table of [...Object.keys(snapshot.data.duLieu)].reverse()) {
    await q.deleteFrom(table).allowAllRows().execute();
  }
  expect(
    (
      await post(admin, '/heThong/backup/importJson', {
        xacNhan: 'XAC_NHAN_KHOI_PHUC',
        phienBan: snapshot.data.phienBan,
        data: snapshot.data.duLieu,
      })
    ).status,
  ).toBe(200);
  const branch = await q
    .selectFrom('eduCoSo')
    .select('vangKhongBuTuNgay')
    .where('id', '=', ids.coSoA)
    .executeTakeFirstOrThrow();
  expect(branch.vangKhongBuTuNgay).toBe('2026-11-01');
  const mark = await q
    .selectFrom('eduDiemDanh')
    .select(['trangThai', 'soBuoiDaTru'])
    .executeTakeFirstOrThrow();
  expect(mark.trangThai).toBe(NO_MAKEUP);
  expect(Number(mark.soBuoiDaTru)).toBe(1);
});
