import { expect } from 'vitest';

import { loadAllocations } from '../../server/edu/phan-bo-doc.js';
import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const ADJUST = '/soDu/dieuChinh';
const REVERSE = '/soDu/daoNguoc';
const LOG = '/soDu/nhatKy';

const json = async (response: Response) => (await response.json()) as any;
const text = async (response: Response) =>
  JSON.stringify(await response.json());

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'dc-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'dc-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'dc-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'dc-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  return { admin, hlvA, managerA, keToan, ids, q: (connection as any).query };
}

const balanceOf = async (q: any, hocVienId: number): Promise<number> =>
  Number(
    (
      await q
        .selectFrom('eduHocVien')
        .select('soBuoiConLai')
        .where('id', '=', hocVienId)
        .executeTakeFirstOrThrow()
    ).soBuoiConLai,
  );

const adjust = (
  who: { fetch?: unknown } & Parameters<typeof post>[0],
  hocVienId: number,
  thayDoi: number,
  extra: Record<string, unknown> = {},
) =>
  post(who, ADJUST, {
    hocVienId,
    thayDoi,
    loai: 'tang_buoi',
    lyDo: 'Tặng buổi cho học viên',
    ...extra,
  });

test('only the administrator and the accountant adjust; a manager, a coach and the anonymous do not', async ({
  testApp,
  request,
  connection,
}) => {
  const { admin, hlvA, managerA, keToan, ids, q } = await setup(
    testApp,
    connection,
  );
  const anonymous = await request(ADJUST, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({}),
  });
  expect(anonymous.status).toBe(401);
  for (const person of [hlvA, managerA])
    expect((await adjust(person.session, ids.hocVienA, 1)).status).toBe(403);
  const before = await balanceOf(q, ids.hocVienA);
  expect((await adjust(keToan.session, ids.hocVienA, 2)).status).toBe(200);
  expect((await adjust(admin, ids.hocVienA, -1)).status).toBe(200);
  expect(await balanceOf(q, ids.hocVienA)).toBe(before + 1);
  // A student that does not exist.
  expect((await adjust(admin, 999_999, 1)).status).toBe(404);
});

test('an adjustment needs a reason, a kind, 1 to 100 sessions and an Idempotency-Key, and writes one ledger row with the balance', async ({
  testApp,
  connection,
}) => {
  const { admin, ids, q } = await setup(testApp, connection);
  const before = await balanceOf(q, ids.hocVienA);
  for (const bad of [
    { thayDoi: 0 },
    { thayDoi: 101 },
    { thayDoi: -101 },
    { thayDoi: 1.5 },
    { lyDo: 'ngắn' },
    { loai: 'khong_biet' },
  ])
    expect((await adjust(admin, ids.hocVienA, 1, bad)).status).toBe(400);
  const noKey = await admin.fetch(ADJUST, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost' },
    body: JSON.stringify({
      hocVienId: ids.hocVienA,
      thayDoi: 1,
      loai: 'tang_buoi',
      lyDo: 'Tặng buổi',
    }),
  });
  expect(noKey.status).toBe(400);
  expect(await balanceOf(q, ids.hocVienA)).toBe(before);

  // The same key replays the first answer and writes nothing more.
  const headers = {
    ...jsonHeaders(),
    'idempotency-key': `${Date.now()}.${crypto.randomUUID()}`,
  };
  const body = JSON.stringify({
    hocVienId: ids.hocVienA,
    thayDoi: 3,
    loai: 'khop_lark',
    lyDo: 'Khớp bảng lệch Lark',
  });
  const first = await admin.fetch(ADJUST, { method: 'POST', headers, body });
  const again = await admin.fetch(ADJUST, { method: 'POST', headers, body });
  expect(first.status).toBe(200);
  expect(await json(again)).toEqual(await json(first));
  expect(await balanceOf(q, ids.hocVienA)).toBe(before + 3);
  const rows = await q
    .selectFrom('eduSoDuNhatKy')
    .select(['thayDoi', 'soDuSau', 'lyDo', 'loaiDieuChinh', 'lyDoDieuChinh'])
    .where('lyDo', '=', 'dieu_chinh')
    .execute();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    thayDoi: 3,
    soDuSau: before + 3,
    loaiDieuChinh: 'khop_lark',
    lyDoDieuChinh: 'Khớp bảng lệch Lark',
  });

  // A debt is allowed and the answer says so.
  const debt = await json(await adjust(admin, ids.hocVienA, -100));
  expect(debt.data.soDuAm).toBe(true);
});

test('a reversal is a row of the opposite sign, once; attendance and package rows cannot be reversed', async ({
  testApp,
  connection,
}) => {
  const { admin, ids, q } = await setup(testApp, connection);
  const before = await balanceOf(q, ids.hocVienA);
  const made = await json(await adjust(admin, ids.hocVienA, 5));
  const id = made.data.id as number;
  const reversed = await post(admin, REVERSE, {
    id,
    lyDo: 'Tặng nhầm học viên',
  });
  expect(reversed.status).toBe(200);
  expect(await balanceOf(q, ids.hocVienA)).toBe(before);
  const row = await q
    .selectFrom('eduSoDuNhatKy')
    .select(['thayDoi', 'daoNguocId'])
    .where('daoNguocId', '=', id)
    .executeTakeFirstOrThrow();
  expect(row).toMatchObject({ thayDoi: -5, daoNguocId: id });

  // Twice: 400 and nothing moves.
  const twice = await post(admin, REVERSE, { id, lyDo: 'Đảo lần hai' });
  expect(twice.status).toBe(400);
  expect(await text(twice)).toContain('EDU_ALREADY_REVERSED');
  // The reversing row itself cannot be reversed.
  const reverseRow = await json(
    await post(admin, LOG, { hocVienId: ids.hocVienA }),
  );
  const reversing = reverseRow.data.find((r: any) => r.daoNguocId === id);
  const ofReversal = await post(admin, REVERSE, {
    id: reversing.id,
    lyDo: 'Đảo ngược đảo',
  });
  expect(await text(ofReversal)).toContain('EDU_NOT_AN_ADJUSTMENT');

  // A row of attendance or of a package is not an adjustment.
  await q
    .insertInto('eduSoDuNhatKy')
    .values({
      hocVienId: ids.hocVienA,
      thayDoi: 10,
      soDuSau: before + 10,
      lyDo: 'mua_goi',
      createdAt: new Date(),
    })
    .execute();
  const bought = await q
    .selectFrom('eduSoDuNhatKy')
    .select('id')
    .where('lyDo', '=', 'mua_goi')
    .executeTakeFirstOrThrow();
  const refused = await post(admin, REVERSE, {
    id: Number(bought.id),
    lyDo: 'Thử đảo gói',
  });
  expect(await text(refused)).toContain('EDU_NOT_AN_ADJUSTMENT');
  expect(
    (await post(admin, REVERSE, { id: 999_999, lyDo: 'Không có dòng' })).status,
  ).toBe(404);
});

test('the allocation after an adjustment and its reversal is what it was before', async ({
  testApp,
  connection,
  database,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const sold = await post(admin, '/goiHoc/taoMoi', {
    hocVienId: ids.hocVienA,
    soBuoi: 10,
  });
  expect(sold.status).toBe(201);
  const allocation = async () =>
    JSON.stringify(
      (
        await loadAllocations(database as any, [ids.hocVienA], {
          kind: 'checked',
        })
      ).get(ids.hocVienA)!.result,
    );
  const before = await allocation();

  const made = await json(await adjust(admin, ids.hocVienA, 5));
  // While the adjustment stands it counts as a package of its own.
  const during = await allocation();
  expect(during).not.toBe(before);
  expect(during).toContain('"loai":"dieu_chinh"');

  expect(
    (
      await post(admin, REVERSE, {
        id: made.data.id,
        lyDo: 'Tặng nhầm học viên',
      })
    ).status,
  ).toBe(200);
  expect(await allocation()).toBe(before);
});

test('the ledger shows the reason only to a person who may adjust, and a coach never reads it', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, keToan, ids } = await setup(testApp, connection);
  const made = await json(
    await adjust(admin, ids.hocVienA, 2, {
      lyDo: 'Lý do riêng tư của quản lý',
    }),
  );

  const asAdmin = await json(
    await post(admin, LOG, { hocVienId: ids.hocVienA }),
  );
  const mine = asAdmin.data.find((row: any) => row.id === made.data.id);
  expect(mine).toMatchObject({
    lyDoDieuChinh: 'Lý do riêng tư của quản lý',
    coTheDao: true,
    daDao: false,
  });
  const asAccountant = await json(
    await post(keToan.session, LOG, { hocVienId: ids.hocVienA }),
  );
  expect(JSON.stringify(asAccountant)).toContain('Lý do riêng tư của quản lý');

  // The coach of the class reads the ledger of the class, without the reason, without the kind of button.
  const asCoach = await post(hlvA.session, LOG, { hocVienId: ids.hocVienA });
  expect(asCoach.status).toBe(200);
  const coachBody = await text(asCoach);
  expect(coachBody).not.toContain('Lý do riêng tư');
  expect(coachBody).not.toContain('lyDoDieuChinh');
  expect(coachBody).not.toContain('"coTheDao":true');
  // Nor through the record API.
  const record = await text(
    await post(hlvA.session, '/soDuNhatKy/findMany', {}),
  );
  expect(record).not.toContain('Lý do riêng tư');
  expect(record).not.toContain('lyDoDieuChinh');
});

test('two adjustments at the same moment both land on the balance they read, or one stops with a conflict', async ({
  testApp,
  connection,
}) => {
  const { admin, ids, q } = await setup(testApp, connection);
  const before = await balanceOf(q, ids.hocVienA);
  const results = await Promise.all([
    adjust(admin, ids.hocVienA, 3),
    adjust(admin, ids.hocVienA, 4),
  ]);
  const ok = results.filter((r) => r.status === 200).length;
  const after = await balanceOf(q, ids.hocVienA);
  const rows = await q
    .selectFrom('eduSoDuNhatKy')
    .select('thayDoi')
    .where('lyDo', '=', 'dieu_chinh')
    .execute();
  // Whatever the order, the balance equals the sum of the rows that were written.
  expect(rows).toHaveLength(ok);
  expect(after).toBe(
    before + rows.reduce((s: number, r: any) => s + Number(r.thayDoi), 0),
  );
  for (const r of results) expect([200, 400, 409]).toContain(r.status);
});
