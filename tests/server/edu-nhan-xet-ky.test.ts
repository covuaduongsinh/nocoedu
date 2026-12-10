import { describe, expect, it } from 'vitest';

import {
  buildCommentContext,
  periodLabel,
  PERIOD_PATTERN,
  sessionsOfPeriod,
} from '../../server/edu/nhan-xet.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const json = async (response: Response) => (await response.json()) as any;

/** `count` sessions, one a day from 1 January of the year (plus `from` days), all with the same status. */
const days = (count: number, trangThai = 'co_mat', year = 2026, from = 0) =>
  Array.from({ length: count }, (_, index) => ({
    ngay: new Date(Date.UTC(year, 0, 1 + from + index))
      .toISOString()
      .slice(0, 10),
    gioBatDau: '17:30',
    trangThai,
  }));

const dates = (rows: { ngay: string }[]) => rows.map((row) => row.ngay).sort();

describe('comment periods', () => {
  it('accepts months, K1 to K99 and the year-end key', () => {
    const accepted = ['2026-05', '2026-K1', '2026-K10', '2026-K99', '2026-CN'];
    const refused = ['2026-13', '2026-K0', '2026-K05', '2026-K100', '2026'];
    expect(
      [...accepted, ...refused].filter((key) => PERIOD_PATTERN.test(key)),
    ).toEqual(accepted);
    expect(periodLabel('2026-K12')).toBe('Nhận xét định kỳ lần 12 năm 2026');
  });

  it('gives Kn the attended sessions 5(n-1)+1 to 5n of the year, whatever the input order', () => {
    const rows = days(12).reverse();
    expect(dates(sessionsOfPeriod(rows, '2026-K1'))).toEqual(dates(days(5)));
    expect(dates(sessionsOfPeriod(rows, '2026-K2'))).toEqual(
      dates(days(5, 'co_mat', 2026, 5)),
    );
    // Not yet five sessions: what there is.
    expect(dates(sessionsOfPeriod(rows, '2026-K3'))).toEqual([
      '2026-01-11',
      '2026-01-12',
    ]);
    expect(sessionsOfPeriod(rows, '2026-K4')).toEqual([]);
  });

  it('puts an absence in the period still open on that day', () => {
    const rows = [
      ...days(4),
      ...days(1, 'vang_co_phep', 2026, 4),
      ...days(1, 'hoc_bu', 2026, 5),
      ...days(1, 'vang_khong_phep', 2026, 6),
      ...days(1, 'co_mat', 2026, 7),
    ];
    expect(dates(sessionsOfPeriod(rows, '2026-K1'))).toEqual(dates(days(6)));
    expect(dates(sessionsOfPeriod(rows, '2026-K2'))).toEqual([
      '2026-01-07',
      '2026-01-08',
    ]);
  });

  it('starts counting again each year; CN is the whole year, a month is that month', () => {
    const rows = [...days(3, 'co_mat', 2025), ...days(40)];
    expect(dates(sessionsOfPeriod(rows, '2026-K1'))).toEqual(dates(days(5)));
    expect(sessionsOfPeriod(rows, '2026-CN')).toHaveLength(40);
    expect(sessionsOfPeriod(rows, '2025-CN')).toHaveLength(3);
    expect(sessionsOfPeriod(rows, '2026-02')).toHaveLength(9);
  });
});

describe('anonymised comment context', () => {
  const context = buildCommentContext({
    period: '2026-K2',
    studentName: 'Nguyễn Minh An',
    nicknames: ['Bống'],
    sessions: [
      'Nguyễn Minh An khai cuộc tốt. NGUYỄN  MINH AN cần bình tĩnh.',
      'Nguyen Minh An và bạn Nguyễn M. An; Minh An, An hay bé bống đều vui.',
      'Mẹ gọi 0912345678, bố +84 912 345 679, bà 0912.345.680 (84912-345-681).',
      'Giải được 3 bài trong 15 phút, điểm 8/10.',
    ].map((nhanXet, index) => ({
      ngay: `2026-02-0${index + 1}`,
      trangThai: 'co_mat',
      daLamBtvn: true,
      yThucDiem: 8,
      nhanXet: nhanXet.normalize(index % 2 ? 'NFD' : 'NFC'),
    })),
  });
  const everything = JSON.stringify(context);

  it('contains no full name, short name, given name or nickname', () => {
    expect(everything).not.toMatch(/nguy[ễe]n|minh|bống/iu);
    expect(everything).not.toMatch(/(?<!\p{L})an(?!\p{L})/iu);
  });

  it('contains no phone number and keeps the ordinary numbers', () => {
    expect(everything).not.toMatch(/912/u);
    expect(everything).toContain('3 bài trong 15 phút, điểm 8/10');
    expect(context.buoi).toHaveLength(4);
  });
});

test('a review beyond K9 is saved and exported, and the history of a period covers its sessions only', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlv = await userWithRole(testApp, admin, 'ky-hlv', 'edu_hlv');
  const other = await userWithRole(testApp, admin, 'ky-hlv-b', 'edu_hlv');
  const manager = await userWithRole(
    testApp,
    admin,
    'ky-ql',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlv.id,
    hlvB: other.id,
    managerA: manager.id,
  });
  const q = connection.query;
  for (const [index, row] of days(52).entries()) {
    await q
      .insertInto('eduBuoiHoc')
      .values({
        lopId: ids.lopA,
        ngay: row.ngay,
        gioBatDau: row.gioBatDau,
        gioKetThuc: '19:00',
        trangThai: 'da_diem_danh',
      })
      .execute();
    const buoi = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .where('lopId', '=', ids.lopA)
      .where('ngay', '=', row.ngay)
      .executeTakeFirstOrThrow();
    await q
      .insertInto('eduDiemDanh')
      .values({
        buoiHocId: Number(buoi.id),
        hocVienId: ids.hocVienA,
        trangThai: 'co_mat',
        soBuoiDaTru: 1,
        nhanXet: `Buổi ${index + 1}`,
      })
      .execute();
  }

  const saved = await post(hlv.session, '/nhanXet/luu', {
    hocVienId: ids.hocVienA,
    thang: '2026-K10',
    noiDung: 'Tiến bộ rõ.',
  });
  expect(saved.status).toBe(201);
  const exported = await json(
    await post(hlv.session, '/nhanXet/xuatVanBan', { thang: '2026-K10' }),
  );
  expect(exported.data.danhSach[0].vanBan).toContain(
    'Nhận xét định kỳ lần 10 năm 2026',
  );

  const body = (thang: string) => ({ hocVienId: ids.hocVienA, thang });
  const history = async (thang: string) =>
    (await json(await post(hlv.session, '/nhanXet/lichSuBuoiHoc', body(thang))))
      .data;
  expect(
    (await history('2026-K10')).danhSach.map(
      (r: { nhanXet: string }) => r.nhanXet,
    ),
  ).toEqual(['Buổi 50', 'Buổi 49', 'Buổi 48', 'Buổi 47', 'Buổi 46']);
  expect((await history('2026-K11')).thongKe.tongBuoi).toBe(2);
  expect((await history('2026-CN')).thongKe.tongBuoi).toBe(52);

  const hinted = async (thang: string) =>
    (await json(await post(hlv.session, '/nhanXet/aiGoiY', body(thang)))).data
      .thongKe.tongBuoi;
  expect(await hinted('2026-K2')).toBe(5);
  expect(await hinted('2026-CN')).toBe(52);
});
