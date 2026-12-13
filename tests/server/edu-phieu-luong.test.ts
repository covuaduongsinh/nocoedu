import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  amountInWords,
  explainCoach,
  sumOfTerms,
} from '../../server/edu/phieu-luong.js';
import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// The pay line explained as a sentence and the payslip (E-08). Display only: every number is the pay table's. Every
// name is made up.
const MINE = '/chamCong/cuaToi';
const VIEW = '/kyLuong/xem';
const CLOSE = '/kyLuong/khoa';
const MANUAL = '/chamCong/chinhTay';
const EXTRA = '/kyLuong/khoanThem';
const SESSION_SET = '/thuLaoRieng/buoi/dat';
const SLIP = '/phieuLuong/xem';
const MY_SLIP = '/phieuLuong/cuaToi';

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

const withKey = (who: Who, path: string, body: Record<string, unknown>) =>
  who.fetch(path, {
    method: 'POST',
    headers: {
      ...jsonHeaders(),
      'idempotency-key': `${Date.now()}.${crypto.randomUUID()}`,
    },
    body: JSON.stringify(body),
  });

describe('the sentence of one line', () => {
  const row = { thuong: 0, khoanThem: 0, tong: 300 };
  const lines = [
    { vaiTro: 'chinh' as const, donGia: 100, bac: 'hoSo' as const },
    { vaiTro: 'chinh' as const, donGia: 100, bac: 'hoSo' as const },
    { vaiTro: 'chinh' as const, donGia: 100, bac: 'lop' as const },
  ];

  it('writes the terms that are not 0, in order, when they add up to the sessions counted', () => {
    const terms = { lichLop: 4, hoanHuy: 2, giaoNguoiKhac: 0, dayThay: 1 };
    expect(sumOfTerms(terms)).toBe(3);
    const explained = explainCoach({ terms, lines, row, manual: [] });
    expect(explained.khop).toBe(true);
    expect(explained.ve).toEqual([
      { loai: 'lichLop', soBuoi: 4 },
      { loai: 'hoanHuy', soBuoi: 2 },
      { loai: 'dayThay', soBuoi: 1 },
    ]);
    expect(explained.tien).toEqual([
      { vaiTro: 'chinh', soBuoi: 1, donGia: 100, bac: 'lop', thanhTien: 100 },
      { vaiTro: 'chinh', soBuoi: 2, donGia: 100, bac: 'hoSo', thanhTien: 200 },
    ]);
  });

  it('shows no sentence when the terms do not add up to the sessions counted', () => {
    const explained = explainCoach({
      terms: { lichLop: 4, hoanHuy: 2 },
      lines,
      row,
      manual: [],
    });
    expect(explained).toMatchObject({
      khop: false,
      ve: [],
      tien: [],
      soBuoiTinhCong: 3,
      tong: 300,
    });
  });

  it('shows no sentence when the money does not give the total of the pay table', () => {
    const explained = explainCoach({
      terms: { lichLop: 3 },
      lines,
      row: { ...row, tong: 999 },
      manual: [],
    });
    expect(explained.khop).toBe(false);
    expect(explained.ve).toEqual([]);
  });

  it('reads the total in Vietnamese words with the receipt rules', () => {
    expect(amountInWords(1_500_000)).toBe('Một triệu năm trăm nghìn đồng');
    expect(amountInWords(0)).toBe('Không đồng');
    expect(amountInWords(-200_000)).toBe('Âm hai trăm nghìn đồng');
  });
});

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'pl-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'pl-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'pl-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'pl-kt', 'edu_ke_toan');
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
  /** A session of a class; a taken one has one student present. */
  const session = async (
    lopId: number,
    ngay: string,
    hlvId: string | null,
    trangThai = 'da_diem_danh',
  ) => {
    await q
      .insertInto('eduBuoiHoc')
      .values({
        lopId,
        ngay,
        gioBatDau: '17:30',
        gioKetThuc: '19:00',
        hlvId,
        trangThai,
      })
      .execute();
    const row = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .where('lopId', '=', lopId)
      .where('ngay', '=', ngay)
      .executeTakeFirstOrThrow();
    if (trangThai === 'da_diem_danh')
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
  /**
   * January: class A belongs to A, class B to B.
   * A: 5 sessions of class A − 2 postponed or cancelled − 1 taught by B + 1 taught for B = 3.
   * B: 3 sessions of class B − 1 postponed − 1 taught by A + 1 taught for A + 1 as assistant = 3.
   */
  const january = async () => {
    await session(ids.lopA, '2027-01-04', hlvA.id);
    const assisted = await session(ids.lopA, '2027-01-05', hlvA.id);
    await assist(assisted, ids.lopA, '2027-01-05', hlvB.id);
    await session(ids.lopA, '2027-01-06', hlvA.id, 'hoan');
    await session(ids.lopA, '2027-01-07', hlvA.id, 'huy');
    await session(ids.lopA, '2027-01-08', hlvB.id);
    const ownB = await session(ids.lopB, '2027-01-09', hlvB.id);
    const forB = await session(ids.lopB, '2027-01-11', hlvA.id);
    await session(ids.lopB, '2027-01-12', hlvB.id, 'hoan');
    return { ownB, forB };
  };
  const rowOf = (data: any, userId: string) =>
    data.rows.find((row: any) => row.userId === userId);
  const view = async (thang: string) =>
    (await json(await post(admin, VIEW, { thang }))).data;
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
    january,
    rowOf,
    view,
  };
}

test('a month with a substitute, postponed and cancelled sessions and an assistant: the sentence adds up to the sessions counted', async ({
  testApp,
  connection,
}) => {
  const s = await setup(testApp, connection);
  await s.january();

  const mine = await json(
    await post(s.hlvA.session, MINE, { thang: '2027-01' }),
  );
  expect(mine.data.rows).toHaveLength(1);
  expect(mine.data.rows[0].phepTinh).toEqual({
    khop: true,
    ve: [
      { loai: 'lichLop', soBuoi: 5 },
      { loai: 'hoanHuy', soBuoi: 2 },
      { loai: 'giaoNguoiKhac', soBuoi: 1 },
      { loai: 'dayThay', soBuoi: 1 },
    ],
    soBuoiTinhCong: 3,
    tien: [
      {
        vaiTro: 'chinh',
        soBuoi: 3,
        donGia: 150_000,
        bac: 'hoSo',
        thanhTien: 450_000,
      },
    ],
    chinhTay: [],
    thuong: 0,
    khoanThem: 0,
    tong: 450_000,
  });
  // The coach's own numbers only: nothing of B in A's answer.
  expect(JSON.stringify(mine)).not.toContain(s.hlvB.id);

  const month = await s.view('2027-01');
  const b = s.rowOf(month, s.hlvB.id);
  expect(b.soBuoiChinh + b.soBuoiTroGiang).toBe(3);
  expect(b.phepTinh.khop).toBe(true);
  expect(b.phepTinh.ve).toEqual([
    { loai: 'lichLop', soBuoi: 3 },
    { loai: 'hoanHuy', soBuoi: 1 },
    { loai: 'giaoNguoiKhac', soBuoi: 1 },
    { loai: 'dayThay', soBuoi: 1 },
    { loai: 'troGiang', soBuoi: 1 },
  ]);
  expect(b.phepTinh.tien).toEqual([
    {
      vaiTro: 'chinh',
      soBuoi: 2,
      donGia: 200_000,
      bac: 'hoSo',
      thanhTien: 400_000,
    },
    {
      vaiTro: 'tro_giang',
      soBuoi: 1,
      donGia: 60_000,
      bac: 'hoSo',
      thanhTien: 60_000,
    },
  ]);
  for (const row of month.rows)
    expect(
      row.phepTinh.ve.reduce(
        (sum: number, term: any) =>
          sum +
          (['lichLop', 'dayThay', 'dongDay', 'troGiang'].includes(term.loai)
            ? 1
            : -1) *
            term.soBuoi,
        0,
      ),
    ).toBe(row.soBuoiChinh + row.soBuoiTroGiang);
});

test('an open month counts the sessions not taken yet and a session with nobody written down', async ({
  testApp,
  connection,
}) => {
  const s = await setup(testApp, connection);
  await s.session(s.ids.lopA, '2027-02-01', s.hlvA.id);
  await s.session(s.ids.lopA, '2027-02-02', null);
  await s.session(s.ids.lopA, '2027-02-10', s.hlvA.id, 'du_kien');
  const a = s.rowOf(await s.view('2027-02'), s.hlvA.id);
  expect(a.phepTinh).toMatchObject({
    khop: true,
    ve: [
      { loai: 'lichLop', soBuoi: 3 },
      { loai: 'chuaDiemDanh', soBuoi: 1 },
      { loai: 'khongNguoiDay', soBuoi: 1 },
    ],
    soBuoiTinhCong: 1,
  });
});

test('the coach of the class changes mid-month through a milestone: each coach is in charge of the sessions of their own days', async ({
  testApp,
  connection,
}) => {
  const s = await setup(testApp, connection);
  await s.session(s.ids.lopA, '2027-02-01', s.hlvA.id);
  await s.session(s.ids.lopA, '2027-02-02', s.hlvA.id);
  await s.session(s.ids.lopA, '2027-02-04', s.hlvA.id);
  // From the 10th class A belongs to B (E-07); class A's coach of today is now B.
  expect(
    (
      await post(s.admin, '/lop/moc/tao', {
        lopId: s.ids.lopA,
        loai: 'hlv',
        ngayApDung: '2027-02-10',
        hlvId: s.hlvB.id,
        apDung: true,
      })
    ).status,
  ).toBe(200);
  await s.session(s.ids.lopA, '2027-02-10', s.hlvB.id);
  await s.session(s.ids.lopA, '2027-02-11', s.hlvB.id);
  const month = await s.view('2027-02');
  const a = s.rowOf(month, s.hlvA.id);
  const b = s.rowOf(month, s.hlvB.id);
  // Not "taught for B": the first three days were A's own class.
  expect(a.phepTinh).toMatchObject({
    khop: true,
    ve: [{ loai: 'lichLop', soBuoi: 3 }],
    soBuoiTinhCong: 3,
  });
  expect(b.phepTinh).toMatchObject({
    khop: true,
    ve: [{ loai: 'lichLop', soBuoi: 2 }],
    soBuoiTinhCong: 2,
  });
});

test('the payslip gives the total of the pay table of the same period, tiers, manual rows and extras included, and the sentence goes when it no longer adds up', async ({
  testApp,
  connection,
}) => {
  const s = await setup(testApp, connection);
  const { ownB, forB } = await s.january();
  // A is paid a rate of their own for the session taught for B (E-06), B gets a manual session and a refereeing fee.
  expect(
    (
      await withKey(s.admin, SESSION_SET, {
        userId: s.hlvA.id,
        buoiHocId: forB,
        vaiTro: 'chinh',
        soTien: 300_000,
        lyDo: 'Dạy thay lớp nâng cao',
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await withKey(s.admin, MANUAL, {
        userId: s.hlvB.id,
        thang: '2027-01',
        soBuoi: 1,
        vaiTro: 'chinh',
        lyDo: 'doi_soat',
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await withKey(s.admin, EXTRA, {
        thang: '2027-01',
        userId: s.hlvB.id,
        loai: 'trong_tai',
        soTien: 300_000,
      })
    ).status,
  ).toBe(200);
  expect((await withKey(s.admin, CLOSE, { thang: '2027-01' })).status).toBe(
    200,
  );

  const table = await s.view('2027-01');
  expect(table.daKhoa).toBe(true);
  for (const who of [s.hlvA, s.hlvB]) {
    const row = s.rowOf(table, who.id);
    const slip = (
      await json(
        await post(s.admin, SLIP, { thang: '2027-01', userId: who.id }),
      )
    ).data;
    expect(slip.tong).toBe(row.tong);
    expect(slip.phepTinh.khop).toBe(true);
    const parts =
      slip.phepTinh.tien.reduce((sum: number, g: any) => sum + g.thanhTien, 0) +
      slip.phepTinh.chinhTay.reduce(
        (sum: number, g: any) => sum + g.thanhTien,
        0,
      ) +
      slip.phepTinh.thuong +
      slip.phepTinh.khoanThem;
    expect(parts).toBe(slip.tong);
  }
  const slipA = (
    await json(
      await post(s.admin, SLIP, { thang: '2027-01', userId: s.hlvA.id }),
    )
  ).data;
  expect(slipA).toMatchObject({
    daKhoa: true,
    ten: 'HLV A',
    tong: 600_000,
    bangChu: 'Sáu trăm nghìn đồng',
  });
  expect(slipA.phepTinh.tien).toEqual([
    {
      vaiTro: 'chinh',
      soBuoi: 1,
      donGia: 300_000,
      bac: 'buoi',
      thanhTien: 300_000,
    },
    {
      vaiTro: 'chinh',
      soBuoi: 2,
      donGia: 150_000,
      bac: 'hoSo',
      thanhTien: 300_000,
    },
  ]);
  const slipB = (
    await json(
      await post(s.admin, SLIP, { thang: '2027-01', userId: s.hlvB.id }),
    )
  ).data;
  // 2 × 200.000 + 60.000 + a manual session at 200.000 + 300.000 refereeing.
  expect(slipB.tong).toBe(960_000);
  expect(slipB.bangChu).toBe('Chín trăm sáu mươi nghìn đồng');
  expect(slipB.phepTinh.chinhTay).toEqual([
    { vaiTro: 'chinh', soBuoi: 1, donGia: 200_000, thanhTien: 200_000 },
  ]);
  expect(slipB.khoanThem).toEqual([
    { id: expect.any(Number), loai: 'trong_tai', soTien: 300_000 },
  ]);
  // The note of an extra never reaches the payslip.
  expect(slipB.khoanThem[0]).not.toHaveProperty('ghiChu');
  // The accountant reads it too.
  expect(
    (
      await post(s.keToan.session, SLIP, {
        thang: '2027-01',
        userId: s.hlvA.id,
      })
    ).status,
  ).toBe(200);

  // A session row changed behind the closed month (A written as assistant of B's session): the terms no longer give the
  // frozen lines. The sentence is not shown, the flag is up, and no number moves.
  await s.assist(ownB, s.ids.lopB, '2027-01-09', s.hlvA.id);
  const after = await s.view('2027-01');
  const a = s.rowOf(after, s.hlvA.id);
  expect(a.tong).toBe(600_000);
  expect(a.phepTinh).toMatchObject({ khop: false, ve: [], tien: [] });
  expect(s.rowOf(after, s.hlvB.id).phepTinh.khop).toBe(true);
  const flagged = (
    await json(await post(s.hlvA.session, MY_SLIP, { thang: '2027-01' }))
  ).data;
  expect(flagged).toMatchObject({
    tong: 600_000,
    phepTinh: { khop: false, ve: [] },
  });
});

test('a coach reads their own payslip only; the branch manager and other coaches are refused; 401 without a session', async ({
  testApp,
  connection,
  request,
}) => {
  const s = await setup(testApp, connection);
  await s.january();
  const own = await json(
    await post(s.hlvA.session, MY_SLIP, { thang: '2027-01' }),
  );
  expect(own.data).toMatchObject({ userId: s.hlvA.id, tong: 450_000 });
  expect(JSON.stringify(own)).not.toContain(s.hlvB.id);
  // Coach A cannot read coach B's payslip, nor the branch manager anyone's.
  expect(
    (await post(s.hlvA.session, SLIP, { thang: '2027-01', userId: s.hlvB.id }))
      .status,
  ).toBe(403);
  expect(
    (await post(s.hlvA.session, SLIP, { thang: '2027-01', userId: s.hlvA.id }))
      .status,
  ).toBe(403);
  expect(
    (
      await post(s.managerA.session, SLIP, {
        thang: '2027-01',
        userId: s.hlvA.id,
      })
    ).status,
  ).toBe(403);
  // Their own route takes no user id: one sent along is refused or ignored, never followed.
  const smuggled = await post(s.hlvA.session, MY_SLIP, {
    thang: '2027-01',
    userId: s.hlvB.id,
  });
  if (smuggled.status === 200)
    expect((await json(smuggled)).data.userId).toBe(s.hlvA.id);
  else expect(smuggled.status).toBe(400);
  // No coach profile, no payslip.
  expect(
    (await post(s.managerA.session, MY_SLIP, { thang: '2027-01' })).status,
  ).toBe(404);
  expect(
    (await post(s.admin, SLIP, { thang: '2027-01', userId: 'nobody' })).status,
  ).toBe(404);
  for (const [route, body] of [
    [SLIP, { thang: '2027-01', userId: s.hlvA.id }],
    [MY_SLIP, { thang: '2027-01' }],
  ] as const) {
    const anonymous = await request(route, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    });
    expect(anonymous.status).toBe(401);
  }
});
