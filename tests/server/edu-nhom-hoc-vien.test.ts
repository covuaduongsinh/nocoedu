import { expect } from 'vitest';

import { addDays, todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

/**
 * One definition of "studying" (V-20): every student in scope is in exactly one group, and the list of studying
 * students with no class. Made-up names only.
 */
type Report = {
  data: {
    columns: { key: string }[];
    rows: Record<string, string | number>[];
  };
};

test('every studying or paused student is in exactly one group, within the branches of the caller', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const managerA = await userWithRole(
    testApp,
    admin,
    'nhom-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, { managerA: managerA.id });
  const q = (connection as any).query;
  await q
    .updateTable('eduHocVien')
    .set({ trangThai: 'da_nghi' })
    .allowAllRows()
    .execute();
  const lop = await q
    .selectFrom('eduLop')
    .select(['id'])
    .where('coSoId', '=', ids.coSoA)
    .executeTakeFirstOrThrow();

  const today = todayVn();
  const student = async (
    ma: string,
    over: Record<string, unknown> = {},
  ): Promise<number> => {
    await q
      .insertInto('eduHocVien')
      .values({
        ma,
        hoTen: `Học viên ${ma}`,
        namSinh: 2015,
        levelKey: 'newbie',
        levelOrder: 1,
        coSoId: ids.coSoA,
        lopId: lop.id,
        trangThai: 'dang_hoc',
        ...over,
      })
      .execute();
    const row = await q
      .selectFrom('eduHocVien')
      .select('id')
      .where('ma', '=', ma)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  const sat = async (hocVienId: number, daysAgo: number, mark = 'co_mat') => {
    const ngay = addDays(today, -daysAgo);
    const gioBatDau = `0${hocVienId % 10}:00`;
    await q
      .insertInto('eduBuoiHoc')
      .values({
        lopId: lop.id,
        ngay,
        gioBatDau,
        gioKetThuc: '23:00',
        trangThai: 'da_diem_danh',
      })
      .execute();
    const session = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .orderBy('id', 'desc')
      .limit(1)
      .executeTakeFirstOrThrow();
    await q
      .insertInto('eduDiemDanh')
      .values({ buoiHocId: session.id, hocVienId, trangThai: mark })
      .execute();
  };

  // Came within the last 30 days.
  await sat(await student('N-THAT'), 29);
  // The last session was 30 days ago: stopped coming.
  await sat(await student('N-NGUNG'), 30);
  // Never sat a counted session; a trial does not count.
  await sat(await student('N-CHUA'), 3, 'hoc_thu');
  // Paused, even though they came last week.
  await sat(await student('N-NGHI', { trangThai: 'tam_nghi' }), 7);
  // Studying, with no class.
  await student('N-KHONG-LOP', { lopId: null });
  // Another branch, and one who has left: out of the manager's figures.
  await student('N-B', { coSoId: ids.coSoB, lopId: null });
  await student('N-ROI', { trangThai: 'da_nghi' });

  const read = async (who: typeof admin, loai: string) => {
    const response = await post(who, '/baoCao/xem', { loai });
    expect(response.status).toBe(200);
    return ((await response.json()) as Report).data.rows;
  };

  const own = await read(managerA.session, 'nhomHocVien');
  expect(own).toEqual([
    expect.objectContaining({
      hocThat: 1,
      ngungDen: 1,
      chuaHoc: 2,
      baoLuu: 1,
      tongHocVien: 5,
    }),
  ]);
  const all = await read(admin, 'nhomHocVien');
  // Two branches and the total of both.
  expect(all).toHaveLength(3);
  expect(all[0]).toMatchObject({
    coSo: 'Tất cả cơ sở',
    chuaHoc: 3,
    tongHocVien: 6,
  });
  for (const row of all)
    expect(
      Number(row.hocThat) +
        Number(row.ngungDen) +
        Number(row.chuaHoc) +
        Number(row.baoLuu),
    ).toBe(row.tongHocVien);

  expect(
    (await read(managerA.session, 'chuaCoLop')).map((row) => row.ma),
  ).toEqual(['N-KHONG-LOP']);
  expect((await read(admin, 'chuaCoLop')).map((row) => row.ma)).toEqual([
    'N-B',
    'N-KHONG-LOP',
  ]);
});
