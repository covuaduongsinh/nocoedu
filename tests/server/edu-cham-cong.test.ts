import { expect } from 'vitest';

import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const MONTH = '/chamCong/thang';
const MINE = '/chamCong/cuaToi';
const MANUAL = '/chamCong/chinhTay';

const json = async (response: Response) => (await response.json()) as any;

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'cc-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'cc-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'cc-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'cc-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  // Two profiles: A with a rate for an assistant, B without one.
  await q
    .insertInto('eduHoSoGv')
    .values([
      {
        userId: hlvA.id,
        tenVietTat: 'HLV A',
        viTri: 'HLV',
        tinhTrang: 'dang_lam',
        thuLaoMotBuoi: 150_000,
        thuLaoTroGiang: 60_000,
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
  const session = async (
    lopId: number,
    ngay: string,
    hlvId: string,
    trangThai: string,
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
    return Number(row.id);
  };
  return { admin, hlvA, hlvB, managerA, keToan, ids, q, session };
}

const manual = (
  who: Awaited<ReturnType<typeof adminSession>>,
  body: Record<string, unknown>,
  key = `${Date.now()}.${crypto.randomUUID()}`,
) =>
  who.fetch(MANUAL, {
    method: 'POST',
    headers: { ...jsonHeaders(), 'idempotency-key': key },
    body: JSON.stringify(body),
  });

test('the work of a month counts the sessions taken, not those called off, and prices the assistant apart', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, ids, q, session } = await setup(
    testApp,
    connection,
  );
  // Two taken sessions of A, one postponed, one cancelled; one taken session of B.
  const a1 = await session(ids.lopA, '2027-01-05', hlvA.id, 'da_diem_danh');
  await session(ids.lopA, '2027-01-12', hlvA.id, 'da_diem_danh');
  await session(ids.lopA, '2027-01-19', hlvA.id, 'hoan');
  await session(ids.lopA, '2027-01-26', hlvA.id, 'huy');
  const b1 = await session(ids.lopB, '2027-01-06', hlvB.id, 'da_diem_danh');
  // B assists in the first session of A (taken): paid at B's assistant rate, which is not set; A assists nowhere.
  await q
    .insertInto('eduBuoiHocGiaoVien')
    .values({
      buoiHocId: a1,
      lopId: ids.lopA,
      ngay: '2027-01-05',
      userId: hlvB.id,
      vaiTro: 'tro_giang',
      nguon: 'lich',
      createdAt: new Date(),
    })
    .execute();
  // A is a second main teacher of the session of B (co-teaching): paid as a main teacher.
  await q
    .insertInto('eduBuoiHocGiaoVien')
    .values({
      buoiHocId: b1,
      lopId: ids.lopB,
      ngay: '2027-01-06',
      userId: hlvA.id,
      vaiTro: 'chinh',
      nguon: 'lich',
      createdAt: new Date(),
    })
    .execute();
  // A session of another month is not in January.
  await session(ids.lopA, '2027-02-02', hlvA.id, 'da_diem_danh');

  const response = await post(admin, MONTH, { thang: '2027-01' });
  expect(response.status).toBe(200);
  const data = (await json(response)).data;
  expect(data.truocKyLuong).toBe(false);
  const rowA = data.rows.find((row: any) => row.userId === hlvA.id);
  const rowB = data.rows.find((row: any) => row.userId === hlvB.id);
  // A: 2 own taken sessions + 1 as second main teacher = 3 at 150.000.
  expect(rowA).toMatchObject({
    soBuoiChinh: 3,
    soBuoiTroGiang: 0,
    tienChinh: 450_000,
    tong: 450_000,
  });
  // B: 1 taken session of their own + 1 as assistant, whose rate is not set (counted, not priced).
  expect(rowB).toMatchObject({
    soBuoiChinh: 1,
    soBuoiTroGiang: 1,
    donGiaTroGiang: null,
    tienChinh: 200_000,
    tienTroGiang: 0,
    tong: 200_000,
  });
  expect(data.tong).toBe(650_000);

  // The coach reads the same sessions one by one, with no money in them (V-08).
  const mine = (
    await json(await post(hlvB.session, MINE, { thang: '2027-01' }))
  ).data;
  expect(mine.buoi.map((line: any) => [line.ngay, line.vaiTro])).toEqual([
    ['2027-01-05', 'tro_giang'],
    ['2027-01-06', 'chinh'],
  ]);
  expect(Object.keys(mine.buoi[0]).sort()).toEqual([
    'buoiHocId',
    'gioBatDau',
    'lop',
    'ngay',
    'vaiTro',
  ]);

  // A month before the pay periods start is marked, and still worked out for reference.
  const december = await json(await post(admin, MONTH, { thang: '2026-12' }));
  expect(december.data.truocKyLuong).toBe(true);
});

test('only the administrator and the accountant read the work of everyone; a coach and a manager do not', async ({
  testApp,
  request,
  connection,
}) => {
  const { admin, hlvA, managerA, keToan } = await setup(testApp, connection);
  const anonymous = await request(MONTH, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ thang: '2027-01' }),
  });
  expect(anonymous.status).toBe(401);
  for (const person of [hlvA, managerA])
    expect(
      (await post(person.session, MONTH, { thang: '2027-01' })).status,
    ).toBe(403);
  for (const person of [admin, keToan.session])
    expect((await post(person, MONTH, { thang: '2027-01' })).status).toBe(200);
  expect((await post(admin, MONTH, { thang: 'tháng 1' })).status).toBe(400);
});

test('a manual row needs the administrator, a listed reason and an Idempotency-Key, keeps the rate of its moment and is undone by an opposite row', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, keToan, q } = await setup(testApp, connection);
  const row = {
    userId: hlvA.id,
    thang: '2027-01',
    soBuoi: 2,
    vaiTro: 'chinh',
    lyDo: 'quen_cham',
  };
  // The accountant reads, the administrator alone adjusts.
  expect((await manual(keToan.session, row)).status).toBe(403);
  // A reason outside the list, a zero change, a month before the start, a coach without a profile, a missing key.
  expect((await manual(admin, { ...row, lyDo: 'tuy_y' })).status).toBe(400);
  expect((await manual(admin, { ...row, soBuoi: 0 })).status).toBe(400);
  expect((await manual(admin, { ...row, thang: '2026-12' })).status).toBe(400);
  expect((await manual(admin, { ...row, userId: 'nobody' })).status).toBe(404);
  const noKey = await admin.fetch(MANUAL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
    },
    body: JSON.stringify(row),
  });
  expect(noKey.status).toBe(400);
  // "Other" needs a note; an assistant row needs the assistant rate (B has none).
  expect((await manual(admin, { ...row, lyDo: 'khac' })).status).toBe(400);
  expect(
    (await manual(admin, { ...row, userId: hlvB.id, vaiTro: 'tro_giang' }))
      .status,
  ).toBe(400);

  const key = `${Date.now()}.${crypto.randomUUID()}`;
  const first = await manual(admin, row, key);
  const again = await manual(admin, row, key);
  expect(first.status).toBe(200);
  const body = await json(first);
  expect(await json(again)).toEqual(body);
  expect(body.data).toMatchObject({ soBuoi: 2, donGia: 150_000 });
  expect(await q.selectFrom('eduChamCong').select('id').execute()).toHaveLength(
    1,
  );

  // The rate changes later; the row keeps the rate it was written with.
  await q
    .updateTable('eduHoSoGv')
    .set({ thuLaoMotBuoi: 999_000 })
    .where('userId', '=', hlvA.id)
    .execute();
  let month = (await json(await post(admin, MONTH, { thang: '2027-01' }))).data;
  let mine = month.rows.find((r: any) => r.userId === hlvA.id);
  expect(mine).toMatchObject({ chinhTayChinh: 2, tienChinhTay: 300_000 });
  expect(month.chinhTay).toHaveLength(1);

  // A mistake is undone by a row of the opposite sign at the rate of the first row, not by editing it.
  const reverse = (id: number) =>
    admin.fetch('/chamCong/daoNguoc', {
      method: 'POST',
      headers: {
        ...jsonHeaders(),
        'idempotency-key': `${Date.now()}.${crypto.randomUUID()}`,
      },
      body: JSON.stringify({ id }),
    });
  const undone = await reverse(body.data.id);
  expect(undone.status).toBe(200);
  month = (await json(await post(admin, MONTH, { thang: '2027-01' }))).data;
  mine = month.rows.find((r: any) => r.userId === hlvA.id);
  expect(mine).toMatchObject({ chinhTayChinh: 0, tienChinhTay: 0 });
  expect(month.chinhTay).toHaveLength(2);
  // A row is reversed once, and a reversal is not reversed.
  expect((await reverse(body.data.id)).status).toBe(400);
  expect((await reverse((await json(undone)).data.id)).status).toBe(400);
  expect((await reverse(999_999)).status).toBe(404);
  expect(await q.selectFrom('eduChamCong').select('id').execute()).toHaveLength(
    2,
  );
});

test('a coach reads their own work and nobody else', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, ids, session } = await setup(testApp, connection);
  await session(ids.lopA, '2027-01-05', hlvA.id, 'da_diem_danh');
  await session(ids.lopB, '2027-01-06', hlvB.id, 'da_diem_danh');
  expect(
    (
      await manual(admin, {
        userId: hlvB.id,
        thang: '2027-01',
        soBuoi: 1,
        vaiTro: 'chinh',
        lyDo: 'doi_soat',
      })
    ).status,
  ).toBe(200);
  const mine = await json(await post(hlvA.session, MINE, { thang: '2027-01' }));
  expect(mine.data.rows).toHaveLength(1);
  expect(mine.data.rows[0]).toMatchObject({
    userId: hlvA.id,
    soBuoiChinh: 1,
    tong: 150_000,
  });
  // The manual row of B, and what B earns, never reach A.
  expect(mine.data.chinhTay).toHaveLength(0);
  expect(JSON.stringify(mine)).not.toContain(hlvB.id);
  const theirs = await json(
    await post(hlvB.session, MINE, { thang: '2027-01' }),
  );
  expect(theirs.data.rows[0]).toMatchObject({ userId: hlvB.id, tong: 400_000 });
  expect(theirs.data.chinhTay).toHaveLength(1);
  expect(theirs.data.chinhTay[0]).not.toHaveProperty('nguoiGhiId');
});
