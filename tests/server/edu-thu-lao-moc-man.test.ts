import { afterEach, beforeEach, expect, vi } from 'vitest';

import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// Entering pay-rate milestones (E-05 PR2): the screen's routes, and no other way to move a rate. Every name is made up.
const LIST = '/hoSoGv/mocThuLao/danhSach';
const ADD = '/hoSoGv/mocThuLao/them';
const REMOVE = '/hoSoGv/mocThuLao/go';
const CLOSE = '/kyLuong/khoa';
const VIEW = '/kyLuong/xem';
const MONTH = '/chamCong/thang';

// Today is 3 February 2027: January can be closed, February is open.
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
const reasonOf = async (response: Response) =>
  (await json(response)).error?.reason as string | undefined;

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'mm-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'mm-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'mm-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'mm-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  // A's profile as the migration left it: the rate and its first milestone from 2027-01-01.
  await q
    .insertInto('eduHoSoGv')
    .values({
      userId: hlvA.id,
      tenVietTat: 'HLV A',
      viTri: 'HLV',
      tinhTrang: 'dang_lam',
      thuLaoMotBuoi: 150_000,
    })
    .execute();
  await q
    .insertInto('eduThuLaoMoc')
    .values({
      userId: hlvA.id,
      vaiTro: 'chinh',
      ngayApDung: '2027-01-01',
      soTien: 150_000,
      nguoiGhiId: null,
      ghiLuc: new Date(),
    })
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
  const profileOf = async (userId: string) =>
    q
      .selectFrom('eduHoSoGv')
      .select(['id', 'thuLaoMotBuoi', 'thuLaoTroGiang'])
      .where('userId', '=', userId)
      .executeTakeFirstOrThrow();
  const list = async (userId: string) =>
    (await json(await post(admin, LIST, { userId }))).data;
  const add = (
    userId: string,
    ngayApDung: string,
    soTien: number,
    vaiTro: 'chinh' | 'tro_giang' = 'chinh',
  ) => post(admin, ADD, { userId, vaiTro, ngayApDung, soTien });
  const close = (thang: string) =>
    admin.fetch(CLOSE, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ thang }),
    });
  const work = async (thang: string) =>
    (await json(await post(admin, MONTH, { thang }))).data;
  const rowOf = (data: any, userId: string) =>
    data.rows.find((row: any) => row.userId === userId);
  return {
    admin,
    hlvA,
    hlvB,
    managerA,
    keToan,
    q,
    session,
    profileOf,
    list,
    add,
    close,
    work,
    rowOf,
  };
}

test('the milestone routes answer 401 without a session and 403 to anyone but the administrator', async ({
  testApp,
  connection,
  request,
}) => {
  const { hlvA, managerA, keToan, list, q } = await setup(testApp, connection);
  for (const [path, body] of [
    [LIST, { userId: hlvA.id }],
    [
      ADD,
      { userId: hlvA.id, vaiTro: 'chinh', ngayApDung: '2027-02-10', soTien: 1 },
    ],
    [REMOVE, { id: 1 }],
  ] as const) {
    const anonymous = await request(path, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    });
    expect(anonymous.status).toBe(401);
    // A coach never reads nor writes a rate, not even their own; neither does a manager or the accountant.
    for (const who of [hlvA, managerA, keToan])
      expect((await post(who.session, path, body)).status).toBe(403);
  }
  expect(
    await q.selectFrom('eduThuLaoMoc').select('id').execute(),
  ).toHaveLength(1);
  expect((await list(hlvA.id)).moc).toHaveLength(1);
});

test('a new rate from a day: the sessions before keep the old rate, the profile follows the rate in force today', async ({
  testApp,
  connection,
}) => {
  const { hlvA, session, profileOf, list, add, work, rowOf } = await setup(
    testApp,
    connection,
  );
  await session('2027-02-01', hlvA.id);
  await session('2027-02-20', hlvA.id);

  // A day must be given, and a real one.
  expect((await add(hlvA.id, '', 180_000)).status).toBe(400);
  expect((await add(hlvA.id, '2027-02-30', 180_000)).status).toBe(400);

  const later = await add(hlvA.id, '2027-02-16', 180_000);
  expect(later.status).toBe(200);
  expect((await json(later)).data).toMatchObject({
    vaiTro: 'chinh',
    ngayApDung: '2027-02-16',
    soTien: 180_000,
  });
  expect(rowOf(await work('2027-02'), hlvA.id)).toMatchObject({
    tienChinh: 150_000 + 180_000,
  });
  // Not in force yet: the profile still holds today's rate, and the list says so.
  expect(Number((await profileOf(hlvA.id)).thuLaoMotBuoi)).toBe(150_000);
  const listed = await list(hlvA.id);
  expect(listed.hienHanh).toEqual({ chinh: 150_000, troGiang: null });
  expect(listed.moc.map((m: any) => [m.ngayApDung, m.soTien])).toEqual([
    ['2027-01-01', 150_000],
    ['2027-02-16', 180_000],
  ]);
  expect(listed.moc[1].nguoiGhi).not.toBe('');

  // Not before, nor on, the latest milestone of the role.
  for (const day of ['2027-02-10', '2027-02-16']) {
    const early = await add(hlvA.id, day, 170_000);
    expect(early.status).toBe(400);
    expect(await reasonOf(early)).toBe('EDU_RATE_NOT_AFTER_LATEST');
  }
});

test('a milestone in a closed month is refused, and a closed month keeps its pay after a later one is added', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, session, add, close, rowOf } = await setup(
    testApp,
    connection,
  );
  await session('2027-01-05', hlvA.id);
  await session('2027-01-20', hlvA.id);
  expect((await close('2027-01')).status).toBe(200);
  const before = (await json(await post(admin, VIEW, { thang: '2027-01' })))
    .data;
  expect(before.tong).toBe(300_000);

  const inside = await add(hlvA.id, '2027-01-16', 999_000);
  expect(inside.status).toBe(400);
  expect(await reasonOf(inside)).toBe('EDU_PAY_PERIOD_LOCKED');

  expect((await add(hlvA.id, '2027-02-01', 200_000)).status).toBe(200);
  const after = (await json(await post(admin, VIEW, { thang: '2027-01' })))
    .data;
  expect(after.tong).toBe(before.tong);
  expect(rowOf(after, hlvA.id)).toMatchObject({ tienChinh: 300_000 });
});

test('only the latest milestone of a role is removed, never the only one, never in a closed month', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, session, profileOf, list, add, close, q } = await setup(
    testApp,
    connection,
  );
  await session('2027-01-05', hlvA.id);
  const first = (await list(hlvA.id)).moc[0].id;
  const only = await post(admin, REMOVE, { id: first });
  expect(only.status).toBe(400);
  expect(await reasonOf(only)).toBe('EDU_RATE_ONLY_MILESTONE');

  // Two later milestones: the middle one is not the latest.
  const jan = (await json(await add(hlvA.id, '2027-01-20', 160_000))).data.id;
  expect(Number((await profileOf(hlvA.id)).thuLaoMotBuoi)).toBe(160_000);
  const feb = (await json(await add(hlvA.id, '2027-02-02', 170_000))).data.id;
  expect(Number((await profileOf(hlvA.id)).thuLaoMotBuoi)).toBe(170_000);
  const middle = await post(admin, REMOVE, { id: jan });
  expect(middle.status).toBe(400);
  expect(await reasonOf(middle)).toBe('EDU_RATE_NOT_LATEST');
  expect((await post(admin, REMOVE, { id: 999_999 })).status).toBe(404);

  // The latest goes, and the profile is back to the rate in force today.
  expect((await post(admin, REMOVE, { id: feb })).status).toBe(200);
  expect(Number((await profileOf(hlvA.id)).thuLaoMotBuoi)).toBe(160_000);

  // January closed: its latest milestone stays.
  expect((await close('2027-01')).status).toBe(200);
  const locked = await post(admin, REMOVE, { id: jan });
  expect(locked.status).toBe(400);
  expect(await reasonOf(locked)).toBe('EDU_PAY_PERIOD_LOCKED');
  expect(
    (await q.selectFrom('eduThuLaoMoc').select('id').execute()).length,
  ).toBe(2);
});

test('the two rate columns are not written directly: the record API refuses them, a new profile still takes a first rate', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, session, profileOf, list, add, work, rowOf } =
    await setup(testApp, connection);
  const { id } = await profileOf(hlvA.id);
  for (const values of [
    { thuLaoMotBuoi: 1 },
    { thuLaoTroGiang: 1 },
    { tenVietTat: 'Đổi', thuLaoMotBuoi: 1 },
  ]) {
    const edit = await post(admin, '/hoSoGv/updateOne', {
      filter: { id: Number(id) },
      values,
    });
    expect(edit.status).toBe(400);
    expect(await reasonOf(edit)).toBe('EDU_RATE_VIA_MILESTONE');
  }
  // Other fields still change.
  expect(
    (
      await post(admin, '/hoSoGv/updateOne', {
        filter: { id: Number(id) },
        values: { viTri: 'HLV chính' },
      })
    ).status,
  ).toBe(200);
  expect(Number((await profileOf(hlvA.id)).thuLaoMotBuoi)).toBe(150_000);
  // The old route of the assistant rate is gone.
  expect(
    (
      await post(admin, '/hoSoGv/thuLaoTroGiang', {
        userId: hlvA.id,
        thuLaoTroGiang: 1,
      })
    ).status,
  ).toBe(404);

  // A profile made now takes its first rate; it prices every day until a milestone, then the days before the milestone
  // keep it (the milestone the migration would have written is added first).
  expect(
    (
      await post(admin, '/hoSoGv/createOne', {
        values: {
          userId: hlvB.id,
          tenVietTat: 'HLV B',
          thuLaoMotBuoi: 120_000,
        },
      })
    ).status,
  ).toBe(200);
  await session('2027-02-01', hlvB.id);
  await session('2027-02-20', hlvB.id);
  expect(rowOf(await work('2027-02'), hlvB.id)).toMatchObject({
    tienChinh: 240_000,
  });
  expect((await add(hlvB.id, '2027-02-10', 130_000)).status).toBe(200);
  expect(rowOf(await work('2027-02'), hlvB.id)).toMatchObject({
    tienChinh: 120_000 + 130_000,
  });
  expect(
    (await list(hlvB.id)).moc.map((m: any) => [
      m.ngayApDung,
      m.soTien,
      m.nguoiGhi,
    ]),
  ).toEqual([
    ['2027-01-01', 120_000, ''],
    ['2027-02-10', 130_000, expect.any(String)],
  ]);
});

test('an assistant rate set for the first time from a day leaves the sessions before it unpriced', async ({
  testApp,
  connection,
}) => {
  const { hlvA, q, session, profileOf, list, add, work, rowOf } = await setup(
    testApp,
    connection,
  );
  const early = await session('2027-02-01', hlvA.id);
  const late = await session('2027-02-02', hlvA.id);
  for (const [buoiHocId, ngay] of [
    [early, '2027-02-01'],
    [late, '2027-02-02'],
  ] as const)
    await q
      .insertInto('eduBuoiHocGiaoVien')
      .values({
        buoiHocId,
        lopId: (
          await q
            .selectFrom('eduBuoiHoc')
            .select('lopId')
            .where('id', '=', buoiHocId)
            .executeTakeFirstOrThrow()
        ).lopId,
        ngay,
        userId: hlvA.id,
        vaiTro: 'tro_giang',
        nguon: 'lich',
        createdAt: new Date(),
      })
      .execute();
  expect((await add(hlvA.id, '2027-02-02', 50_000, 'tro_giang')).status).toBe(
    200,
  );
  expect(rowOf(await work('2027-02'), hlvA.id)).toMatchObject({
    soBuoiTroGiang: 2,
    tienTroGiang: 50_000,
  });
  // The column still prices the days before the first milestone, so it stays empty; the list shows today's rate.
  expect((await profileOf(hlvA.id)).thuLaoTroGiang).toBeNull();
  expect((await list(hlvA.id)).hienHanh).toEqual({
    chinh: 150_000,
    troGiang: 50_000,
  });
});

test('the import of profiles never changes the rate of a profile that exists', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, profileOf } = await setup(testApp, connection);
  const csv = (rate: string) =>
    [
      'emailOrUserId,tenVietTat,viTri,thuLaoMotBuoi,tinhTrang',
      `${hlvA.id},HLV A,HLV,${rate},dang_lam`,
    ].join('\r\n');
  const changed = (await json(
    await post(admin, '/edu/import/xac-nhan/hoSoGv', { csv: csv('999000') }),
  )) as any;
  expect(changed.data.importedCount).toBe(0);
  expect(changed.data.skipped).toEqual([
    { line: 2, code: 'RATE_VIA_MILESTONE' },
  ]);
  const same = (await json(
    await post(admin, '/edu/import/xac-nhan/hoSoGv', { csv: csv('150000') }),
  )) as any;
  expect(same.data.importedCount).toBe(1);
  expect(Number((await profileOf(hlvA.id)).thuLaoMotBuoi)).toBe(150_000);
});
