import { afterEach, beforeEach, expect, vi } from 'vitest';

import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const VIEW = '/kyLuong/xem';
const TIERS = '/kyLuong/bac/dat';
const CLOSE = '/kyLuong/khoa';
const PAY = '/kyLuong/chi';
const UNPAY = '/kyLuong/huyChi';
const REOPEN = '/kyLuong/moLai';
const CSV = '/kyLuong/xuatCsv';
const MANUAL = '/chamCong/chinhTay';
const NEW_FUND = '/soQuy/quy/taoMoi';
const CHECK = '/kyLuong/kiemTra';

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
const text = async (response: Response) =>
  JSON.stringify(await response.json());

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

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'kl-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'kl-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'kl-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'kl-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  await q.deleteFrom('eduBoDem').allowAllRows().execute();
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
  const session = async (ngay: string, hlvId: string, marks: string[]) => {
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
    const students = [ids.hocVienA, ids.hocVienB];
    for (const [index, trangThai] of marks.entries())
      await q
        .insertInto('eduDiemDanh')
        .values({
          buoiHocId: Number(row.id),
          hocVienId: students[index],
          trangThai,
        })
        .execute();
    return Number(row.id);
  };
  const fund = async (soDuDau: number, ten: string) => {
    const response = await post(admin, NEW_FUND, {
      ngayBatDau: '2027-01-01',
      soDuDau,
      ten,
      loai: 'tien_mat',
      coSoId: ids.coSoA,
    });
    expect(response.status).toBe(201);
    return (await json(response)).data.id as number;
  };
  return { admin, hlvA, hlvB, managerA, keToan, ids, q, session, fund };
}

test('the bonus is the highest step reached, only for the main coach, at the edges of the steps', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, keToan, ids, q, session } = await setup(
    testApp,
    connection,
  );
  // 0, 1 and 2 students present: just under the first step, on it, on the second (a "vang" does not count).
  await session('2027-01-05', hlvA.id, []);
  await session('2027-01-12', hlvA.id, ['co_mat', 'vang']);
  const third = await session('2027-01-19', hlvA.id, ['co_mat', 'hoc_bu']);
  await q
    .insertInto('eduBuoiHocGiaoVien')
    .values({
      buoiHocId: third,
      lopId: ids.lopA,
      ngay: '2027-01-19',
      userId: hlvB.id,
      vaiTro: 'tro_giang',
      nguon: 'lich',
      createdAt: new Date(),
    })
    .execute();

  // Only the administrator sets the table; steps are whole numbers from a month that exists.
  const steps = {
    tuThang: '2027-01',
    bac: [
      { tuHocVien: 1, tienMotBuoi: 20_000 },
      { tuHocVien: 2, tienMotBuoi: 35_000 },
    ],
  };
  expect((await withKey(keToan.session, TIERS, steps)).status).toBe(403);
  expect(
    (await withKey(admin, TIERS, { ...steps, tuThang: '2026-12' })).status,
  ).toBe(400);
  expect(
    (
      await withKey(admin, TIERS, {
        ...steps,
        bac: [
          { tuHocVien: 1, tienMotBuoi: 20_000 },
          { tuHocVien: 1, tienMotBuoi: 30_000 },
        ],
      })
    ).status,
  ).toBe(400);
  expect((await withKey(admin, TIERS, steps)).status).toBe(200);

  const month = (
    await json(await post(keToan.session, VIEW, { thang: '2027-01' }))
  ).data;
  const rowA = month.rows.find((row: any) => row.userId === hlvA.id);
  const rowB = month.rows.find((row: any) => row.userId === hlvB.id);
  // 3 sessions at 150.000, bonus 0 + 20.000 + 35.000 (not 55.000 + 20.000: the steps are not added up).
  expect(rowA).toMatchObject({
    tienChinh: 450_000,
    thuong: 55_000,
    tong: 505_000,
  });
  // The assistant is paid their own rate and has no bonus.
  expect(rowB).toMatchObject({
    soBuoiTroGiang: 1,
    tienTroGiang: 60_000,
    thuong: 0,
    tong: 60_000,
  });
  expect(month.daKhoa).toBe(false);
});

test('closing a month freezes it: the lines stay, the work and the attendance cannot change, and a second closing is refused', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, keToan, q, session } = await setup(
    testApp,
    connection,
  );
  const first = await session('2027-01-05', hlvA.id, ['co_mat']);
  await withKey(admin, TIERS, {
    tuThang: '2027-01',
    bac: [{ tuHocVien: 1, tienMotBuoi: 20_000 }],
  });

  // The accountant reads and pays, the administrator alone closes.
  expect(
    (await withKey(keToan.session, CLOSE, { thang: '2027-01' })).status,
  ).toBe(403);
  expect((await withKey(admin, CLOSE, { thang: '2026-12' })).status).toBe(400);
  const key = `${Date.now()}.${crypto.randomUUID()}`;
  const closed = await withKey(admin, CLOSE, { thang: '2027-01' }, key);
  expect(closed.status).toBe(200);
  const body = await json(closed);
  expect(body.data).toMatchObject({ thang: '2027-01', tongTien: 170_000 });
  expect(
    await json(await withKey(admin, CLOSE, { thang: '2027-01' }, key)),
  ).toEqual(body);
  const again = await withKey(admin, CLOSE, { thang: '2027-01' });
  expect(again.status).toBe(400);
  expect(await text(again)).toContain('EDU_PAY_PERIOD_ALREADY_CLOSED');
  expect(await q.selectFrom('eduKyLuong').select('id').execute()).toHaveLength(
    1,
  );

  // The rate and the bonus table change afterwards: the month does not move.
  await q
    .updateTable('eduHoSoGv')
    .set({ thuLaoMotBuoi: 999_000 })
    .where('userId', '=', hlvA.id)
    .execute();
  const frozen = (await json(await post(admin, VIEW, { thang: '2027-01' })))
    .data;
  expect(frozen.daKhoa).toBe(true);
  expect(frozen.tong).toBe(170_000);
  expect(
    (
      await withKey(admin, TIERS, {
        tuThang: '2027-01',
        bac: [{ tuHocVien: 1, tienMotBuoi: 1 }],
      })
    ).status,
  ).toBe(400);

  // No manual row, no change of teacher in the month; a month after it is still open.
  const manual = await withKey(admin, MANUAL, {
    userId: hlvA.id,
    thang: '2027-01',
    soBuoi: 1,
    vaiTro: 'chinh',
    lyDo: 'quen_cham',
  });
  expect(manual.status).toBe(400);
  expect(await text(manual)).toContain('EDU_PAY_PERIOD_LOCKED');
  const change = await withKey(admin, '/buoiHoc/doiGiaoVien', {
    buoiHocId: first,
    hlvId: hlvB.id,
    lyDo: 'đổi lịch dạy',
  });
  expect(change.status).toBe(400);
  expect(await text(change)).toContain('EDU_PAY_PERIOD_LOCKED');
  expect(
    (
      await withKey(admin, MANUAL, {
        userId: hlvA.id,
        thang: '2027-02',
        soBuoi: 1,
        vaiTro: 'chinh',
        lyDo: 'quen_cham',
      })
    ).status,
  ).toBe(200);
});

test('paying a coach takes the money from a fund that holds enough, once per period, as one cash-book entry', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, managerA, keToan, q, session, fund } = await setup(
    testApp,
    connection,
  );
  await session('2027-01-05', hlvA.id, ['co_mat']);
  await withKey(admin, TIERS, {
    tuThang: '2027-01',
    bac: [{ tuHocVien: 1, tienMotBuoi: 20_000 }],
  });
  const body = (quyId: number, extra = {}) => ({
    thang: '2027-01',
    userId: hlvA.id,
    quyId,
    ngay: '2027-02-02',
    ...extra,
  });
  const poor = await fund(100_000, 'Quỹ thiếu');
  const rich = await fund(1_000_000, 'Quỹ đủ');

  // Not before the period is closed.
  const early = await withKey(keToan.session, PAY, body(rich));
  expect(early.status).toBe(400);
  expect(await text(early)).toContain('EDU_PAY_PERIOD_NOT_CLOSED');
  expect((await withKey(admin, CLOSE, { thang: '2027-01' })).status).toBe(200);

  // A coach and a branch manager do not pay; a day before the ledger is refused; a fund that is short is refused.
  for (const person of [hlvA, managerA])
    expect((await withKey(person.session, PAY, body(rich))).status).toBe(403);
  expect(
    (await withKey(keToan.session, PAY, body(rich, { ngay: '2026-12-31' })))
      .status,
  ).toBe(400);
  const short = await withKey(keToan.session, PAY, body(poor));
  expect(short.status).toBe(400);
  expect(await text(short)).toContain('EDU_INSUFFICIENT_FUND');
  expect(
    (await withKey(keToan.session, PAY, body(rich, { userId: 'nobody' })))
      .status,
  ).toBe(404);
  // A coach without any work has nothing to be paid.
  expect(
    (await withKey(keToan.session, PAY, body(rich, { userId: hlvB.id })))
      .status,
  ).toBe(400);
  expect(await q.selectFrom('eduChiLuong').select('id').execute()).toHaveLength(
    0,
  );

  const key = `${Date.now()}.${crypto.randomUUID()}`;
  const paid = await withKey(keToan.session, PAY, body(rich), key);
  expect(paid.status).toBe(201);
  const result = await json(paid);
  expect(result.data).toMatchObject({ soTien: 170_000, soDuSau: 830_000 });
  expect(result.data.soChungTu).toMatch(/^PC/u);
  // The same key replays the answer without a second entry.
  expect(
    await json(await withKey(keToan.session, PAY, body(rich), key)),
  ).toEqual(result);
  // A new request for the same coach and period is refused.
  const twice = await withKey(keToan.session, PAY, body(rich));
  expect(twice.status).toBe(400);
  expect(await text(twice)).toContain('EDU_ALREADY_PAID');

  const entries = await q
    .selectFrom('eduSoQuy')
    .select(['loai', 'danhMuc', 'soTien', 'trangThai', 'nguon'])
    .where('quyId', '=', rich)
    .execute();
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({
    loai: 'chi',
    danhMuc: 'luong',
    soTien: 170_000,
    trangThai: 'da_ghi',
    nguon: 'chi_luong',
  });
  expect(await q.selectFrom('eduChiLuong').select('id').execute()).toHaveLength(
    1,
  );

  // The month shows who was paid.
  const month = (
    await json(await post(keToan.session, VIEW, { thang: '2027-01' }))
  ).data;
  expect(month.daChi).toHaveLength(1);
  expect(month.daChi[0]).toMatchObject({ userId: hlvA.id, soTien: 170_000 });

  // The export is a CSV text, with a formula-looking name kept as plain text.
  const csv = await json(await post(keToan.session, CSV, { thang: '2027-01' }));
  expect(csv.data.tenTep).toBe('luong-2027-01.csv');
  expect(csv.data.csv.split('\r\n')[0]).toContain('userId,ten');
  expect(csv.data.csv).toContain(`${hlvA.id},HLV A`);
  expect((await post(managerA.session, CSV, { thang: '2027-01' })).status).toBe(
    403,
  );
});

test('two coaches of one period are paid with two vouchers (V-02)', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, keToan, q, session, fund } = await setup(
    testApp,
    connection,
  );
  await session('2027-01-05', hlvA.id, ['co_mat']);
  await session('2027-01-06', hlvB.id, ['co_mat']);
  expect((await withKey(admin, CLOSE, { thang: '2027-01' })).status).toBe(200);
  const quyId = await fund(1_000_000, 'Quỹ đủ');

  for (const person of [hlvA, hlvB]) {
    const paid = await withKey(keToan.session, PAY, {
      thang: '2027-01',
      userId: person.id,
      quyId,
      ngay: '2027-02-02',
    });
    expect(paid.status).toBe(201);
  }

  const entries = await q
    .selectFrom('eduSoQuy')
    .select(['soTien', 'nguon', 'nguonId'])
    .where('quyId', '=', quyId)
    .orderBy('id')
    .execute();
  const payouts = await q
    .selectFrom('eduChiLuong')
    .select('id')
    .orderBy('id')
    .execute();
  expect(
    entries.map((entry: any) => [entry.nguon, Number(entry.nguonId)]),
  ).toEqual(payouts.map((payout: any) => ['chi_luong', Number(payout.id)]));
  expect(entries.map((entry: any) => Number(entry.soTien))).toEqual([
    150_000, 200_000,
  ]);
});

test('the administrator cancels a payment and the coach is paid again, twice in a row (V-02)', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, keToan, q, session, fund } = await setup(
    testApp,
    connection,
  );
  await session('2027-01-05', hlvA.id, ['co_mat']);
  expect((await withKey(admin, CLOSE, { thang: '2027-01' })).status).toBe(200);
  const quyId = await fund(1_000_000, 'Quỹ đủ');
  const pay = () =>
    withKey(keToan.session, PAY, {
      thang: '2027-01',
      userId: hlvA.id,
      quyId,
      ngay: '2027-02-02',
    });
  const view = async () =>
    (await json(await post(keToan.session, VIEW, { thang: '2027-01' }))).data;

  for (let round = 1; round <= 2; round += 1) {
    const paid = await pay();
    expect(paid.status).toBe(201);
    expect((await json(paid)).data.soDuSau).toBe(850_000);
    const chiLuongId = (await view()).daChi[0].id as number;
    const body = { chiLuongId, lyDo: 'Chi nhầm quỹ' };

    // The accountant pays but does not cancel, and a reason is required.
    expect((await withKey(keToan.session, UNPAY, body)).status).toBe(403);
    expect((await withKey(admin, UNPAY, { chiLuongId, lyDo: '' })).status).toBe(
      400,
    );

    const key = `${Date.now()}.${crypto.randomUUID()}`;
    expect((await withKey(admin, UNPAY, body, key)).status).toBe(200);
    expect((await withKey(admin, UNPAY, body, key)).status).toBe(200);
    const again = await withKey(admin, UNPAY, body);
    expect(again.status).toBe(400);
    expect(await text(again)).toContain('EDU_PAYOUT_ALREADY_CANCELLED');
    expect((await view()).daChi).toEqual([]);
  }
  expect((await pay()).status).toBe(201);

  const payouts = await q
    .selectFrom('eduChiLuong')
    .select(['lanChi', 'trangThai', 'lyDoHuy'])
    .orderBy('id')
    .execute();
  expect(
    payouts.map((row: any) => [Number(row.lanChi), row.trangThai]),
  ).toEqual([
    [1, 'da_huy'],
    [2, 'da_huy'],
    [3, 'hieu_luc'],
  ]);
  expect(payouts[0].lyDoHuy).toBe('Chi nhầm quỹ');
  const entries = await q
    .selectFrom('eduSoQuy')
    .select('trangThai')
    .where('quyId', '=', quyId)
    .orderBy('id')
    .execute();
  expect(entries.map((row: any) => row.trangThai)).toEqual([
    'da_huy',
    'da_huy',
    'da_ghi',
  ]);
});

test('a payment of a closed cash-book month stays, and two payments sent at once pay once (V-02)', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, keToan, q, session, fund } = await setup(
    testApp,
    connection,
  );
  await session('2027-01-05', hlvA.id, ['co_mat']);
  expect((await withKey(admin, CLOSE, { thang: '2027-01' })).status).toBe(200);
  const first = await fund(1_000_000, 'Quỹ một');
  const second = await fund(1_000_000, 'Quỹ hai');
  const answers = await Promise.all(
    [first, second].map((quyId) =>
      withKey(keToan.session, PAY, {
        thang: '2027-01',
        userId: hlvA.id,
        quyId,
        ngay: '2027-02-02',
      }),
    ),
  );
  expect(answers.filter((answer) => answer.status === 201)).toHaveLength(1);
  const payouts = await q.selectFrom('eduChiLuong').select('id').execute();
  expect(payouts).toHaveLength(1);

  await q
    .insertInto('eduKhoaThang')
    .values({ thang: '2027-02', khoaBoiId: 'x', khoaLuc: new Date() })
    .execute();
  const refused = await withKey(admin, UNPAY, {
    chiLuongId: Number(payouts[0].id),
    lyDo: 'Chi nhầm quỹ',
  });
  expect(refused.status).toBe(400);
  expect(await text(refused)).toContain('EDU_MONTH_LOCKED');
  expect(
    (await q.selectFrom('eduChiLuong').select('trangThai').execute())[0],
  ).toMatchObject({ trangThai: 'hieu_luc' });
});

test('a month is not closed while a session of it is open or has no coach, whatever the reason given (V-02)', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, ids, q, session } = await setup(testApp, connection);
  await session('2027-01-05', hlvA.id, ['co_mat']);
  const open = await session('2027-01-12', hlvA.id, []);
  const orphan = await session('2027-01-19', hlvA.id, ['co_mat']);
  const set = (id: number, values: Record<string, unknown>) =>
    q.updateTable('eduBuoiHoc').set(values).where('id', '=', id).execute();
  await set(open, { trangThai: 'du_kien' });
  await set(orphan, { hlvId: null });
  const close = (thang: string) =>
    withKey(admin, CLOSE, { thang, lyDoBoQua: 'Đã kiểm tra kỹ rồi' });
  const refusedWith = async (thang: string, code: string) => {
    const response = await close(thang);
    expect(response.status).toBe(400);
    expect(await text(response)).toContain(code);
  };

  await refusedWith('2027-02', 'EDU_PERIOD_NOT_ENDED');
  await refusedWith('2027-01', 'EDU_PERIOD_HAS_UNMARKED');
  const check = (await json(await post(admin, CHECK, { thang: '2027-01' })))
    .data;
  expect(check.chuaHetThang).toBe(false);
  expect(check.chuaDiemDanh.map((row: any) => row.id)).toEqual([open]);
  expect(check.thieuHlv.map((row: any) => row.id)).toEqual([orphan]);

  // A holiday of the branch covers the session nobody took.
  await q
    .insertInto('eduNgayNghi')
    .values({
      coSoId: ids.coSoA,
      tuNgay: '2027-01-12',
      denNgay: '2027-01-12',
      lyDo: 'Nghỉ lễ',
      trangThai: 'hieu_luc',
      nguoiTaoId: 'x',
      taoLuc: new Date().toISOString(),
    })
    .execute();
  await refusedWith('2027-01', 'EDU_PERIOD_HAS_NO_COACH');
  await set(orphan, { hlvId: hlvA.id });
  expect((await close('2027-01')).status).toBe(200);
});

test('a missing profile or assistant rate is skipped only with a reason, which is kept (V-02)', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, ids, q, session } = await setup(
    testApp,
    connection,
  );
  const first = await session('2027-01-05', hlvA.id, ['co_mat']);
  await session('2027-01-12', 'nguoi-khong-ho-so', []);
  await q
    .updateTable('eduHoSoGv')
    .set({ thuLaoTroGiang: null, thuLaoMotBuoi: 0 })
    .where('userId', '=', hlvB.id)
    .execute();
  await q
    .insertInto('eduBuoiHocGiaoVien')
    .values({
      buoiHocId: first,
      lopId: ids.lopA,
      ngay: '2027-01-05',
      userId: hlvB.id,
      vaiTro: 'tro_giang',
      nguon: 'lich',
      createdAt: new Date(),
    })
    .execute();

  const check = (await json(await post(admin, CHECK, { thang: '2027-01' })))
    .data;
  expect(check.thieuHoSo).toMatchObject([
    { userId: 'nguoi-khong-ho-so', soBuoi: 1 },
  ]);
  expect(check.thieuMucTroGiang).toMatchObject([{ userId: hlvB.id }]);
  expect(check.khongAiDen).toHaveLength(1);

  for (const lyDoBoQua of [undefined, 'ngắn quá']) {
    const refused = await withKey(admin, CLOSE, {
      thang: '2027-01',
      lyDoBoQua,
    });
    expect(refused.status).toBe(400);
    expect(await text(refused)).toContain('EDU_PERIOD_SKIP_REASON');
  }
  const closed = await withKey(admin, CLOSE, {
    thang: '2027-01',
    lyDoBoQua: 'Cộng tác viên đã trả tiền mặt',
  });
  expect(closed.status).toBe(200);
  expect(
    (await q.selectFrom('eduKyLuong').select('lyDoBoQua').execute())[0],
  ).toMatchObject({ lyDoBoQua: 'Cộng tác viên đã trả tiền mặt' });
});

test('a period is reopened once nobody is paid, and closing it again works the pay out anew (V-02)', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, keToan, q, session, fund } = await setup(
    testApp,
    connection,
  );
  const taught = await session('2027-01-05', hlvA.id, ['co_mat']);
  expect(
    (
      await withKey(admin, MANUAL, {
        thang: '2027-01',
        userId: hlvA.id,
        soBuoi: 1,
        vaiTro: 'chinh',
        lyDo: 'quen_cham',
      })
    ).status,
  ).toBe(200);
  const close = () => withKey(admin, CLOSE, { thang: '2027-01' });
  const reopen = (who = admin) =>
    withKey(who, REOPEN, { thang: '2027-01', lyDo: 'Gán nhầm HLV' });
  const view = async () =>
    (await json(await post(keToan.session, VIEW, { thang: '2027-01' }))).data;
  const payOf = (data: any, userId: string) =>
    data.rows.find((row: any) => row.userId === userId).tong as number;
  const move = (hlvId: string) =>
    q
      .updateTable('eduBuoiHoc')
      .set({ hlvId })
      .where('id', '=', taught)
      .execute();

  const early = await reopen();
  expect(early.status).toBe(400);
  expect(await text(early)).toContain('EDU_PAY_PERIOD_NOT_CLOSED');
  expect((await close()).status).toBe(200);
  expect(payOf(await view(), hlvA.id)).toBe(300_000);

  // Not while a payment is in force, and only the administrator.
  const quyId = await fund(1_000_000, 'Quỹ đủ');
  expect(
    (
      await withKey(keToan.session, PAY, {
        thang: '2027-01',
        userId: hlvA.id,
        quyId,
        ngay: '2027-02-02',
      })
    ).status,
  ).toBe(201);
  const paid = await reopen();
  expect(paid.status).toBe(400);
  expect(await text(paid)).toContain('EDU_PERIOD_HAS_PAYOUTS');
  const chiLuongId = (await view()).daChi[0].id as number;
  expect(
    (await withKey(admin, UNPAY, { chiLuongId, lyDo: 'Gán nhầm HLV' })).status,
  ).toBe(200);
  expect((await reopen(keToan.session)).status).toBe(403);
  expect((await reopen()).status).toBe(200);

  // The frozen lines are gone, the manual row stays, and a correction counts.
  await move(hlvB.id);
  const open = await view();
  expect(open.daKhoa).toBe(false);
  expect(payOf(open, hlvA.id)).toBe(150_000);
  expect(payOf(open, hlvB.id)).toBe(200_000);
  expect((await close()).status).toBe(200);
  const again = await view();
  expect(again.daKhoa).toBe(true);
  expect(payOf(again, hlvA.id)).toBe(150_000);
  expect(payOf(again, hlvB.id)).toBe(200_000);
  // Still one row for the month.
  expect(await q.selectFrom('eduKyLuong').select('id').execute()).toHaveLength(
    1,
  );
  const lines = await q
    .selectFrom('eduChamCong')
    .select(['userId', 'nguon'])
    .orderBy('id')
    .execute();
  expect(lines.map((row: any) => [row.userId, row.nguon])).toEqual([
    [hlvA.id, 'chinh_tay'],
    [hlvB.id, 'tu_dong'],
  ]);
});

const EXTRA = '/kyLuong/khoanThem';
const EXTRA_UNDO = '/kyLuong/khoanThem/huy';

test('work outside lessons is added with its kind, counted in the pay and frozen with the period', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, keToan, q, session, fund } = await setup(
    testApp,
    connection,
  );
  await session('2027-01-05', hlvA.id, ['co_mat']);
  const extra = (patch: Record<string, unknown> = {}) => ({
    thang: '2027-01',
    userId: hlvA.id,
    loai: 'trong_tai',
    soTien: 300_000,
    ...patch,
  });
  // The administrator alone writes it; "other" needs a note; the amount is above zero; the coach needs a profile.
  expect((await withKey(keToan.session, EXTRA, extra())).status).toBe(403);
  expect(
    await text(await withKey(admin, EXTRA, extra({ loai: 'khac' }))),
  ).toContain('EDU_NOTE_REQUIRED');
  expect((await withKey(admin, EXTRA, extra({ soTien: 0 }))).status).toBe(400);
  expect((await withKey(admin, EXTRA, extra({ soTien: -5 }))).status).toBe(400);
  expect(
    (await withKey(admin, EXTRA, extra({ userId: 'nobody' }))).status,
  ).toBe(404);

  const key = `${Date.now()}.${crypto.randomUUID()}`;
  const first = await json(await withKey(admin, EXTRA, extra(), key));
  expect(await json(await withKey(admin, EXTRA, extra(), key))).toEqual(first);
  const other = await json(
    await withKey(
      admin,
      EXTRA,
      extra({ loai: 'khac', soTien: 50_000, ghiChu: 'Hỗ trợ giải mẫu' }),
    ),
  );
  // A mistake is undone by an opposite row, once.
  expect((await withKey(admin, EXTRA_UNDO, { id: other.data.id })).status).toBe(
    200,
  );
  expect(
    await text(await withKey(admin, EXTRA_UNDO, { id: other.data.id })),
  ).toContain('EDU_ALREADY_REVERSED');
  expect(
    await q.selectFrom('eduKhoanLuong').select('id').execute(),
  ).toHaveLength(3);

  const view = (await json(await post(admin, VIEW, { thang: '2027-01' }))).data;
  const row = view.rows.find((item: any) => item.userId === hlvA.id);
  expect(row).toMatchObject({ khoanThem: 300_000, tong: 450_000 });
  expect(view.khoanThem.map((item: any) => item.soTien)).toEqual([
    300_000, 50_000, -50_000,
  ]);
  const csv = (await json(await post(admin, CSV, { thang: '2027-01' }))).data;
  expect(csv.csv).toContain('khoanThem');

  // Closed: the total holds it, and nothing more is added or undone.
  const closed = await json(await withKey(admin, CLOSE, { thang: '2027-01' }));
  expect(closed.data.tongTien).toBe(450_000);
  expect(await text(await withKey(admin, EXTRA, extra()))).toContain(
    'EDU_PAY_PERIOD_LOCKED',
  );
  expect(
    await text(await withKey(admin, EXTRA_UNDO, { id: first.data.id })),
  ).toContain('EDU_PAY_PERIOD_LOCKED');

  const paid = await json(
    await withKey(keToan.session, PAY, {
      thang: '2027-01',
      userId: hlvA.id,
      quyId: await fund(1_000_000, 'Quỹ lương'),
      ngay: '2027-02-02',
    }),
  );
  expect(paid.data.soTien).toBe(450_000);
});

const ADVANCE = '/kyLuong/ung';
const ADVANCE_CANCEL = '/kyLuong/huyUng';

test('an advance comes out of the next pay once, goes back when the pay is cancelled, and the rest carries over', async ({
  testApp,
  connection,
}) => {
  // Both months are over; set before signing in, since a session does not survive a jump of weeks.
  vi.setSystemTime(new Date('2027-03-03T03:00:00Z'));
  const { admin, hlvA, hlvB, keToan, q, session, fund } = await setup(
    testApp,
    connection,
  );
  await session('2027-01-05', hlvA.id, ['co_mat']);
  await session('2027-01-12', hlvA.id, ['co_mat']);
  const quyId = await fund(2_000_000, 'Quỹ lương');
  const advance = (patch: Record<string, unknown> = {}) => ({
    userId: hlvA.id,
    quyId,
    ngay: '2027-01-20',
    soTien: 200_000,
    ...patch,
  });
  const balance = async () =>
    (await json(await post(admin, '/soQuy/quy/danhSach', {}))).data.quy.find(
      (item: any) => item.id === quyId,
    ).soDu;

  // The accountant pays it, a coach does not; the fund must hold it.
  expect((await withKey(hlvB.session, ADVANCE, advance())).status).toBe(403);
  expect(
    await text(
      await withKey(keToan.session, ADVANCE, advance({ soTien: 9_000_000 })),
    ),
  ).toContain('EDU_INSUFFICIENT_FUND');
  const first = await json(await withKey(keToan.session, ADVANCE, advance()));
  expect(await balance()).toBe(1_800_000);
  // A second one: together they are more than the pay of the month.
  expect(
    (await withKey(keToan.session, ADVANCE, advance({ soTien: 250_000 })))
      .status,
  ).toBe(201);
  expect(await balance()).toBe(1_550_000);

  expect((await withKey(admin, CLOSE, { thang: '2027-01' })).status).toBe(200);
  const pay = { thang: '2027-01', userId: hlvA.id, quyId, ngay: '2027-02-02' };
  // Pay 300.000, advances 450.000: nothing leaves the fund and 150.000 stays owed.
  const paid = await json(await withKey(keToan.session, PAY, pay));
  expect(paid.data).toMatchObject({ soTien: 0, truUng: 300_000 });
  expect(await balance()).toBe(1_550_000);
  const view = async (thang: string) =>
    (await json(await post(admin, VIEW, { thang }))).data;
  expect((await view('2027-01')).conUng).toEqual([
    { userId: hlvA.id, conLai: 150_000 },
  ]);
  // An advance already taken out of a pay is not cancelled.
  expect(
    await text(
      await withKey(admin, ADVANCE_CANCEL, {
        id: first.data.id,
        lyDo: 'ghi nhầm',
      }),
    ),
  ).toContain('EDU_ADVANCE_DEDUCTED');

  // Cancelling the pay gives the advance back; paying again takes it out once, not twice.
  const payout = (await view('2027-01')).daChi[0];
  expect(
    (await withKey(admin, UNPAY, { chiLuongId: payout.id, lyDo: 'chi nhầm' }))
      .status,
  ).toBe(200);
  expect((await view('2027-01')).conUng).toEqual([
    { userId: hlvA.id, conLai: 450_000 },
  ]);
  expect((await withKey(keToan.session, PAY, pay)).status).toBe(201);
  expect((await view('2027-01')).conUng).toEqual([
    { userId: hlvA.id, conLai: 150_000 },
  ]);

  // The next month pays what is earned less what is left of the advances.
  await session('2027-02-02', hlvA.id, ['co_mat']);
  await session('2027-02-09', hlvA.id, ['co_mat']);
  expect((await withKey(admin, CLOSE, { thang: '2027-02' })).status).toBe(200);
  const next = await json(
    await withKey(keToan.session, PAY, {
      ...pay,
      thang: '2027-02',
      ngay: '2027-03-02',
    }),
  );
  expect(next.data).toMatchObject({ soTien: 150_000, truUng: 150_000 });
  expect(await balance()).toBe(1_400_000);
  expect((await view('2027-02')).conUng).toEqual([]);
  // Cash out in all: 450.000 advanced and 150.000 paid, which is the 600.000 earned in two months.
  const cash = await q
    .selectFrom('eduSoQuy')
    .select(['soTien'])
    .where('trangThai', '=', 'da_ghi')
    .where('loai', '=', 'chi')
    .execute();
  expect(
    cash.reduce((sum: number, row: any) => sum + Number(row.soTien), 0),
  ).toBe(600_000);
});

test('an advance not yet taken out is cancelled with its cash entry, which the cash book itself cannot cancel', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, keToan, q, fund } = await setup(testApp, connection);
  const quyId = await fund(500_000, 'Quỹ lương');
  const made = await json(
    await withKey(keToan.session, ADVANCE, {
      userId: hlvA.id,
      quyId,
      ngay: '2027-02-02',
      soTien: 100_000,
    }),
  );
  const entry = await q
    .selectFrom('eduSoQuy')
    .select(['id', 'nguon'])
    .where('soChungTu', '=', made.data.soChungTu)
    .executeTakeFirstOrThrow();
  expect(entry.nguon).toBe('ung_luong');
  expect(
    await text(
      await withKey(admin, '/soQuy/huy', {
        id: Number(entry.id),
        lyDo: 'thử hủy',
      }),
    ),
  ).toContain('EDU_ENTRY_FROM_PAYROLL');
  const body = { id: made.data.id, lyDo: 'ghi nhầm' };
  expect((await withKey(keToan.session, ADVANCE_CANCEL, body)).status).toBe(
    403,
  );
  expect((await withKey(admin, ADVANCE_CANCEL, body)).status).toBe(200);
  expect(await text(await withKey(admin, ADVANCE_CANCEL, body))).toContain(
    'EDU_ADVANCE_CANCELLED',
  );
  expect(
    (
      await q
        .selectFrom('eduSoQuy')
        .select('trangThai')
        .where('id', '=', Number(entry.id))
        .executeTakeFirstOrThrow()
    ).trangThai,
  ).toBe('da_huy');
});
