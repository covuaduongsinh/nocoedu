import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { rateBookOf } from '../../server/edu/thu-lao-moc.js';
import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// Pay rates that take effect from a day (E-05 PR1). Every name is made up.
const VIEW = '/kyLuong/xem';
const CHECK = '/kyLuong/kiemTra';
const CLOSE = '/kyLuong/khoa';
const MONTH = '/chamCong/thang';
const MINE = '/chamCong/cuaToi';
const MANUAL = '/chamCong/chinhTay';

// A month can be closed only once it is over: these tests run in early February 2027.
beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date'],
    now: new Date('2027-02-03T03:00:00Z'),
  });
});
afterEach(() => {
  vi.useRealTimers();
});

const json = async (response: Response) => (await response.json()) as any;

type Who = Awaited<ReturnType<typeof adminSession>>;

const withKey = (
  who: Who,
  path: string,
  body: Record<string, unknown>,
  key = `${Date.now()}.${crypto.randomUUID()}`,
) =>
  who.fetch(path, {
    method: 'POST',
    headers: { ...jsonHeaders(), 'idempotency-key': key },
    body: JSON.stringify(body),
  });

describe('the rate book', () => {
  const profile = { thuLaoMotBuoi: 100, thuLaoTroGiang: null };
  const book = rateBookOf([
    { userId: 'a', vaiTro: 'chinh', ngayApDung: '2027-01-16', soTien: 300 },
    { userId: 'a', vaiTro: 'chinh', ngayApDung: '2027-01-01', soTien: 200 },
    { userId: 'a', vaiTro: 'tro_giang', ngayApDung: '2027-01-01', soTien: 0 },
  ]);

  it('takes the latest milestone not after the day', () => {
    expect(book.rateOn('a', 'chinh', '2027-01-01', profile)).toBe(200);
    expect(book.rateOn('a', 'chinh', '2027-01-15', profile)).toBe(200);
    expect(book.rateOn('a', 'chinh', '2027-01-16', profile)).toBe(300);
    expect(book.rateOn('a', 'chinh', '2027-03-01', profile)).toBe(300);
    // 0 is a rate, not a missing one.
    expect(book.rateOn('a', 'tro_giang', '2027-01-20', profile)).toBe(0);
  });

  it('falls back to the profile before the first milestone and for a coach with none', () => {
    expect(book.rateOn('a', 'chinh', '2026-12-31', profile)).toBe(100);
    expect(book.rateOn('a', 'tro_giang', '2026-12-31', profile)).toBeNull();
    expect(book.rateOn('b', 'chinh', '2027-01-20', profile)).toBe(100);
    expect(book.rateOn('b', 'chinh', '2027-01-20', undefined)).toBeNull();
  });
});

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'moc-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'moc-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'moc-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'moc-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  await q
    .insertInto('eduHoSoGv')
    .values([
      {
        userId: hlvA.id,
        tenVietTat: 'HLV A',
        viTri: 'HLV',
        tinhTrang: 'dang_lam',
        thuLaoMotBuoi: 150_000,
      },
      {
        userId: hlvB.id,
        tenVietTat: 'HLV B',
        viTri: 'HLV',
        tinhTrang: 'dang_lam',
        thuLaoMotBuoi: 200_000,
        thuLaoTroGiang: 60_000,
      },
    ])
    .execute();
  const session = async (ngay: string, hlvId: string) => {
    await q
      .insertInto('eduBuoiHoc')
      .values({
        lopId: ids.lopA,
        ngay,
        gioBatDau: '17:30',
        gioKetThuc: '19:00',
        hlvId,
        trangThai: 'da_diem_danh',
      })
      .execute();
    const row = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .where('lopId', '=', ids.lopA)
      .where('ngay', '=', ngay)
      .executeTakeFirstOrThrow();
    await q
      .insertInto('eduDiemDanh')
      .values({
        buoiHocId: Number(row.id),
        hocVienId: ids.hocVienA,
        trangThai: 'co_mat',
      })
      .execute();
    return Number(row.id);
  };
  const assist = async (buoiHocId: number, ngay: string, userId: string) => {
    await q
      .insertInto('eduBuoiHocGiaoVien')
      .values({
        buoiHocId,
        lopId: ids.lopA,
        ngay,
        userId,
        vaiTro: 'tro_giang',
        nguon: 'lich',
        createdAt: new Date(),
      })
      .execute();
  };
  const milestone = async (
    userId: string,
    vaiTro: 'chinh' | 'tro_giang',
    ngayApDung: string,
    soTien: number,
  ) => {
    await q
      .insertInto('eduThuLaoMoc')
      .values({
        userId,
        vaiTro,
        ngayApDung,
        soTien,
        nguoiGhiId: null,
        ghiLuc: new Date(),
      })
      .execute();
  };
  // What the migration builds for every profile: the stored rate from 2027-01-01.
  const firstMilestones = async () => {
    await milestone(hlvA.id, 'chinh', '2027-01-01', 150_000);
    await milestone(hlvB.id, 'chinh', '2027-01-01', 200_000);
    await milestone(hlvB.id, 'tro_giang', '2027-01-01', 60_000);
  };
  const work = async (thang: string) =>
    (await json(await post(admin, MONTH, { thang }))).data;
  const rowOf = (data: any, userId: string) =>
    data.rows.find((row: any) => row.userId === userId);
  return {
    admin,
    hlvA,
    hlvB,
    keToan,
    ids,
    q,
    session,
    assist,
    milestone,
    firstMilestones,
    work,
    rowOf,
  };
}

test('a rate changed from the 16th pays the 1st to the 15th at the old rate, and closing freezes each line at its own rate', async ({
  testApp,
  connection,
}) => {
  const {
    admin,
    hlvA,
    hlvB,
    q,
    session,
    assist,
    milestone,
    firstMilestones,
    work,
    rowOf,
  } = await setup(testApp, connection);
  await firstMilestones();
  const d5 = await session('2027-01-05', hlvA.id);
  const d15 = await session('2027-01-15', hlvA.id);
  const d16 = await session('2027-01-16', hlvA.id);
  const d20 = await session('2027-01-20', hlvA.id);
  await assist(d5, '2027-01-05', hlvB.id);
  await assist(d20, '2027-01-20', hlvB.id);
  await milestone(hlvA.id, 'chinh', '2027-01-16', 180_000);
  await milestone(hlvB.id, 'tro_giang', '2027-01-16', 70_000);

  const open = await work('2027-01');
  expect(rowOf(open, hlvA.id)).toMatchObject({
    soBuoiChinh: 4,
    tienChinh: 2 * 150_000 + 2 * 180_000,
    // The rate shown is the one in force on the last day of the month.
    donGiaChinh: 180_000,
  });
  expect(rowOf(open, hlvB.id)).toMatchObject({
    soBuoiTroGiang: 2,
    tienTroGiang: 60_000 + 70_000,
    donGiaTroGiang: 70_000,
  });
  const openTotal = open.tong;
  expect(openTotal).toBe(660_000 + 130_000);

  const closed = await withKey(admin, CLOSE, { thang: '2027-01' });
  expect(closed.status).toBe(200);
  expect((await json(closed)).data.tongTien).toBe(openTotal);
  const frozen = await q
    .selectFrom('eduChamCong')
    .select(['buoiHocId', 'userId', 'vaiTro', 'donGia'])
    .where('thang', '=', '2027-01')
    .where('nguon', '=', 'tu_dong')
    .execute();
  const rateOfLine = (buoiHocId: number, vaiTro: string) =>
    Number(
      frozen.find(
        (row: any) =>
          Number(row.buoiHocId) === buoiHocId && row.vaiTro === vaiTro,
      )?.donGia,
    );
  expect([d5, d15, d16, d20].map((id) => rateOfLine(id, 'chinh'))).toEqual([
    150_000, 150_000, 180_000, 180_000,
  ]);
  expect([d5, d20].map((id) => rateOfLine(id, 'tro_giang'))).toEqual([
    60_000, 70_000,
  ]);
  expect((await work('2027-01')).tong).toBe(openTotal);
});

test('a closed month keeps every number after a milestone is added, even one dated inside it', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, session, milestone, firstMilestones, rowOf } =
    await setup(testApp, connection);
  await firstMilestones();
  await session('2027-01-05', hlvA.id);
  await session('2027-01-20', hlvA.id);
  expect((await withKey(admin, CLOSE, { thang: '2027-01' })).status).toBe(200);
  const before = (await json(await post(admin, VIEW, { thang: '2027-01' })))
    .data;
  expect(before.daKhoa).toBe(true);
  expect(before.tong).toBe(300_000);

  // PR2 will refuse a milestone inside a closed month; even written straight into the table it moves nothing.
  await milestone(hlvA.id, 'chinh', '2027-01-10', 999_000);
  await milestone(hlvA.id, 'chinh', '2027-02-01', 500_000);
  const after = (await json(await post(admin, VIEW, { thang: '2027-01' })))
    .data;
  expect(after.tong).toBe(before.tong);
  expect(rowOf(after, hlvA.id)).toMatchObject({
    soBuoiChinh: 2,
    tienChinh: 300_000,
    tong: 300_000,
  });
  expect(after.rows.map((row: any) => row.tong)).toEqual(
    before.rows.map((row: any) => row.tong),
  );
});

test('with no milestone, or only the first ones built from the profiles, every number is the old one', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, session, assist, firstMilestones, work, rowOf } =
    await setup(testApp, connection);
  const d5 = await session('2027-01-05', hlvA.id);
  await session('2027-01-20', hlvB.id);
  // December is before the first milestones: always the profile.
  await session('2026-12-10', hlvA.id);
  await assist(d5, '2027-01-05', hlvB.id);

  const none = await work('2027-01');
  // The numbers the pay had before E-05: profile rate times sessions.
  expect(rowOf(none, hlvA.id)).toMatchObject({
    soBuoiChinh: 1,
    donGiaChinh: 150_000,
    tienChinh: 150_000,
  });
  expect(rowOf(none, hlvB.id)).toMatchObject({
    soBuoiChinh: 1,
    soBuoiTroGiang: 1,
    donGiaChinh: 200_000,
    donGiaTroGiang: 60_000,
    tienChinh: 200_000,
    tienTroGiang: 60_000,
  });
  expect(none.tong).toBe(410_000);
  const december = await work('2026-12');
  const check = (await json(await post(admin, CHECK, { thang: '2027-01' })))
    .data;

  await firstMilestones();
  expect(await work('2027-01')).toEqual(none);
  expect(await work('2026-12')).toEqual(december);
  expect(
    (await json(await post(admin, CHECK, { thang: '2027-01' }))).data,
  ).toEqual(check);
});

test('a manual row takes the rate in force on the last day of its month', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, q, milestone, firstMilestones } = await setup(
    testApp,
    connection,
  );
  await firstMilestones();
  await milestone(hlvA.id, 'chinh', '2027-01-16', 180_000);
  // A milestone of the next month does not reach back into January.
  await milestone(hlvA.id, 'chinh', '2027-02-01', 190_000);
  // An assistant rate set only by a milestone, the profile has none for A.
  await milestone(hlvA.id, 'tro_giang', '2027-01-31', 50_000);
  for (const vaiTro of ['chinh', 'tro_giang'])
    expect(
      (
        await withKey(admin, MANUAL, {
          userId: hlvA.id,
          thang: '2027-01',
          soBuoi: 1,
          vaiTro,
          lyDo: 'quen_cham',
        })
      ).status,
    ).toBe(200);
  // B has no milestone after the first: their profile rate, as before.
  expect(
    (
      await withKey(admin, MANUAL, {
        userId: hlvB.id,
        thang: '2027-01',
        soBuoi: 2,
        vaiTro: 'chinh',
        lyDo: 'quen_cham',
      })
    ).status,
  ).toBe(200);
  const rows = await q
    .selectFrom('eduChamCong')
    .select(['userId', 'vaiTro', 'donGia'])
    .where('nguon', '=', 'chinh_tay')
    .orderBy('id')
    .execute();
  expect(
    rows.map((row: any) => [row.userId, row.vaiTro, Number(row.donGia)]),
  ).toEqual([
    [hlvA.id, 'chinh', 180_000],
    [hlvA.id, 'tro_giang', 50_000],
    [hlvB.id, 'chinh', 200_000],
  ]);
});

test('the checks before closing read the rate of each session: a milestone fills a missing assistant rate, a 0 warns', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, q, session, assist, milestone } = await setup(
    testApp,
    connection,
  );
  // B has no assistant rate in the profile.
  await q
    .updateTable('eduHoSoGv')
    .set({ thuLaoTroGiang: null })
    .where('userId', '=', hlvB.id)
    .execute();
  const d5 = await session('2027-01-05', hlvA.id);
  const d20 = await session('2027-01-20', hlvA.id);
  await assist(d5, '2027-01-05', hlvB.id);
  await assist(d20, '2027-01-20', hlvB.id);
  const check = async () =>
    (await json(await post(admin, CHECK, { thang: '2027-01' }))).data;

  expect((await check()).thieuMucTroGiang).toEqual([
    expect.objectContaining({ userId: hlvB.id, soBuoi: 2 }),
  ]);
  // From the 16th B has a rate: the session of the 5th still has none.
  await milestone(hlvB.id, 'tro_giang', '2027-01-16', 70_000);
  expect((await check()).thieuMucTroGiang).toHaveLength(1);
  await milestone(hlvB.id, 'tro_giang', '2027-01-01', 60_000);
  expect((await check()).thieuMucTroGiang).toEqual([]);

  // A main rate of 0 from the 16th is a warning, though the profile says 150.000.
  expect((await check()).mucBangKhong).toEqual([]);
  await milestone(hlvA.id, 'chinh', '2027-01-16', 0);
  expect((await check()).mucBangKhong).toEqual([
    expect.objectContaining({ userId: hlvA.id }),
  ]);
});

test('a coach reads no milestone: no record API, and their own work holds nobody else', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, keToan, session, firstMilestones } = await setup(
    testApp,
    connection,
  );
  await firstMilestones();
  await session('2027-01-05', hlvA.id);
  for (const who of [hlvA.session, keToan.session, admin])
    for (const path of ['/thuLaoMoc/findMany', '/eduThuLaoMoc/findMany'])
      expect((await post(who, path, {})).status).not.toBe(200);
  const mine = (
    await json(await post(hlvA.session, MINE, { thang: '2027-01' }))
  ).data;
  expect(mine.rows.map((row: any) => row.userId)).toEqual([hlvA.id]);
  expect(JSON.stringify(mine)).not.toContain(hlvB.id);
  // The work of everyone, with the rates, stays with the administrator and the accountant.
  expect((await post(hlvA.session, MONTH, { thang: '2027-01' })).status).toBe(
    403,
  );
});
