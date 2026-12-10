import { expect } from 'vitest';

import { leavesOf, winBackGroup } from '../../server/edu/roi-bo.js';
import { addDays, todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// The leaving reports (D2-06). Every name is made up.

const row = (
  id: number,
  ngay: string,
  tuTrangThai: string,
  denTrangThai: string,
  lyDo: string | null = null,
) => ({
  id,
  hocVienId: 1,
  coSoId: 1,
  tuTrangThai,
  denTrangThai,
  lyDo,
  ngay,
});

test('a pause that turns into a stop is two leaves, and only the stop can end with a return', () => {
  const leaves = leavesOf([
    row(3, '2026-03-01', 'da_nghi', 'dang_hoc'),
    row(1, '2026-01-05', 'dang_hoc', 'tam_nghi', 'suc_khoe'),
    row(2, '2026-02-01', 'tam_nghi', 'da_nghi', 'hoc_phi'),
    row(4, '2026-04-01', 'dang_hoc', 'da_nghi', 'lich_hoc'),
    // Stopped, then written down as paused: still away, not a second leave.
    row(5, '2026-04-10', 'da_nghi', 'tam_nghi', 'khac'),
  ]);
  expect(
    leaves.map((leave) => [leave.loai, leave.ngay, leave.ngayQuayLai]),
  ).toEqual([
    ['tam_nghi', '2026-01-05', null],
    ['da_nghi', '2026-02-01', '2026-03-01'],
    ['da_nghi', '2026-04-01', null],
  ]);
  expect(winBackGroup(leaves[2], '2026-05-01')).toBe('moi_nghi');
  expect(winBackGroup(leaves[2], '2026-05-02')).toBe('dang_cho');
  expect(winBackGroup(leaves[2], '2026-06-01')).toBe('lau');
  expect(winBackGroup(leaves[1], '2026-06-01')).toBe('da_quay_lai');
});

const dataOf = async (response: Response) =>
  (
    (await response.json()) as {
      data: { rows: Record<string, string | number | null>[] };
    }
  ).data;

test('the reports count the leaves by reason and list who to call back, within the branch of the reader', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'rb-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'rb-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'rb-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const today = todayVn();
  const leftA = addDays(today, -10);
  const leftB = addDays(today, -40);
  const insert = (
    hocVienId: number,
    coSoId: number,
    tuTrangThai: string,
    denTrangThai: string,
    lyDo: string | null,
    ngay: string,
  ) =>
    connection.query
      .insertInto('eduHocVienTrangThai')
      .values({
        hocVienId,
        coSoId,
        tuTrangThai,
        denTrangThai,
        lyDo,
        ghiChu: null,
        ngay,
        nguon: 'giao_dien',
        nguoiThucHienId: null,
        createdAt: new Date(),
      })
      .execute();
  await insert(
    ids.hocVienA,
    ids.coSoA,
    'dang_hoc',
    'da_nghi',
    'hoc_phi',
    leftA,
  );
  await insert(
    ids.hocVienB,
    ids.coSoB,
    'dang_hoc',
    'da_nghi',
    'lich_hoc',
    leftB,
  );
  await insert(ids.hocVienB, ids.coSoB, 'da_nghi', 'dang_hoc', null, today);

  const churn = {
    loai: 'roiBo',
    tuThang: leftB.slice(0, 7),
    denThang: today.slice(0, 7),
  };
  const all = await dataOf(await post(admin, '/baoCao/xem', churn));
  expect(all.rows).toHaveLength(2);
  const own = await dataOf(await post(managerA.session, '/baoCao/xem', churn));
  expect(own.rows).toEqual([
    {
      thang: leftA.slice(0, 7),
      coSo: 'Cơ sở Mẫu A',
      lyDo: 'Học phí',
      nghiHan: 1,
      tamNghi: 0,
      daQuayLai: 0,
    },
  ]);

  const list = await dataOf(
    await post(admin, '/baoCao/xem', { loai: 'quayLai' }),
  );
  // Still away first, then those who came back.
  expect(list.rows).toEqual([
    expect.objectContaining({
      ngayNghi: leftA,
      soNgayNghi: 10,
      nhom: 'Mới nghỉ (30 ngày)',
      ngayQuayLai: '',
    }),
    expect.objectContaining({
      ngayNghi: leftB,
      soNgayNghi: 40,
      nhom: 'Đã quay lại',
      ngayQuayLai: today,
    }),
  ]);
  const ownList = await dataOf(
    await post(managerA.session, '/baoCao/xem', { loai: 'quayLai' }),
  );
  expect(ownList.rows).toHaveLength(1);

  for (const loai of ['roiBo', 'quayLai']) {
    const refused = await post(hlvA.session, '/baoCao/xem', { loai });
    expect(refused.status).toBe(403);
  }
});
