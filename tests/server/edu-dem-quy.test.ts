import { afterEach, beforeEach, expect, vi } from 'vitest';

import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

/**
 * Counting the cash of a fund (V-19): the book figure is told only after the count, a difference needs a reason, and
 * counting changes no balance. Made-up names only.
 */
const COUNT = '/soQuy/demQuy/ghi';
const STATE = '/soQuy/demQuy/tinhTrang';

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date'],
    now: new Date('2027-02-03T03:00:00Z'),
  });
});
afterEach(() => {
  vi.useRealTimers();
});

type Who = Awaited<ReturnType<typeof adminSession>>;
const json = async (response: Response) => (await response.json()) as any;
const count = (who: Who, body: Record<string, unknown>) =>
  who.fetch(COUNT, {
    method: 'POST',
    headers: {
      ...jsonHeaders(),
      'idempotency-key': `${Date.now()}.${crypto.randomUUID()}`,
    },
    body: JSON.stringify(body),
  });

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'dq-hlv-a', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'dq-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  await q.deleteFrom('eduBoDem').allowAllRows().execute();
  const fund = async (ten: string, loai: string, coSoId: number) => {
    const response = await post(admin, '/soQuy/quy/taoMoi', {
      ngayBatDau: '2027-01-01',
      soDuDau: 500_000,
      ten,
      loai,
      coSoId,
    });
    expect(response.status).toBe(201);
    return (await json(response)).data.id as number;
  };
  const cashA = await fund('Két A', 'tien_mat', ids.coSoA);
  const cashB = await fund('Két B', 'tien_mat', ids.coSoB);
  const bank = await fund('Tài khoản A', 'ngan_hang', ids.coSoA);
  return { admin, hlvA, managerA, ids, q, cashA, cashB, bank };
}

test('a count that differs needs a reason, is recorded with the book figure and moves no money', async ({
  testApp,
  connection,
}) => {
  const { managerA, q, cashA } = await setup(testApp, connection);

  const short = await count(managerA.session, {
    quyId: cashA,
    soDem: 450_000,
  });
  expect(short.status).toBe(400);
  const refusal = JSON.stringify(await short.json());
  expect(refusal).toContain('EDU_COUNT_REASON_REQUIRED');
  // The refusal says it differs, not by how much.
  expect(refusal).not.toContain('500000');
  expect(await q.selectFrom('eduDemQuy').select('id').execute()).toEqual([]);

  const saved = await count(managerA.session, {
    quyId: cashA,
    soDem: 450_000,
    lyDo: 'Thối nhầm cho phụ huynh',
  });
  expect(saved.status).toBe(200);
  expect((await json(saved)).data).toMatchObject({
    soDem: 450_000,
    soSo: 500_000,
    lech: -50_000,
  });
  const equal = await json(
    await count(managerA.session, { quyId: cashA, soDem: 500_000 }),
  );
  expect(equal.data.lech).toBe(0);

  const funds = (
    await json(await post(managerA.session, '/soQuy/quy/danhSach', {}))
  ).data.quy;
  expect(funds.find((fund: any) => fund.id === cashA).soDu).toBe(500_000);
  expect(await q.selectFrom('eduSoQuy').select('id').execute()).toEqual([]);
});

test('only cash funds of the caller are counted, and one not counted for over 7 days is overdue', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, managerA, cashA, cashB, bank } = await setup(
    testApp,
    connection,
  );
  expect(
    (await count(hlvA.session, { quyId: cashA, soDem: 500_000 })).status,
  ).toBe(403);
  expect(
    (await count(managerA.session, { quyId: cashB, soDem: 500_000 })).status,
  ).toBe(404);
  const wrong = await count(managerA.session, { quyId: bank, soDem: 500_000 });
  expect(JSON.stringify(await wrong.json())).toContain('EDU_COUNT_CASH_ONLY');

  const state = async (who: Who) =>
    (await json(await post(who, STATE, {}))).data.quy;
  // Opened more than 7 days ago and never counted.
  expect(await state(managerA.session)).toEqual([
    { quyId: cashA, ten: 'Két A', quaHan: true, lanCuoi: null },
  ]);
  expect((await state(admin)).map((row: any) => row.quyId)).toEqual([
    cashA,
    cashB,
  ]);

  await count(managerA.session, { quyId: cashA, soDem: 500_000 });
  const after = (await state(managerA.session))[0];
  expect(after.quaHan).toBe(false);
  expect(after.lanCuoi).toMatchObject({ ngay: '2027-02-03', lech: 0 });

  // Seven days on it is still fine; the eighth is not.
  const q = (connection as any).query;
  await q
    .updateTable('eduDemQuy')
    .set({ ngay: '2027-01-27' })
    .allowAllRows()
    .execute();
  expect((await state(managerA.session))[0].quaHan).toBe(false);
  await q
    .updateTable('eduDemQuy')
    .set({ ngay: '2027-01-26' })
    .allowAllRows()
    .execute();
  expect((await state(managerA.session))[0].quaHan).toBe(true);
});
