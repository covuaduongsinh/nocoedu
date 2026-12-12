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

// Pay of a class and of a session at its own rate before the profile rate (E-06 PR1). Every name is made up.
const MONTH = '/chamCong/thang';
const MINE = '/chamCong/cuaToi';
const CLOSE = '/kyLuong/khoa';
const CHECK = '/kyLuong/kiemTra';
const CLASS_LIST = '/thuLaoRieng/lop';
const CLASS_ADD = '/thuLaoRieng/lop/them';
const CLASS_REMOVE = '/thuLaoRieng/lop/go';
const LINES = '/thuLaoRieng/buoi/dong';
const SESSION_SET = '/thuLaoRieng/buoi/dat';
const SESSION_CLEAR = '/thuLaoRieng/buoi/bo';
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

describe('the tier book', () => {
  const profile = { thuLaoMotBuoi: 100, thuLaoTroGiang: null };
  const book = tierBookOf(
    rateBookOf([]),
    [
      {
        userId: 'a',
        lopId: 1,
        vaiTro: 'chinh',
        ngayApDung: '2027-01-10',
        soTien: 300,
      },
      {
        userId: 'a',
        lopId: 1,
        vaiTro: 'chinh',
        ngayApDung: '2027-01-20',
        soTien: null,
      },
      {
        userId: 'a',
        lopId: 2,
        vaiTro: 'chinh',
        ngayApDung: '2027-01-01',
        soTien: 0,
      },
    ],
    [{ userId: 'a', buoiHocId: 7, vaiTro: 'chinh', soTien: 500 }],
  );
  const line = (buoiHocId: number, lopId: number, ngay: string) => ({
    userId: 'a',
    vaiTro: 'chinh' as const,
    buoiHocId,
    lopId,
    ngay,
  });

  it('takes the session rate, else the class rate in force, else the profile', () => {
    expect(book.priceOf(line(7, 1, '2027-01-15'), profile)).toEqual({
      donGia: 500,
      bac: 'buoi',
    });
    expect(book.priceOf(line(8, 1, '2027-01-15'), profile)).toEqual({
      donGia: 300,
      bac: 'lop',
    });
    expect(book.priceOf(line(8, 1, '2027-01-09'), profile)).toEqual({
      donGia: 100,
      bac: 'hoSo',
    });
    // An empty class milestone ends the class rate: the profile applies again.
    expect(book.priceOf(line(8, 1, '2027-01-25'), profile)).toEqual({
      donGia: 100,
      bac: 'hoSo',
    });
  });

  it('pays 0 for a rate of 0, without falling to the next tier', () => {
    expect(book.priceOf(line(9, 2, '2027-01-15'), profile)).toEqual({
      donGia: 0,
      bac: 'lop',
    });
    const zero = tierBookOf(
      rateBookOf([]),
      [],
      [{ userId: 'a', buoiHocId: 9, vaiTro: 'chinh', soTien: 0 }],
    );
    expect(zero.priceOf(line(9, 1, '2027-01-15'), profile)).toEqual({
      donGia: 0,
      bac: 'buoi',
    });
  });

  it('is per role: an assistant line is not priced by a main coach rate', () => {
    expect(
      book.priceOf(
        { ...line(7, 1, '2027-01-15'), vaiTro: 'tro_giang' },
        profile,
      ),
    ).toEqual({ donGia: null, bac: 'hoSo' });
  });
});

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'bb-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'bb-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'bb-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'bb-kt', 'edu_ke_toan');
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
  // What the migration of E-05 builds for every profile: the stored rate from 2027-01-01.
  await q
    .insertInto('eduThuLaoMoc')
    .values(
      [
        [hlvA.id, 'chinh', 150_000],
        [hlvB.id, 'chinh', 200_000],
        [hlvB.id, 'tro_giang', 60_000],
      ].map(([userId, vaiTro, soTien]) => ({
        userId,
        vaiTro,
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
  const assist = async (
    buoiHocId: number,
    lopId: number,
    ngay: string,
    userId: string,
  ) => {
    await q
      .insertInto('eduBuoiHocGiaoVien')
      .values({
        buoiHocId,
        lopId,
        ngay,
        userId,
        vaiTro: 'tro_giang',
        nguon: 'lich',
        createdAt: new Date(),
      })
      .execute();
  };
  const work = async (thang: string) =>
    (await json(await post(admin, MONTH, { thang }))).data;
  const rowOf = (data: any, userId: string) =>
    data.rows.find((row: any) => row.userId === userId);
  const lines = async (thang: string, userId: string) =>
    (await json(await post(admin, LINES, { thang, userId }))).data;
  const addClass = (body: Record<string, unknown>) =>
    withKey(admin, CLASS_ADD, body);
  const setSession = (body: Record<string, unknown>) =>
    withKey(admin, SESSION_SET, body);
  return {
    admin,
    hlvA,
    hlvB,
    managerA,
    keToan,
    ids,
    q,
    session,
    assist,
    work,
    rowOf,
    lines,
    addClass,
    setSession,
  };
}

test('the session rate wins over the class rate, which wins over the profile rate, and each line says its tier', async ({
  testApp,
  connection,
}) => {
  const {
    admin,
    hlvA,
    hlvB,
    ids,
    session,
    assist,
    work,
    rowOf,
    lines,
    addClass,
    setSession,
  } = await setup(testApp, connection);
  const s1 = await session(ids.lopA, '2027-02-01', hlvA.id);
  const s2 = await session(ids.lopA, '2027-02-02', hlvA.id);
  const s3 = await session(ids.lopB, '2027-02-03', hlvA.id);
  await assist(s1, ids.lopA, '2027-02-01', hlvB.id);

  expect(
    (
      await addClass({
        userId: hlvA.id,
        lopId: ids.lopA,
        vaiTro: 'chinh',
        ngayApDung: '2027-02-01',
        soTien: 250_000,
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await setSession({
        userId: hlvA.id,
        buoiHocId: s1,
        vaiTro: 'chinh',
        soTien: 400_000,
        lyDo: 'Buổi thi đấu giao hữu',
      })
    ).status,
  ).toBe(200);

  const data = await lines('2027-02', hlvA.id);
  const byId = new Map(data.lines.map((line: any) => [line.buoiHocId, line]));
  expect(byId.get(s1)).toMatchObject({ donGia: 400_000, bac: 'buoi' });
  expect(byId.get(s2)).toMatchObject({ donGia: 250_000, bac: 'lop' });
  // Another class keeps the profile rate.
  expect(byId.get(s3)).toMatchObject({ donGia: 150_000, bac: 'hoSo' });
  // The assistant of the session is priced on their own: the main coach's rates do not reach them.
  expect((await lines('2027-02', hlvB.id)).lines[0]).toMatchObject({
    vaiTro: 'tro_giang',
    donGia: 60_000,
    bac: 'hoSo',
  });
  const month = await work('2027-02');
  expect(rowOf(month, hlvA.id).tienChinh).toBe(400_000 + 250_000 + 150_000);
  // The reference month view of the profiles prices the sessions the same way.
  const reference = (
    await json(await post(admin, COACH_PAY, { thang: '2027-02' }))
  ).data;
  expect(reference.rows.find((row: any) => row.userId === hlvA.id).tong).toBe(
    800_000,
  );

  // Clearing the session rate falls back to the class rate.
  expect(
    (
      await withKey(admin, SESSION_CLEAR, {
        userId: hlvA.id,
        buoiHocId: s1,
        vaiTro: 'chinh',
      })
    ).status,
  ).toBe(200);
  expect(rowOf(await work('2027-02'), hlvA.id).tienChinh).toBe(
    250_000 + 250_000 + 150_000,
  );
});

test('a rate of 0 pays 0 and does not fall to the tier below; an empty class milestone ends the class rate', async ({
  testApp,
  connection,
}) => {
  const { hlvA, ids, session, work, rowOf, lines, addClass, setSession, q } =
    await setup(testApp, connection);
  const s1 = await session(ids.lopA, '2027-02-01', hlvA.id);
  await session(ids.lopA, '2027-02-10', hlvA.id);
  await session(ids.lopA, '2027-02-20', hlvA.id);
  expect(
    (
      await addClass({
        userId: hlvA.id,
        lopId: ids.lopA,
        vaiTro: 'chinh',
        ngayApDung: '2027-02-05',
        soTien: 0,
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await addClass({
        userId: hlvA.id,
        lopId: ids.lopA,
        vaiTro: 'chinh',
        ngayApDung: '2027-02-15',
        soTien: null,
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await setSession({
        userId: hlvA.id,
        buoiHocId: s1,
        vaiTro: 'chinh',
        soTien: 0,
        lyDo: 'Buổi dạy thử',
      })
    ).status,
  ).toBe(200);
  const data = await lines('2027-02', hlvA.id);
  expect(data.lines.map((line: any) => [line.donGia, line.bac])).toEqual([
    [0, 'buoi'],
    [0, 'lop'],
    [150_000, 'hoSo'],
  ]);
  expect(rowOf(await work('2027-02'), hlvA.id).tienChinh).toBe(150_000);
  // The session rate keeps its reason on the row.
  const stored = await q
    .selectFrom('eduThuLaoBuoi')
    .select(['soTien', 'lyDo'])
    .executeTakeFirstOrThrow();
  expect(Number(stored.soTien)).toBe(0);
  expect(stored.lyDo).toBe('Buổi dạy thử');
});

test('with no class or session rate every number is the E-05 one, and a class rate from day D leaves a closed month alone', async ({
  testApp,
  connection,
}) => {
  const {
    admin,
    hlvA,
    hlvB,
    ids,
    session,
    assist,
    work,
    rowOf,
    addClass,
    setSession,
    q,
  } = await setup(testApp, connection);
  const j1 = await session(ids.lopA, '2027-01-05', hlvA.id);
  const j2 = await session(ids.lopA, '2027-01-20', hlvA.id);
  await assist(j1, ids.lopA, '2027-01-05', hlvB.id);
  const open = await work('2027-01');
  expect(rowOf(open, hlvA.id)).toMatchObject({ tienChinh: 300_000 });
  expect(rowOf(open, hlvB.id)).toMatchObject({ tienTroGiang: 60_000 });

  expect((await withKey(admin, CLOSE, { thang: '2027-01' })).status).toBe(200);
  const frozen = await q
    .selectFrom('eduChamCong')
    .select(['buoiHocId', 'vaiTro', 'donGia', 'bac'])
    .where('thang', '=', '2027-01')
    .where('nguon', '=', 'tu_dong')
    .orderBy('buoiHocId')
    .orderBy('vaiTro')
    .execute();
  // The tier is frozen with the rate.
  expect(
    frozen.map((row: any) => [
      Number(row.buoiHocId),
      row.vaiTro,
      Number(row.donGia),
      row.bac,
    ]),
  ).toEqual([
    [j1, 'chinh', 150_000, 'hoSo'],
    [j1, 'tro_giang', 60_000, 'hoSo'],
    [j2, 'chinh', 150_000, 'hoSo'],
  ]);
  const before = await work('2027-01');

  // Neither a class rate dated in the closed month nor a session rate there is accepted.
  const inClosed = await addClass({
    userId: hlvA.id,
    lopId: ids.lopA,
    vaiTro: 'chinh',
    ngayApDung: '2027-01-10',
    soTien: 999_000,
  });
  expect(inClosed.status).toBe(400);
  expect((await json(inClosed)).error.reason).toBe('EDU_PAY_PERIOD_LOCKED');
  const sessionInClosed = await setSession({
    userId: hlvA.id,
    buoiHocId: j2,
    vaiTro: 'chinh',
    soTien: 999_000,
    lyDo: 'Không được ghi',
  });
  expect(sessionInClosed.status).toBe(400);
  expect((await json(sessionInClosed)).error.reason).toBe(
    'EDU_PAY_PERIOD_LOCKED',
  );
  // From day D in the open month: accepted, and the closed month does not move.
  expect(
    (
      await addClass({
        userId: hlvA.id,
        lopId: ids.lopA,
        vaiTro: 'chinh',
        ngayApDung: '2027-02-01',
        soTien: 999_000,
      })
    ).status,
  ).toBe(200);
  // Even written straight into the tables, a closed month reads its frozen lines.
  await q
    .insertInto('eduThuLaoBuoi')
    .values({
      userId: hlvA.id,
      buoiHocId: j2,
      vaiTro: 'chinh',
      soTien: 1,
      lyDo: 'Ghi thẳng vào bảng',
      nguoiGhiId: 'bb-admin',
      ghiLuc: new Date(),
    })
    .execute();
  const after = await work('2027-01');
  expect(after.tong).toBe(before.tong);
  expect(after.rows.map((row: any) => row.tong)).toEqual(
    before.rows.map((row: any) => row.tong),
  );
});

test('a class rate is added only after its latest milestone and only the latest is removed', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, ids, addClass, q } = await setup(testApp, connection);
  const add = async (ngayApDung: string, soTien: number | null) =>
    addClass({
      userId: hlvA.id,
      lopId: ids.lopA,
      vaiTro: 'chinh',
      ngayApDung,
      soTien,
    });
  // Nothing to end before a class rate runs.
  expect((await json(await add('2027-02-05', null))).error.reason).toBe(
    'EDU_CLASS_RATE_NOTHING_TO_END',
  );
  expect((await add('2027-02-05', 200_000)).status).toBe(200);
  expect((await json(await add('2027-02-05', 210_000))).error.reason).toBe(
    'EDU_RATE_NOT_AFTER_LATEST',
  );
  expect((await add('2027-02-10', 220_000)).status).toBe(200);
  const list = (await json(await post(admin, CLASS_LIST, { lopId: ids.lopA })))
    .data;
  expect(list.moc.map((m: any) => [m.ngayApDung, m.soTien, m.ten])).toEqual([
    ['2027-02-05', 200_000, 'HLV A'],
    ['2027-02-10', 220_000, 'HLV A'],
  ]);
  expect(list.hlv.map((h: any) => h.ten)).toEqual(['HLV A', 'HLV B']);
  const [first, second] = list.moc;
  const notLatest = await withKey(admin, CLASS_REMOVE, { id: first.id });
  expect((await json(notLatest)).error.reason).toBe('EDU_RATE_NOT_LATEST');
  expect((await withKey(admin, CLASS_REMOVE, { id: second.id })).status).toBe(
    200,
  );
  expect(
    await q.selectFrom('eduThuLaoLop').select('id').execute(),
  ).toHaveLength(1);
});

test('a session rate needs a reason of five characters and a coach who works that session in that role', async ({
  testApp,
  connection,
}) => {
  const { hlvA, hlvB, ids, session, setSession } = await setup(
    testApp,
    connection,
  );
  const s1 = await session(ids.lopA, '2027-02-01', hlvA.id);
  expect(
    (
      await setSession({
        userId: hlvA.id,
        buoiHocId: s1,
        vaiTro: 'chinh',
        soTien: 1,
        lyDo: 'abc ',
      })
    ).status,
  ).toBe(400);
  const notOn = await setSession({
    userId: hlvB.id,
    buoiHocId: s1,
    vaiTro: 'chinh',
    soTien: 1,
    lyDo: 'Dạy thay buổi này',
  });
  expect((await json(notOn)).error.reason).toBe(
    'EDU_SESSION_RATE_NOT_ON_SESSION',
  );
});

test('the rate routes answer 401 without a session; a coach and a branch manager get 403, the accountant only reads', async ({
  testApp,
  connection,
  request,
}) => {
  const {
    hlvA,
    hlvB,
    managerA,
    keToan,
    ids,
    session,
    addClass,
    setSession,
    q,
  } = await setup(testApp, connection);
  const s1 = await session(ids.lopA, '2027-02-01', hlvB.id);
  expect(
    (
      await addClass({
        userId: hlvB.id,
        lopId: ids.lopA,
        vaiTro: 'chinh',
        ngayApDung: '2027-02-01',
        soTien: 300_000,
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await setSession({
        userId: hlvB.id,
        buoiHocId: s1,
        vaiTro: 'chinh',
        soTien: 350_000,
        lyDo: 'Buổi đặc biệt',
      })
    ).status,
  ).toBe(200);
  const reads = [
    [CLASS_LIST, { lopId: ids.lopA }],
    [LINES, { thang: '2027-02', userId: hlvB.id }],
  ] as const;
  const writes = [
    [
      CLASS_ADD,
      {
        userId: hlvA.id,
        lopId: ids.lopA,
        vaiTro: 'chinh',
        ngayApDung: '2027-02-10',
        soTien: 1,
      },
    ],
    [CLASS_REMOVE, { id: 1 }],
    [
      SESSION_SET,
      {
        userId: hlvB.id,
        buoiHocId: s1,
        vaiTro: 'chinh',
        soTien: 1,
        lyDo: 'Không được',
      },
    ],
    [SESSION_CLEAR, { userId: hlvB.id, buoiHocId: s1, vaiTro: 'chinh' }],
  ] as const;
  for (const [path, body] of [...reads, ...writes]) {
    const anonymous = await request(path, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    });
    expect({ path, status: anonymous.status }).toEqual({ path, status: 401 });
    // A coach never reads another coach's rate, nor their own; a branch manager neither.
    for (const who of [hlvA, managerA])
      expect({
        path,
        status: (await post(who.session, path, body)).status,
      }).toEqual({ path, status: 403 });
  }
  for (const [path, body] of reads)
    expect({
      path,
      status: (await post(keToan.session, path, body)).status,
    }).toEqual({ path, status: 200 });
  for (const [path, body] of writes)
    expect({
      path,
      status: (await withKey(keToan.session, path, body)).status,
    }).toEqual({ path, status: 403 });
  // A coach reads their own work without the lines of anyone else and without any rate tier of another coach.
  const mine = (
    await json(await post(hlvA.session, MINE, { thang: '2027-02' }))
  ).data;
  expect(JSON.stringify(mine)).not.toContain(hlvB.id);
  expect(
    await q.selectFrom('eduThuLaoBuoi').select(['soTien']).execute(),
  ).toEqual([{ soTien: 350_000 }]);
});

test('the check before closing counts a class or session rate of an assistant as a rate', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, ids, session, assist, setSession } = await setup(
    testApp,
    connection,
  );
  // HLV A has no assistant rate: assisting would need a written reason to skip.
  const s2 = await session(ids.lopB, '2027-02-02', hlvB.id);
  await assist(s2, ids.lopB, '2027-02-02', hlvA.id);
  const missing = async () =>
    (await json(await post(admin, CHECK, { thang: '2027-02' }))).data
      .thieuMucTroGiang;
  expect((await missing()).map((row: any) => row.userId)).toEqual([hlvA.id]);
  expect(
    (
      await setSession({
        userId: hlvA.id,
        buoiHocId: s2,
        vaiTro: 'tro_giang',
        soTien: 50_000,
        lyDo: 'Trợ giảng buổi này',
      })
    ).status,
  ).toBe(200);
  expect(await missing()).toEqual([]);
});
