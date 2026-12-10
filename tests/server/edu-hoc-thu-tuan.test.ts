import { describe, expect, it } from 'vitest';

import {
  computeFunnel,
  type FunnelContact,
} from '../../server/edu/pheu-tuyen-sinh.js';
import { findDueAdmissionsByBranch } from '../../server/edu/reminders.js';
import { todayVn } from '../../server/edu/so-du.js';
import { databaseManagerToken } from '@nocobase/db';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// D2-02b: the week of trial lessons, what came of each, and the admissions funnel.

const base: FunnelContact = {
  thang: '2027-01',
  coSoId: 1,
  kenh: 'zalo',
  daLienHe: false,
  daHen: false,
  daDen: false,
  dangKy: false,
  khongChot: false,
  lyDo: null,
};

describe('the funnel', () => {
  it('counts each step on the row of the month, branch and source', () => {
    const came = { ...base, daLienHe: true, daHen: true, daDen: true };
    const rows = computeFunnel([
      base,
      { ...came, dangKy: true },
      { ...came, khongChot: true, lyDo: 'hoc_phi' },
      { ...came, khongChot: true, lyDo: 'hoc_phi' },
      // Enrolled without ever trying: counted as enrolled, not in the trial rate.
      { ...base, daLienHe: true, dangKy: true },
      { ...base, kenh: 'facebook' },
    ]);
    expect(rows).toEqual([
      {
        thang: '2027-01',
        coSoId: 1,
        kenh: 'zalo',
        moi: 5,
        daLienHe: 4,
        daHen: 3,
        daDen: 3,
        dangKy: 2,
        tiLeHocThu: 33,
        khongChot: 2,
        lyDo: 'Học phí: 2',
      },
      {
        thang: '2027-01',
        coSoId: 1,
        kenh: 'facebook',
        moi: 1,
        daLienHe: 0,
        daHen: 0,
        daDen: 0,
        dangKy: 0,
        tiLeHocThu: null,
        khongChot: 0,
        lyDo: '',
      },
    ]);
  });
});

const dataOf = async (response: Response): Promise<any> =>
  ((await response.json()) as { data: unknown }).data;

test('the week, the outcome and the report follow the scope of the caller', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'htt-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'htt-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'htt-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection as never, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as unknown as { query: any }).query;
  const today = todayVn();
  const contact = async (n: number, coSoId = ids.coSoA): Promise<number> => {
    const soDienThoai = `090200000${n}`;
    await q
      .insertInto('eduLienHe')
      .values({
        hoTen: `Phụ huynh Mẫu ${n}`,
        soDienThoai,
        coSoId,
        nguon: 'zalo',
        trangThai: 'moi',
        ngayTao: today,
      })
      .execute();
    const row = await q
      .selectFrom('eduLienHe')
      .select('id')
      .where('soDienThoai', '=', soDienThoai)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  const book = async (lienHeId: number, lopId: number) => {
    const response = await post(admin, '/lienHe/henHocThu', {
      lienHeId,
      tenCon: `Bé Mẫu ${lienHeId}`,
      namSinh: 2018,
      lopId,
      ngay: today,
      dongY: true,
    });
    expect(response.status).toBe(201);
    return dataOf(response);
  };

  await contact(1);
  const enrols = await book(await contact(2), ids.lopA);
  const refusesContact = await contact(3);
  const refuses = await book(refusesContact, ids.lopA);
  const other = await book(await contact(4, ids.coSoB), ids.lopB);

  // A booked contact is still reminded on its day.
  const due = await findDueAdmissionsByBranch(
    testApp.application.container.resolve(databaseManagerToken),
    today,
  );
  expect(due.find((group) => group.coSoId === ids.coSoB)?.count).toBe(1);

  await q
    .insertInto('eduBuoiHoc')
    .values({
      lopId: ids.lopA,
      ngay: today,
      gioBatDau: '00:00',
      gioKetThuc: '00:30',
    })
    .execute();
  const session = await q
    .selectFrom('eduBuoiHoc')
    .select('id')
    .where('lopId', '=', ids.lopA)
    .where('ngay', '=', today)
    .executeTakeFirstOrThrow();
  const marked = await post(hlvA.session, '/diemDanh/luu', {
    buoiHocId: Number(session.id),
    danhSach: [
      { hocVienId: enrols.hocVienId, trangThai: 'hoc_thu' },
      { hocVienId: refuses.hocVienId, trangThai: 'hoc_thu' },
    ],
  });
  expect(marked.status).toBe(200);

  const period = { tuNgay: today, denNgay: today };
  const mine = await post(hlvA.session, '/hocThu/danhSach', period);
  expect(mine.status).toBe(200);
  const text = await mine.text();
  expect(text).not.toContain('090200000');
  expect(text).not.toContain('Phụ huynh Mẫu');
  const week = (JSON.parse(text) as { data: any }).data;
  expect(week.coGhiKetQua).toBe(false);
  expect(week.coGhiNhanXet).toBe(true);
  expect(week.hocThu.map((row: any) => row.id).sort()).toEqual(
    [enrols.hocThuId, refuses.hocThuId].sort(),
  );
  expect(week.hocThu[0].den).toBe('da_den');
  const theirs = await dataOf(
    await post(hlvB.session, '/hocThu/danhSach', period),
  );
  expect(theirs.hocThu.map((row: any) => row.id)).toEqual([other.hocThuId]);
  expect(
    (
      await post(admin, '/hocThu/danhSach', {
        tuNgay: today,
        denNgay: '2099-01-01',
      })
    ).status,
  ).toBe(400);

  // The coach writes the note of their own class, never the outcome.
  expect(
    (
      await post(hlvA.session, '/hocThu/ketQua', {
        id: refuses.hocThuId,
        nhanXetNgan: 'Con thích xếp quân.',
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await post(hlvA.session, '/hocThu/ketQua', {
        id: refuses.hocThuId,
        ketQua: 'dang_ky',
      })
    ).status,
  ).toBe(403);
  expect(
    (
      await post(hlvB.session, '/hocThu/ketQua', {
        id: refuses.hocThuId,
        nhanXetNgan: 'x',
      })
    ).status,
  ).toBe(404);
  expect(
    (
      await post(managerA.session, '/hocThu/ketQua', {
        id: refuses.hocThuId,
        ketQua: 'khong_dang_ky',
      })
    ).status,
  ).toBe(400);
  expect(
    (
      await post(managerA.session, '/hocThu/ketQua', {
        id: refuses.hocThuId,
        ketQua: 'khong_dang_ky',
        lyDo: 'hoc_phi',
      })
    ).status,
  ).toBe(200);
  const closed = await q
    .selectFrom('eduLienHe')
    .selectAll()
    .where('id', '=', refusesContact)
    .executeTakeFirstOrThrow();
  expect(closed.trangThai).toBe('khong_chot');
  expect(closed.lyDoKhongChot).toBe('hoc_phi');

  expect(
    (
      await post(managerA.session, '/hocVien/batDauHoc', {
        id: enrols.hocVienId,
      })
    ).status,
  ).toBe(200);

  const month = today.slice(0, 7);
  const report = { loai: 'pheuTuyenSinh', tuThang: month, denThang: month };
  const all = await dataOf(await post(admin, '/baoCao/xem', report));
  expect(all.rows).toHaveLength(2);
  const branchA = await dataOf(
    await post(managerA.session, '/baoCao/xem', report),
  );
  expect(branchA.rows).toEqual([
    expect.objectContaining({
      thang: month,
      kenh: 'zalo',
      moi: 3,
      daLienHe: 2,
      daHen: 2,
      daDen: 2,
      dangKy: 1,
      tiLeHocThu: 50,
      khongChot: 1,
      lyDo: 'Học phí: 1',
    }),
  ]);
  expect((await post(hlvA.session, '/baoCao/xem', report)).status).toBe(403);
});
