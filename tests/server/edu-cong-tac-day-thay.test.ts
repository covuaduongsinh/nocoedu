import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { tierBookOf } from '../../server/edu/thu-lao-ba-bac.js';
import { rateBookOf } from '../../server/edu/thu-lao-moc.js';
import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// The substitute switch of a class (E-06 PR2): off, a substitute is paid at their own tiers; on, at the class rate.
// Every name is made up.
const MONTH = '/chamCong/thang';
const CLOSE = '/kyLuong/khoa';
const CLASS_LIST = '/thuLaoRieng/lop';
const CLASS_ADD = '/thuLaoRieng/lop/them';
const SWITCH = '/thuLaoRieng/lop/dayThay';
const LINES = '/thuLaoRieng/buoi/dong';
const SESSION_SET = '/thuLaoRieng/buoi/dat';
const COACH_PAY = '/hoSoGv/thuLao';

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

describe('the tier book with a substitute', () => {
  const profile = { thuLaoMotBuoi: 100, thuLaoTroGiang: 40 };
  const book = tierBookOf(
    rateBookOf([]),
    [
      // The main coach `m` of class 1 is paid 300 there; `s` has a class rate of their own in class 2 only.
      {
        userId: 'm',
        lopId: 1,
        vaiTro: 'chinh',
        ngayApDung: '2027-01-01',
        soTien: 300,
      },
      {
        userId: 's',
        lopId: 2,
        vaiTro: 'chinh',
        ngayApDung: '2027-01-01',
        soTien: 220,
      },
      {
        userId: 'm',
        lopId: 2,
        vaiTro: 'chinh',
        ngayApDung: '2027-01-01',
        soTien: 500,
      },
    ],
    [{ userId: 's', buoiHocId: 9, vaiTro: 'chinh', soTien: 50 }],
  );
  const line = (buoiHocId: number, lopId: number, hlvLop?: string) => ({
    userId: 's',
    vaiTro: 'chinh' as const,
    buoiHocId,
    lopId,
    ngay: '2027-01-15',
    hlvLop,
  });

  it('switch off: the substitute keeps their own tiers', () => {
    expect(book.priceOf(line(7, 1), profile)).toEqual({
      donGia: 100,
      bac: 'hoSo',
    });
  });
  it('switch on: the main coach class rate pays a substitute with no rate of their own', () => {
    expect(book.priceOf(line(7, 1, 'm'), profile)).toEqual({
      donGia: 300,
      bac: 'lop',
      dayThay: true,
    });
  });
  it('switch on: a class rate set for the substitute comes first, and a session rate before both', () => {
    expect(book.priceOf(line(8, 2, 'm'), profile)).toEqual({
      donGia: 220,
      bac: 'lop',
    });
    expect(book.priceOf(line(9, 1, 'm'), profile)).toEqual({
      donGia: 50,
      bac: 'buoi',
    });
  });
  it('switch on with no class rate for anyone: the profile', () => {
    expect(book.priceOf(line(7, 3, 'm'), profile)).toEqual({
      donGia: 100,
      bac: 'hoSo',
    });
  });
  it('never reaches an assistant', () => {
    expect(
      book.priceOf({ ...line(7, 1, 'm'), vaiTro: 'tro_giang' }, profile),
    ).toEqual({ donGia: 40, bac: 'hoSo' });
  });
});

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'dt-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'dt-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'dt-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'dt-kt', 'edu_ke_toan');
  // Class A has hlvA as its main coach, class B has hlvB.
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
      },
    ])
    .execute();
  await q
    .insertInto('eduThuLaoMoc')
    .values(
      [
        [hlvA.id, 150_000],
        [hlvB.id, 200_000],
      ].map(([userId, soTien]) => ({
        userId,
        vaiTro: 'chinh',
        ngayApDung: '2027-01-01',
        soTien,
        nguoiGhiId: null,
        ghiLuc: new Date(),
      })),
    )
    .execute();
  const session = async (lopId: number, ngay: string, hlvId: string) => {
    await q
      .insertInto('eduBuoiHoc')
      .values({
        lopId,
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
      .where('lopId', '=', lopId)
      .where('ngay', '=', ngay)
      .executeTakeFirstOrThrow();
    await q
      .insertInto('eduDiemDanh')
      .values({
        buoiHocId: Number(row.id),
        hocVienId: lopId === ids.lopA ? ids.hocVienA : ids.hocVienB,
        trangThai: 'co_mat',
      })
      .execute();
    return Number(row.id);
  };
  const lineOf = async (thang: string, userId: string, buoiHocId: number) =>
    (await json(await post(admin, LINES, { thang, userId }))).data.lines.find(
      (line: any) => line.buoiHocId === buoiHocId,
    );
  const work = async (thang: string) =>
    (await json(await post(admin, MONTH, { thang }))).data;
  const switchOf = async (lopId: number) =>
    (await json(await post(admin, CLASS_LIST, { lopId }))).data.dayThayTheoLop;
  const turn = (lopId: number, bat: boolean) =>
    withKey(admin, SWITCH, { lopId, bat });
  return {
    admin,
    hlvA,
    hlvB,
    managerA,
    keToan,
    ids,
    q,
    session,
    lineOf,
    work,
    switchOf,
    turn,
  };
}

test('every class has the switch off after the migration, and nothing turns it on but the switch route', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, ids, q, switchOf } = await setup(
    testApp,
    connection,
  );
  const rows = await q
    .selectFrom('eduLop')
    .select(['id', 'thuLaoDayThayTheoLop'])
    .execute();
  expect(rows.length).toBeGreaterThan(0);
  for (const row of rows) expect(Boolean(row.thuLaoDayThayTheoLop)).toBe(false);
  expect(await switchOf(ids.lopA)).toBe(false);
  // The class record API neither shows nor writes it: the branch manager edits a class, the switch stays off.
  const edited = await managerA.session.fetch('/lop/updateOne', {
    method: 'POST',
    headers: {
      ...jsonHeaders(),
      'idempotency-key': `${Date.now()}.${crypto.randomUUID()}`,
    },
    body: JSON.stringify({
      filter: { id: ids.lopA },
      values: { thuLaoDayThayTheoLop: true },
    }),
  });
  expect(edited.ok).toBe(false);
  const listed = await json(await post(admin, '/lop/findMany', {}));
  expect(JSON.stringify(listed)).not.toContain('thuLaoDayThayTheoLop');
  expect(await switchOf(ids.lopA)).toBe(false);
});

test('switch off: the substitute is paid by their own tiers; on: by the class rate, marked as a substitute', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, ids, session, lineOf, work, turn, switchOf } =
    await setup(testApp, connection);
  // Class A pays its main coach hlvA 250 000 from February.
  expect(
    (
      await withKey(admin, CLASS_ADD, {
        userId: hlvA.id,
        lopId: ids.lopA,
        vaiTro: 'chinh',
        ngayApDung: '2027-02-01',
        soTien: 250_000,
      })
    ).status,
  ).toBe(200);
  // hlvB substitutes for one session of class A; hlvA teaches the next.
  const sub = await session(ids.lopA, '2027-02-01', hlvB.id);
  const own = await session(ids.lopA, '2027-02-02', hlvA.id);

  expect(await lineOf('2027-02', hlvB.id, sub)).toMatchObject({
    donGia: 200_000,
    bac: 'hoSo',
    dayThay: false,
  });

  const on = await turn(ids.lopA, true);
  expect(on.status).toBe(200);
  expect((await json(on)).data).toEqual({ lopId: ids.lopA, bat: true });
  expect(await switchOf(ids.lopA)).toBe(true);
  expect(await lineOf('2027-02', hlvB.id, sub)).toMatchObject({
    donGia: 250_000,
    bac: 'lop',
    dayThay: true,
  });
  // The main coach's own session is unchanged and is not a substitute.
  expect(await lineOf('2027-02', hlvA.id, own)).toMatchObject({
    donGia: 250_000,
    bac: 'lop',
    dayThay: false,
  });
  const month = await work('2027-02');
  expect(month.rows.find((row: any) => row.userId === hlvB.id).tienChinh).toBe(
    250_000,
  );
  // The reference view of the profiles prices it the same way.
  const reference = (
    await json(await post(admin, COACH_PAY, { thang: '2027-02' }))
  ).data;
  expect(JSON.stringify(reference)).toContain('250000');

  // A session rate still comes first.
  expect(
    (
      await withKey(admin, SESSION_SET, {
        userId: hlvB.id,
        buoiHocId: sub,
        vaiTro: 'chinh',
        soTien: 180_000,
        lyDo: 'Buổi dạy thay ngắn',
      })
    ).status,
  ).toBe(200);
  expect(await lineOf('2027-02', hlvB.id, sub)).toMatchObject({
    donGia: 180_000,
    bac: 'buoi',
    dayThay: false,
  });

  // Off again: back to the substitute's own tiers.
  expect((await turn(ids.lopA, false)).status).toBe(200);
  expect(await switchOf(ids.lopA)).toBe(false);
  // A substitute in a class with no class rate for anyone keeps the profile even with the switch on.
  const subB = await session(ids.lopB, '2027-02-03', hlvA.id);
  expect((await turn(ids.lopB, true)).status).toBe(200);
  expect(await lineOf('2027-02', hlvA.id, subB)).toMatchObject({
    donGia: 150_000,
    bac: 'hoSo',
    dayThay: false,
  });
  // An unknown class.
  const missing = await turn(999_999, true);
  expect(missing.status).toBe(404);
  expect((await json(missing)).error.reason).toBe('EDU_CLASS_NOT_FOUND');
});

test('changing the switch does not change a closed month; the substitute mark is frozen with the rate', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, ids, q, session, lineOf, work, turn } =
    await setup(testApp, connection);
  // Class A pays hlvA 250 000, class B pays hlvB 300 000, both from January.
  for (const [userId, lopId, soTien] of [
    [hlvA.id, ids.lopA, 250_000],
    [hlvB.id, ids.lopB, 300_000],
  ] as const)
    expect(
      (
        await withKey(admin, CLASS_ADD, {
          userId,
          lopId,
          vaiTro: 'chinh',
          ngayApDung: '2027-01-01',
          soTien,
        })
      ).status,
    ).toBe(200);
  // hlvB substitutes in class A (switch on before closing), hlvA in class B (switch still off).
  const subA = await session(ids.lopA, '2027-01-12', hlvB.id);
  const subB = await session(ids.lopB, '2027-01-14', hlvA.id);
  expect((await turn(ids.lopA, true)).status).toBe(200);
  expect((await withKey(admin, CLOSE, { thang: '2027-01' })).status).toBe(200);
  const frozen = await q
    .selectFrom('eduChamCong')
    .select(['buoiHocId', 'donGia', 'bac', 'dayThay'])
    .where('thang', '=', '2027-01')
    .where('nguon', '=', 'tu_dong')
    .orderBy('buoiHocId')
    .execute();
  expect(
    frozen.map((row: any) => [
      Number(row.buoiHocId),
      Number(row.donGia),
      row.bac,
      Boolean(row.dayThay),
    ]),
  ).toEqual([
    [subA, 250_000, 'lop', true],
    [subB, 150_000, 'hoSo', false],
  ]);
  const before = await work('2027-01');

  // After closing: class A off, class B on. January does not move.
  expect((await turn(ids.lopA, false)).status).toBe(200);
  expect((await turn(ids.lopB, true)).status).toBe(200);
  const after = await work('2027-01');
  expect(after.tong).toBe(before.tong);
  expect(after.rows.map((row: any) => row.tong)).toEqual(
    before.rows.map((row: any) => row.tong),
  );
  expect(await lineOf('2027-01', hlvB.id, subA)).toMatchObject({
    donGia: 250_000,
    bac: 'lop',
    dayThay: true,
  });
  expect(await lineOf('2027-01', hlvA.id, subB)).toMatchObject({
    donGia: 150_000,
    bac: 'hoSo',
    dayThay: false,
  });
  // The open February follows the switch as it is now.
  const febB = await session(ids.lopB, '2027-02-01', hlvA.id);
  expect(await lineOf('2027-02', hlvA.id, febB)).toMatchObject({
    donGia: 300_000,
    bac: 'lop',
    dayThay: true,
  });
});

test('the switch answers 401 without a session; a coach, a branch manager and the accountant get 403', async ({
  testApp,
  connection,
  request,
}) => {
  const { hlvA, managerA, keToan, ids, switchOf } = await setup(
    testApp,
    connection,
  );
  const body = { lopId: ids.lopA, bat: true };
  const anonymous = await request(SWITCH, {
    method: 'POST',
    headers: { ...jsonHeaders(), 'idempotency-key': 'dt-anon' },
    body: JSON.stringify(body),
  });
  expect(anonymous.status).toBe(401);
  for (const who of [hlvA, managerA, keToan])
    expect((await withKey(who.session, SWITCH, body)).status).toBe(403);
  // A coach does not even read it.
  expect(
    (await post(hlvA.session, CLASS_LIST, { lopId: ids.lopA })).status,
  ).toBe(403);
  expect(await switchOf(ids.lopA)).toBe(false);
});
