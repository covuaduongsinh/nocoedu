import { expect, onTestFinished, vi } from 'vitest';

import { todayVn } from '../../server/edu/so-du.js';
import { addDays } from '../../server/edu/thu-dot.js';
import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const MAKE = '/deNghiThu/tao';
const LIST = '/deNghiThu/danhSach';
const VOID = '/deNghiThu/huy';
const CONFIRM = '/deNghiThu/xacNhanDaThu';
const TODAY = '/trangChu/homNay';

type Q = Parameters<typeof seedSchool>[0];
type Session = Awaited<ReturnType<typeof adminSession>>;

const json = async (response: Response) => (await response.json()) as any;
const text = async (response: Response) =>
  JSON.stringify(await response.json());

const withKey = (
  who: Session,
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
  connection: Q,
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'dn-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'dn-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'dn-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'dn-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  await connection.query.deleteFrom('eduBoDem').allowAllRows().execute();
  await connection.query
    .deleteFrom('eduBangGia')
    .where('tuNgay', '>', '2026-01-01')
    .execute();
  await connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: 0 })
    .where('id', '=', ids.hocVienA)
    .execute();
  const student = await connection.query
    .selectFrom('eduHocVien')
    .select('ma')
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  return { admin, hlvA, managerA, keToan, ids, ma: String(student.ma) };
}

test('a demand has a code, the transfer note of the student, and the amount of one instalment; one is open at a time', async ({
  testApp,
  connection,
}) => {
  const { admin, ids, ma } = await setup(testApp, connection);
  const body = { hocVienId: ids.hocVienA, goiHocId: null, soBuoi: 40 };
  // No key, no price row, a missing package: refused.
  expect(
    (
      await admin.fetch(MAKE, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost',
        },
        body: JSON.stringify(body),
      })
    ).status,
  ).toBe(400);
  expect((await withKey(admin, MAKE, { ...body, soBuoi: 37 })).status).toBe(
    400,
  );
  expect(
    (await withKey(admin, MAKE, { hocVienId: ids.hocVienA, goiHocId: null }))
      .status,
  ).toBe(400);

  const key = `${Date.now()}.${crypto.randomUUID()}`;
  const made = await withKey(admin, MAKE, body, key);
  expect(made.status).toBe(201);
  const demand = (await json(made)).data;
  const year = todayVn().slice(0, 4);
  expect(demand.ma).toBe(`DN-${year}-00001`);
  expect(demand.noiDungCk).toBe(`HP ${ma} DN-${year}-00001`);
  // The first instalment of a 40 is exactly 3.000.000, whatever is asked.
  expect(demand.soTien).toBe(3_000_000);
  expect(await json(await withKey(admin, MAKE, body, key))).toEqual({
    data: demand,
  });

  // A second one for the same thing is refused while the first is open; asking for more than one instalment too.
  const again = await withKey(admin, MAKE, body);
  expect(again.status).toBe(400);
  expect(await text(again)).toContain('EDU_DEMAND_ALREADY_OPEN');
  expect(
    await connection.query.selectFrom('eduDeNghiThu').select('id').execute(),
  ).toHaveLength(1);
  const list = await json(await post(admin, LIST, {}));
  expect(list.data.tong).toBe(1);
  expect(list.data.rows[0]).toMatchObject({
    ma: demand.ma,
    trangThai: 'mo',
    quaHan: false,
  });
});

test('confirming runs the instalment payment once: one package, one receipt, one instalment, sessions credited at once for the first and waiting for the second', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const first = (
    await json(
      await withKey(admin, MAKE, {
        hocVienId: ids.hocVienA,
        goiHocId: null,
        soBuoi: 40,
      }),
    )
  ).data;
  const key = `${Date.now()}.${crypto.randomUUID()}`;
  const confirm = { id: first.id, hinhThuc: 'chuyen_khoan' };
  const paid = await withKey(admin, CONFIRM, confirm, key);
  expect(paid.status).toBe(201);
  const result = (await json(paid)).data;
  expect(await json(await withKey(admin, CONFIRM, confirm, key))).toEqual({
    data: result,
  });
  // Another request for the same demand finds it no longer open and writes nothing.
  const twice = await withKey(admin, CONFIRM, confirm);
  expect(twice.status).toBe(400);
  expect(await text(twice)).toContain('EDU_DEMAND_NOT_OPEN');

  const q = connection.query;
  expect(await q.selectFrom('eduGoiHoc').select('id').execute()).toHaveLength(
    1,
  );
  expect(
    await q
      .selectFrom('eduThanhToan')
      .select(['soTien', 'soPhieu', 'noiDungCk'])
      .execute(),
  ).toMatchObject([
    {
      soTien: 3_000_000,
      noiDungCk: first.noiDungCk,
    },
  ]);
  expect(await q.selectFrom('eduDotThu').select('id').execute()).toHaveLength(
    1,
  );
  const student = await q
    .selectFrom('eduHocVien')
    .select('soBuoiConLai')
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(Number(student.soBuoiConLai)).toBe(20);
  const demand = await q
    .selectFrom('eduDeNghiThu')
    .select(['trangThai', 'goiHocId', 'thanhToanId'])
    .where('id', '=', first.id)
    .executeTakeFirstOrThrow();
  expect(demand).toMatchObject({
    trangThai: 'da_thu',
    goiHocId: result.goiHocId,
    thanhToanId: result.thanhToanId,
  });

  // The second demand of the same package: the rest, due on the day the first instalment set; it waits (balance 20).
  const secondMade = await withKey(admin, MAKE, {
    hocVienId: ids.hocVienA,
    goiHocId: result.goiHocId,
  });
  expect(secondMade.status).toBe(201);
  const second = (await json(secondMade)).data;
  expect(second.soTien).toBe(2_500_000);
  const listed = await json(
    await post(admin, LIST, { trangThai: 'mo', hocVienId: ids.hocVienA }),
  );
  expect(listed.data.rows[0]).toMatchObject({
    dotThu: 2,
    hanNop: addDays(todayVn(), 7),
  });
  expect(
    (await withKey(admin, CONFIRM, { id: second.id, hinhThuc: 'tien_mat' }))
      .status,
  ).toBe(201);
  const instalments = await q
    .selectFrom('eduDotThu')
    .select(['thuTu', 'trangThai', 'soBuoi'])
    .orderBy('thuTu')
    .execute();
  expect(instalments.map((row) => [row.thuTu, row.trangThai])).toEqual([
    [1, 'da_cong'],
    [2, 'cho_cong'],
  ]);
  expect(await q.selectFrom('eduGoiHoc').select('id').execute()).toHaveLength(
    1,
  );
});

test('a demand is cancelled with a reason and never confirmed afterwards; the branch manager only reads their branch', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, managerA, keToan, ids } = await setup(
    testApp,
    connection,
  );
  const made = (
    await json(
      await withKey(admin, MAKE, {
        hocVienId: ids.hocVienA,
        goiHocId: null,
        soBuoi: 20,
      }),
    )
  ).data;
  const other = await withKey(admin, MAKE, {
    hocVienId: ids.hocVienB,
    goiHocId: null,
    soBuoi: 20,
  });
  expect(other.status).toBe(201);

  // The branch manager reads the demands of their branch and does nothing else; a coach sees nothing.
  const own = await json(await post(managerA.session, LIST, {}));
  expect(own.data.rows.map((row: any) => row.hocVienId)).toEqual([
    ids.hocVienA,
  ]);
  expect(
    (
      await withKey(managerA.session, VOID, {
        id: made.id,
        lyDo: 'đổi lịch học',
      })
    ).status,
  ).toBe(403);
  expect(
    (
      await withKey(managerA.session, CONFIRM, {
        id: made.id,
        hinhThuc: 'tien_mat',
      })
    ).status,
  ).toBe(403);
  expect((await post(hlvA.session, LIST, {})).status).toBe(403);

  // A reason is needed; the accountant may cancel; the row stays.
  expect(
    (await withKey(admin, VOID, { id: made.id, lyDo: 'ngắn' })).status,
  ).toBe(400);
  const voided = await withKey(keToan.session, VOID, {
    id: made.id,
    lyDo: 'phụ huynh đổi gói',
  });
  expect(voided.status).toBe(200);
  const row = await connection.query
    .selectFrom('eduDeNghiThu')
    .select(['trangThai', 'lyDoHuy', 'huyBoiId'])
    .where('id', '=', made.id)
    .executeTakeFirstOrThrow();
  expect(row).toMatchObject({
    trangThai: 'da_huy',
    lyDoHuy: 'phụ huynh đổi gói',
    huyBoiId: keToan.id,
  });
  const afterwards = await withKey(admin, CONFIRM, {
    id: made.id,
    hinhThuc: 'tien_mat',
  });
  expect(afterwards.status).toBe(400);
  expect(await text(afterwards)).toContain('EDU_DEMAND_NOT_OPEN');
  expect(
    await connection.query.selectFrom('eduThanhToan').select('id').execute(),
  ).toHaveLength(0);
  expect(
    (await withKey(admin, VOID, { id: made.id, lyDo: 'lần hai nữa' })).status,
  ).toBe(400);
});

test('the page of today counts the open demands and those past their deadline', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const made = (
    await json(
      await withKey(admin, MAKE, {
        hocVienId: ids.hocVienA,
        goiHocId: null,
        soBuoi: 20,
        hanNop: addDays(todayVn(), -1),
      }),
    )
  ).data;
  expect(made.id).toBeGreaterThan(0);
  const today = await json(await post(admin, TODAY, {}));
  expect(today.data.deNghiThu).toEqual({ tong: 1, quaHan: 1 });
  const list = await json(await post(admin, LIST, {}));
  expect(list.data.rows[0].quaHan).toBe(true);
});

test('the notice code of an open demand carries its amount and transfer note, only for who reads demands', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, ids } = await setup(testApp, connection);
  const demand = (
    await json(
      await withKey(admin, MAKE, {
        hocVienId: ids.hocVienA,
        goiHocId: null,
        soBuoi: 40,
      }),
    )
  ).data;
  const ask = { hocVienId: ids.hocVienA, deNghiThuId: demand.id };
  const answer = await post(admin, '/phieuBao/vietQr', {
    ...ask,
    // The amount of the demand wins over a typed one.
    soTien: 1000,
  });
  expect(answer.status).toBe(200);
  expect((await json(answer)).data.noiDungCk).toBe(demand.noiDungCk);

  // Another student's demand, and a coach, get nothing of it.
  expect(
    (
      await post(admin, '/phieuBao/vietQr', {
        ...ask,
        hocVienId: ids.hocVienB,
      })
    ).status,
  ).toBe(404);
  const coach = await post(hlvA.session, '/phieuBao/vietQr', ask);
  expect([403, 404]).toContain(coach.status);

  // Cancelled: it is no longer asked for.
  await withKey(admin, VOID, { id: demand.id, lyDo: 'Làm nhầm gói' });
  expect((await post(admin, '/phieuBao/vietQr', ask)).status).toBe(404);
});

// V-03: the third way money is taken refuses a closed month too.
test('confirming a demand into a closed month writes nothing and leaves it open', async ({
  testApp,
  connection,
}) => {
  // The day the money is dated may not be in the future.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-20T03:00:00Z') });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const { admin, ids } = await setup(testApp, connection);
  const demand = (
    await json(
      await withKey(admin, MAKE, {
        hocVienId: ids.hocVienA,
        goiHocId: null,
        soBuoi: 40,
      }),
    )
  ).data;
  await connection.query
    .insertInto('eduKhoaThang')
    .values({ thang: '2027-01', khoaBoiId: 'seed', khoaLuc: new Date() })
    .execute();
  const refused = await withKey(admin, CONFIRM, {
    id: demand.id,
    hinhThuc: 'tien_mat',
    ngay: '2027-01-05',
  });
  expect(refused.status).toBe(400);
  expect(await text(refused)).toContain('EDU_MONTH_LOCKED');
  const q = connection.query;
  expect(
    await q.selectFrom('eduThanhToan').select('id').execute(),
  ).toHaveLength(0);
  expect(await q.selectFrom('eduGoiHoc').select('id').execute()).toHaveLength(
    0,
  );
  expect(
    await q.selectFrom('eduDeNghiThu').select('trangThai').execute(),
  ).toEqual([{ trangThai: 'mo' }]);
});
