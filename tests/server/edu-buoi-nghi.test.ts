import { expect } from 'vitest';

import { todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const PATH = '/buoiHoc/hoanHuy';
const later = (days: number) =>
  new Date(Date.parse(`${todayVn()}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
const MAKEUP = { ngay: later(7), gioBatDau: '17:30', gioKetThuc: '19:00' };

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'bn-hlv-a', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'bn-ql-a',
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
        ngay: '2026-11-02',
        gioBatDau: '17:30',
        gioKetThuc: '19:00',
      })
      .execute();
  }
  await q
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: 10 })
    .where('id', '=', ids.hocVienA)
    .execute();
  const sessions = async () =>
    (await q
      .selectFrom('eduBuoiHoc')
      .selectAll()
      .orderBy('id')
      .execute()) as any[];
  const [a, b] = await sessions();
  return {
    hlvA,
    managerA,
    ids,
    sessions,
    q,
    sessionA: Number(a.id),
    sessionB: Number(b.id),
  };
}

const text = async (response: Response) =>
  JSON.stringify(await response.json());

test('a postponed session keeps its reason, takes no attendance and deducts nothing', async ({
  testApp,
  connection,
}) => {
  const { managerA, hlvA, ids, sessionA, sessions, q } = await setup(
    testApp,
    connection,
  );
  const call = (body: object) =>
    post(managerA.session, PATH, {
      buoiHocId: sessionA,
      loai: 'hoan',
      ...body,
    });

  expect((await call({})).status).toBe(400);
  expect((await call({ lyDo: '   ' })).status).toBe(400);
  // E-03: a postponement says how it is made up.
  const bare = await call({ lyDo: 'HLV ốm' });
  expect(bare.status).toBe(400);
  expect(await text(bare)).toContain('EDU_MAKEUP_REQUIRED');
  expect((await call({ lyDo: 'HLV ốm', buSauHan: later(14) })).status).toBe(
    200,
  );
  const [row] = await sessions();
  expect(row).toMatchObject({
    trangThai: 'hoan',
    lyDoNghi: 'HLV ốm',
    nguoiNghiId: managerA.id,
    buSauHan: later(14),
  });
  expect(row.nghiLuc).toBeTruthy();

  const save = await post(hlvA.session, '/diemDanh/luu', {
    buoiHocId: sessionA,
    danhSach: [{ hocVienId: ids.hocVienA, trangThai: 'co_mat' }],
  });
  expect(save.status).toBe(400);
  expect(await text(save)).toContain('EDU_SESSION_CALLED_OFF');
  const student = await q
    .selectFrom('eduHocVien')
    .select('soBuoiConLai')
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(Number(student.soBuoiConLai)).toBe(10);
});

test('a make-up session can be created with the postponement or later, only once', async ({
  testApp,
  connection,
}) => {
  const { managerA, ids, sessionA, sessions, q } = await setup(
    testApp,
    connection,
  );
  await q
    .insertInto('eduBuoiHoc')
    .values({
      lopId: ids.lopA,
      ngay: later(3),
      gioBatDau: '17:30',
      gioKetThuc: '19:00',
    })
    .execute();
  const call = (body: object) =>
    post(managerA.session, PATH, {
      buoiHocId: sessionA,
      loai: 'hoan',
      lyDo: 'Sửa chữa trung tâm',
      ...body,
    });

  expect((await call({ buSauHan: later(10) })).status).toBe(200);
  // The time of a session that exists is refused.
  const taken = await call({ buoiBu: { ...MAKEUP, ngay: later(3) } });
  expect(taken.status).toBe(409);
  expect((await call({ buoiBu: MAKEUP })).status).toBe(200);
  expect((await sessions()).at(-1)).toMatchObject({
    ...MAKEUP,
    loai: 'bu',
    trangThai: 'du_kien',
    buoiBuChoId: sessionA,
  });
  expect((await call({ buoiBu: { ...MAKEUP, ngay: later(8) } })).status).toBe(
    400,
  );
  expect(await sessions()).toHaveLength(4);
});

test('a make-up day in the past is refused and the session stays planned', async ({
  testApp,
  connection,
}) => {
  const { managerA, sessionA, q } = await setup(testApp, connection);
  const refused = await post(managerA.session, PATH, {
    buoiHocId: sessionA,
    loai: 'hoan',
    lyDo: 'HLV ốm',
    buoiBu: { ...MAKEUP, ngay: later(-1) },
  });
  expect(refused.status).toBe(400);
  expect(await refused.text()).toContain('EDU_MAKEUP_IN_PAST');
  const row = await q
    .selectFrom('eduBuoiHoc')
    .select('trangThai')
    .where('id', '=', sessionA)
    .executeTakeFirstOrThrow();
  expect(row.trangThai).toBe('du_kien');
});

test('a cancelled session has no make-up and a marked session cannot be called off', async ({
  testApp,
  connection,
}) => {
  const { managerA, hlvA, ids, sessionA, sessions } = await setup(
    testApp,
    connection,
  );
  const cancel = (body: object = {}) =>
    post(managerA.session, PATH, {
      buoiHocId: sessionA,
      loai: 'huy',
      lyDo: 'HLV đi công tác',
      ...body,
    });

  expect((await cancel({ buoiBu: MAKEUP })).status).toBe(400);
  const saved = await post(hlvA.session, '/diemDanh/luu', {
    buoiHocId: sessionA,
    danhSach: [{ hocVienId: ids.hocVienA, trangThai: 'co_mat' }],
  });
  expect(saved.status).toBe(200);
  const refused = await cancel();
  expect(refused.status).toBe(400);
  expect(await text(refused)).toContain('EDU_SESSION_ALREADY_MARKED');
  expect((await sessions())[0].trangThai).toBe('da_diem_danh');
});

test('a coach may not call a session off, and a manager only in their branch', async ({
  testApp,
  connection,
}) => {
  const { managerA, hlvA, sessionA, sessionB, sessions } = await setup(
    testApp,
    connection,
  );
  const body = { loai: 'huy', lyDo: 'Thử' };
  expect(
    (await post(hlvA.session, PATH, { buoiHocId: sessionA, ...body })).status,
  ).toBe(403);
  expect(
    (await post(managerA.session, PATH, { buoiHocId: sessionB, ...body }))
      .status,
  ).toBe(404);
  expect((await sessions()).map((s) => s.trangThai)).toEqual([
    'du_kien',
    'du_kien',
  ]);
});
