import { expect } from 'vitest';

import {
  adminSession,
  jsonHeaders,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const VOID = '/goiHoc/huy';

const json = async (response: Response) => (await response.json()) as any;

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'hg-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'hg-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'hg-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'hg-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;

  /** A package of `soBuoi` sessions, credited in the ledger and on the balance of the student. */
  const sell = async (hocVienId: number, soBuoi: number, ngayMua: string) => {
    await q
      .insertInto('eduGoiHoc')
      .values({
        hocVienId,
        soBuoi,
        donGia: 100000,
        thanhTien: soBuoi * 100000,
        ngayMua,
        nguoiTaoId: 'seed',
      })
      .execute();
    const goiHocId = Number(
      (
        await q
          .selectFrom('eduGoiHoc')
          .select('id')
          .where('hocVienId', '=', hocVienId)
          .where('ngayMua', '=', ngayMua)
          .executeTakeFirstOrThrow()
      ).id,
    );
    const hocVien = await q
      .selectFrom('eduHocVien')
      .select('soBuoiConLai')
      .where('id', '=', hocVienId)
      .executeTakeFirstOrThrow();
    const after = Number(hocVien.soBuoiConLai) + soBuoi;
    await q
      .updateTable('eduHocVien')
      .set({ soBuoiConLai: after })
      .where('id', '=', hocVienId)
      .execute();
    await q
      .insertInto('eduSoDuNhatKy')
      .values({
        hocVienId,
        thayDoi: soBuoi,
        soDuSau: after,
        lyDo: 'mua_goi',
        goiHocId,
        createdAt: new Date().toISOString(),
      })
      .execute();
    return goiHocId;
  };
  const balanceOf = async (hocVienId: number) =>
    Number(
      (
        await q
          .selectFrom('eduHocVien')
          .select('soBuoiConLai')
          .where('id', '=', hocVienId)
          .executeTakeFirstOrThrow()
      ).soBuoiConLai,
    );
  return { admin, hlvA, managerA, keToan, ids, q, sell, balanceOf };
}

const voidPackage = (
  who: Awaited<ReturnType<typeof adminSession>>,
  goiHocId: number,
  extra: Record<string, unknown> = {},
  key = `${Date.now()}.${crypto.randomUUID()}`,
) =>
  who.fetch(VOID, {
    method: 'POST',
    headers: { ...jsonHeaders(), 'idempotency-key': key },
    body: JSON.stringify({
      goiHocId,
      lyDo: 'Bán nhầm gói cho học viên',
      ...extra,
    }),
  });

test('only the administrator voids a package; the accountant, a manager, a coach and the anonymous do not', async ({
  testApp,
  request,
  connection,
}) => {
  const { admin, hlvA, managerA, keToan, ids, sell } = await setup(
    testApp,
    connection,
  );
  const goiHocId = await sell(ids.hocVienA, 5, '2026-11-01');
  const anonymous = await request(VOID, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({}),
  });
  expect(anonymous.status).toBe(401);
  for (const person of [hlvA, managerA, keToan])
    expect((await voidPackage(person.session, goiHocId)).status).toBe(403);
  expect((await voidPackage(admin, goiHocId)).status).toBe(200);
  expect((await voidPackage(admin, 999_999)).status).toBe(404);
});

test('voiding writes the state, the reason and one ledger row with the balance, and replays by its key', async ({
  testApp,
  connection,
}) => {
  const { admin, ids, q, sell, balanceOf } = await setup(testApp, connection);
  const before = await balanceOf(ids.hocVienA);
  const goiHocId = await sell(ids.hocVienA, 5, '2026-11-01');
  expect(await balanceOf(ids.hocVienA)).toBe(before + 5);

  // A reason, and a key, are required.
  expect((await voidPackage(admin, goiHocId, { lyDo: 'ngắn' })).status).toBe(
    400,
  );
  const noKey = await admin.fetch(VOID, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost' },
    body: JSON.stringify({ goiHocId, lyDo: 'Bán nhầm gói cho học viên' }),
  });
  expect(noKey.status).toBe(400);

  const key = `${Date.now()}.${crypto.randomUUID()}`;
  const first = await voidPackage(admin, goiHocId, {}, key);
  const again = await voidPackage(admin, goiHocId, {}, key);
  expect(first.status).toBe(200);
  const firstBody = await json(first);
  expect(await json(again)).toEqual(firstBody);
  expect(firstBody.data).toMatchObject({
    id: goiHocId,
    soBuoiTraLai: 5,
    soBuoiConLai: before,
    soDuAm: false,
  });
  expect(await balanceOf(ids.hocVienA)).toBe(before);

  const pack = await q
    .selectFrom('eduGoiHoc')
    .select(['trangThai', 'lyDoHuy', 'huyLuc'])
    .where('id', '=', goiHocId)
    .executeTakeFirstOrThrow();
  expect(pack.trangThai).toBe('da_huy');
  expect(pack.lyDoHuy).toBe('Bán nhầm gói cho học viên');
  expect(pack.huyLuc).not.toBeNull();
  const rows = await q
    .selectFrom('eduSoDuNhatKy')
    .select(['thayDoi', 'soDuSau'])
    .where('lyDo', '=', 'huy_goi')
    .where('goiHocId', '=', goiHocId)
    .execute();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ thayDoi: -5, soDuSau: before });

  // A new key on a voided package is refused, and nothing more is written.
  const second = await voidPackage(admin, goiHocId);
  expect(second.status).toBe(400);
  expect(JSON.stringify(await json(second))).toContain(
    'EDU_PACKAGE_ALREADY_VOIDED',
  );
  expect(await balanceOf(ids.hocVienA)).toBe(before);
});

test('a package with a session already used, or with a payment still in force, is not voided', async ({
  testApp,
  connection,
}) => {
  const { admin, ids, q, sell, balanceOf } = await setup(testApp, connection);

  // Used: one attendance deducted from the package.
  const used = await sell(ids.hocVienA, 3, '2026-11-01');
  await q
    .insertInto('eduBuoiHoc')
    .values({
      lopId: ids.lopA,
      ngay: '2026-11-02',
      gioBatDau: '18:00',
      gioKetThuc: '19:00',
      trangThai: 'da_diem_danh',
    })
    .execute();
  const buoi = await q
    .selectFrom('eduBuoiHoc')
    .select('id')
    .where('lopId', '=', ids.lopA)
    .where('ngay', '=', '2026-11-02')
    .executeTakeFirstOrThrow();
  await q
    .insertInto('eduDiemDanh')
    .values({
      buoiHocId: buoi.id,
      hocVienId: ids.hocVienA,
      trangThai: 'co_mat',
      soBuoiDaTru: 1,
    })
    .execute();
  const mark = await q
    .selectFrom('eduDiemDanh')
    .select('id')
    .where('buoiHocId', '=', buoi.id)
    .where('hocVienId', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  const afterUse = (await balanceOf(ids.hocVienA)) - 1;
  await q
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: afterUse })
    .where('id', '=', ids.hocVienA)
    .execute();
  await q
    .insertInto('eduSoDuNhatKy')
    .values({
      hocVienId: ids.hocVienA,
      thayDoi: -1,
      soDuSau: afterUse,
      lyDo: 'diem_danh',
      diemDanhId: mark.id,
      createdAt: new Date().toISOString(),
    })
    .execute();
  const usedAnswer = await voidPackage(admin, used);
  expect(usedAnswer.status).toBe(400);
  expect(JSON.stringify(await json(usedAnswer))).toContain('EDU_PACKAGE_USED');
  expect(await balanceOf(ids.hocVienA)).toBe(afterUse);

  // Paid: a payment in force blocks the void until the payment is voided.
  const paid = await sell(ids.hocVienB, 4, '2026-11-01');
  await q
    .insertInto('eduThanhToan')
    .values({
      goiHocId: paid,
      hocVienId: ids.hocVienB,
      coSoId: ids.coSoA,
      soTien: 100000,
      hinhThuc: 'tien_mat',
      ngay: '2026-11-01',
      thang: '2026-11',
      nguoiGhiNhanId: 'x',
    })
    .execute();
  const paidAnswer = await voidPackage(admin, paid);
  expect(paidAnswer.status).toBe(400);
  expect(JSON.stringify(await json(paidAnswer))).toContain(
    'EDU_PACKAGE_HAS_PAYMENTS',
  );
  const state = await q
    .selectFrom('eduGoiHoc')
    .select('trangThai')
    .where('id', '=', paid)
    .executeTakeFirstOrThrow();
  expect(state.trangThai).toBe('hieu_luc');
});

test('a voided package leaves the package list of the student and no longer takes sessions', async ({
  testApp,
  connection,
}) => {
  const { admin, ids, sell } = await setup(testApp, connection);
  const first = await sell(ids.hocVienA, 2, '2026-10-01');
  const second = await sell(ids.hocVienA, 6, '2026-11-01');
  expect((await voidPackage(admin, second)).status).toBe(200);
  const detail = await admin.fetch('/goiHoc/chiTiet', {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ goiHocId: first }),
  });
  expect(detail.status).toBe(200);
  const body = (await json(detail)).data;
  expect([body.daDung, body.vuotSoDu]).toEqual([0, 0]);
});

test('two voids of the same package at the same moment take the sessions back once', async ({
  testApp,
  connection,
}) => {
  const { admin, ids, q, sell, balanceOf } = await setup(testApp, connection);
  const before = await balanceOf(ids.hocVienA);
  const goiHocId = await sell(ids.hocVienA, 5, '2026-11-01');
  const results = await Promise.all([
    voidPackage(admin, goiHocId),
    voidPackage(admin, goiHocId),
  ]);
  const statuses = results.map((r) => r.status).sort();
  expect(statuses.filter((s) => s === 200)).toHaveLength(1);
  for (const s of statuses) expect([200, 400, 409]).toContain(s);
  expect(await balanceOf(ids.hocVienA)).toBe(before);
  const rows = await q
    .selectFrom('eduSoDuNhatKy')
    .select('thayDoi')
    .where('lyDo', '=', 'huy_goi')
    .where('goiHocId', '=', goiHocId)
    .execute();
  expect(rows).toHaveLength(1);
});
