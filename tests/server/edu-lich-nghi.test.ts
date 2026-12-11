import { expect } from 'vitest';

import { todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const shift = (days: number) =>
  new Date(Date.parse(`${todayVn()}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'ln-hlv-a', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'ln-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  for (const lopId of [ids.lopA, ids.lopB]) {
    await q
      .insertInto('eduBuoiHoc')
      .values({
        lopId,
        ngay: todayVn(),
        gioBatDau: '00:00',
        gioKetThuc: '01:00',
      })
      .execute();
  }
  const [a, b] = (await q
    .selectFrom('eduBuoiHoc')
    .select('id')
    .orderBy('id')
    .execute()) as any[];
  const branchOf = async (lopId: number) =>
    Number(
      (
        await q
          .selectFrom('eduLop')
          .select('coSoId')
          .where('id', '=', lopId)
          .executeTakeFirstOrThrow()
      ).coSoId,
    );
  return {
    admin,
    hlvA,
    managerA,
    ids,
    q,
    sessionA: Number(a.id),
    sessionB: Number(b.id),
    branchA: await branchOf(ids.lopA),
    branchB: await branchOf(ids.lopB),
  };
}

const body = (extra: object = {}) => ({
  tuNgay: todayVn(),
  denNgay: shift(1),
  coSoId: null,
  lyDo: 'Nghỉ lễ',
  ...extra,
});

const data = async (response: Response) =>
  ((await response.json()) as { data: any }).data;

test('a center holiday blocks attendance until it is cancelled', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, ids, sessionA } = await setup(testApp, connection);
  const mark = () =>
    post(hlvA.session, '/diemDanh/luu', {
      buoiHocId: sessionA,
      danhSach: [{ hocVienId: ids.hocVienA, trangThai: 'co_mat' }],
    });

  const preview = await post(admin, '/lichNghi/tao', body({ xemTruoc: true }));
  expect(await data(preview)).toEqual({
    id: null,
    soBuoi: 2,
    soLop: 2,
    daDiemDanh: [],
  });
  expect((await mark()).status).toBe(200);
  // A marked session is in the way, and is named.
  const marked = await post(admin, '/lichNghi/tao', body());
  expect(marked.status).toBe(400);
  expect(await marked.text()).toContain('EDU_HOLIDAY_SESSIONS_MARKED');
  const blocked = await data(
    await post(admin, '/lichNghi/tao', body({ xemTruoc: true })),
  );
  expect(blocked.daDiemDanh).toEqual([
    { ngay: todayVn(), gioBatDau: '00:00', tenLop: expect.any(String) },
  ]);

  const created = await data(
    await post(admin, '/lichNghi/tao', body({ tuNgay: shift(1) })),
  );
  expect(created).toMatchObject({ soBuoi: 0, soLop: 0 });
  expect((await mark()).status).toBe(200);
});

test('attendance on a holiday is refused and comes back after cancelling', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, ids, sessionA } = await setup(testApp, connection);
  const mark = () =>
    post(hlvA.session, '/diemDanh/luu', {
      buoiHocId: sessionA,
      danhSach: [{ hocVienId: ids.hocVienA, trangThai: 'co_mat' }],
    });
  const { id } = await data(await post(admin, '/lichNghi/tao', body()));

  const refused = await mark();
  expect(refused.status).toBe(400);
  expect(await refused.text()).toContain('EDU_SESSION_ON_HOLIDAY');
  expect((await post(admin, '/lichNghi/huy', { id })).status).toBe(200);
  expect((await post(admin, '/lichNghi/huy', { id })).status).toBe(400);
  expect((await mark()).status).toBe(200);
});

test('a branch manager closes only their own branch; a coach only reads', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, managerA, branchA, branchB } = await setup(
    testApp,
    connection,
  );
  const create = (session: typeof admin, extra: object) =>
    post(session, '/lichNghi/tao', body(extra));

  expect((await create(hlvA.session, { coSoId: branchA })).status).toBe(403);
  expect((await create(managerA.session, {})).status).toBe(403);
  expect((await create(managerA.session, { coSoId: branchB })).status).toBe(
    404,
  );
  const own = await data(await create(managerA.session, { coSoId: branchA }));
  expect(own).toMatchObject({ soBuoi: 1, soLop: 1 });
  expect(
    (await create(admin, { coSoId: branchB, lyDo: 'Sơn sửa' })).status,
  ).toBe(200);
  expect(
    (await create(admin, { tuNgay: shift(-1), denNgay: shift(0) })).status,
  ).toBe(400);

  const seen = await data(await post(hlvA.session, '/lichNghi/danhSach', {}));
  expect(seen.map((row: any) => row.coSoId)).toEqual([branchA]);
  expect(await data(await post(admin, '/lichNghi/danhSach', {}))).toHaveLength(
    2,
  );
});

test('a holiday session is not listed as waiting to be marked', async ({
  testApp,
  connection,
}) => {
  const { admin } = await setup(testApp, connection);
  const q = (connection as any).query;
  // Moved to yesterday, so both have waited long enough; a holiday of a day gone by is written straight in.
  await q
    .updateTable('eduBuoiHoc')
    .set({ ngay: shift(-1) })
    .allowAllRows()
    .execute();
  const waiting = async () =>
    (await data(await post(admin, '/trangChu/tomTat', {}))).chuaDiemDanh.length;
  expect(await waiting()).toBe(2);
  await q
    .insertInto('eduNgayNghi')
    .values({
      coSoId: null,
      tuNgay: shift(-1),
      denNgay: shift(-1),
      lyDo: 'Nghỉ mẫu',
      trangThai: 'hieu_luc',
      nguoiTaoId: 'seed',
      taoLuc: new Date().toISOString().slice(0, 24),
    })
    .execute();
  expect(await waiting()).toBe(0);
});
