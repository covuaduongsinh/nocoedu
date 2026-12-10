import { expect } from 'vitest';

import { addDays, todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const PREVIEW = '/nghiHan/xemTruoc';
const CONFIRM = '/nghiHan/xacNhan';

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
  balance = 10,
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'nh-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'nh-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'nh-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  await connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: balance, trangThai: 'dang_hoc' })
    .where('id', '=', ids.hocVienA)
    .execute();
  // A package paid in instalments with a debt left and one instalment still waiting.
  await connection.query
    .insertInto('eduGoiHoc')
    .values({
      hocVienId: ids.hocVienA,
      soBuoi: 20,
      donGia: 150_000,
      thanhTien: 3_000_000,
      tienSach: 0,
      chiaDot: true,
      ngayMua: addDays(todayVn(), -10),
      nguoiTaoId: 'u1',
    })
    .execute();
  const pack = await connection.query
    .selectFrom('eduGoiHoc')
    .select('id')
    .where('hocVienId', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  await connection.query
    .insertInto('eduDotThu')
    .values({
      goiHocId: Number(pack.id),
      thuTu: 1,
      soBuoi: 5,
      hocPhi: 750_000,
      tienSach: 0,
      trangThai: 'cho_cong',
      createdAt: new Date(),
    })
    .execute();
  return { admin, hlvA, managerA, ids, goiHocId: Number(pack.id) };
}

test('the preview shows what would be lost and the debt that stays, and writes nothing', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, hlvA, ids } = await setup(testApp, connection);
  const preview = await json(
    await post(admin, PREVIEW, { hocVienId: ids.hocVienA }),
  );
  expect(preview.data).toMatchObject({
    trangThai: 'dang_hoc',
    soBuoiConLai: 10,
    soBuoiCho: 5,
    soBuoiMat: 15,
    dangBaoLuu: false,
    coTheBaoLuu: true,
  });
  expect(preview.data.conNo).toBe(3_000_000);
  expect(
    (
      await json(
        await post(managerA.session, PREVIEW, { hocVienId: ids.hocVienA }),
      )
    ).data.soBuoiMat,
  ).toBe(15);
  expect(
    (await post(hlvA.session, PREVIEW, { hocVienId: ids.hocVienA })).status,
  ).toBe(403);
  expect(
    await connection.query.selectFrom('eduSoDuNhatKy').select('id').execute(),
  ).toHaveLength(0);
});

test('stopping with no refund takes the sessions once, writes no voucher, keeps the debt, and needs a reason', async ({
  testApp,
  connection,
}) => {
  const { admin, ids, goiHocId } = await setup(testApp, connection);
  // A reason is part of the request.
  expect(
    (
      await withKey(admin, CONFIRM, {
        hocVienId: ids.hocVienA,
        lua: 'khong_hoan',
      })
    ).status,
  ).toBe(400);
  const key = `${Date.now()}.${crypto.randomUUID()}`;
  const body = {
    hocVienId: ids.hocVienA,
    lua: 'khong_hoan',
    lyDo: 'chuyen_cho_o',
  };
  const done = await withKey(admin, CONFIRM, body, key);
  expect(done.status).toBe(201);
  expect((await json(done)).data).toMatchObject({
    soBuoiMat: 15,
    baoLuuId: null,
  });
  expect(
    (await json(await withKey(admin, CONFIRM, body, key))).data.soBuoiMat,
  ).toBe(15);

  const student = await connection.query
    .selectFrom('eduHocVien')
    .select(['trangThai', 'soBuoiConLai'])
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(student).toMatchObject({ trangThai: 'da_nghi', soBuoiConLai: 0 });
  expect(
    await connection.query
      .selectFrom('eduSoDuNhatKy')
      .select(['thayDoi', 'lyDo'])
      .execute(),
  ).toEqual([{ thayDoi: -10, lyDo: 'nghi_han' }]);
  expect(
    (
      await connection.query
        .selectFrom('eduDotThu')
        .select('trangThai')
        .where('goiHocId', '=', goiHocId)
        .executeTakeFirstOrThrow()
    ).trangThai,
  ).toBe('het_han');
  expect(
    await connection.query
      .selectFrom('eduHocVienTrangThai')
      .select(['denTrangThai', 'lyDo'])
      .where('hocVienId', '=', ids.hocVienA)
      .execute(),
  ).toEqual([{ denTrangThai: 'da_nghi', lyDo: 'chuyen_cho_o' }]);
  // No money: no voucher, no payment, no freeze; the debt is still there.
  for (const table of ['eduSoQuy', 'eduThanhToan', 'eduBaoLuu'] as const)
    expect(
      await connection.query.selectFrom(table).select('id').execute(),
    ).toHaveLength(0);
  const after = await json(
    await post(admin, PREVIEW, { hocVienId: ids.hocVienA }),
  );
  expect(after.data.conNo).toBe(3_000_000);
  // A student who already stopped is not stopped twice.
  const twice = await withKey(admin, CONFIRM, body);
  expect(twice.status).toBe(400);
  expect(await text(twice)).toContain('EDU_STUDENT_LEFT');
});

test('the choice "freeze" makes exactly one freeze, needs a deadline and sessions to freeze, and leaves the balance alone', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const noDeadline = await withKey(admin, CONFIRM, {
    hocVienId: ids.hocVienA,
    lua: 'bao_luu',
    lyDo: 'suc_khoe',
  });
  expect(noDeadline.status).toBe(400);
  const made = await withKey(admin, CONFIRM, {
    hocVienId: ids.hocVienA,
    lua: 'bao_luu',
    lyDo: 'suc_khoe',
    hanCuoi: addDays(todayVn(), 90),
  });
  expect(made.status).toBe(201);
  expect((await json(made)).data.baoLuuId).toBeGreaterThan(0);
  const rows = await connection.query
    .selectFrom('eduBaoLuu')
    .select(['soBuoiDongBang', 'trangThai'])
    .execute();
  expect(rows).toEqual([{ soBuoiDongBang: 15, trangThai: 'dang_bao_luu' }]);
  const student = await connection.query
    .selectFrom('eduHocVien')
    .select(['trangThai', 'soBuoiConLai'])
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(student).toMatchObject({ trangThai: 'tam_nghi', soBuoiConLai: 10 });
  expect(
    await connection.query.selectFrom('eduSoDuNhatKy').select('id').execute(),
  ).toHaveLength(0);

  // With a freeze running, stopping with no refund closes it and takes the sessions in the same step.
  const stopped = await withKey(admin, CONFIRM, {
    hocVienId: ids.hocVienA,
    lua: 'khong_hoan',
    lyDo: 'hoc_phi',
  });
  expect(stopped.status).toBe(201);
  expect(
    await connection.query
      .selectFrom('eduBaoLuu')
      .select(['trangThai', 'soBuoiMat'])
      .execute(),
  ).toEqual([{ trangThai: 'het_han', soBuoiMat: 15 }]);
});

test('the older status routes do not stop a student who still has sessions or a running freeze', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const id = ids.hocVienA;
  const stop = { id, trangThai: 'da_nghi', lyDo: 'hoc_phi' };
  const refused = async (path: string, body: Record<string, unknown>) => {
    const response = await post(admin, path, body);
    expect(response.status).toBe(400);
    expect(await text(response)).toContain('EDU_USE_STOP_FLOW');
  };
  // Sessions left: neither the status route nor the cell of the table.
  await refused('/hocVien/doiTrangThai', stop);
  await refused('/hocVien/suaO', {
    id,
    field: 'trangThai',
    value: 'da_nghi',
    expected: 'dang_hoc',
    lyDo: 'hoc_phi',
  });
  // Nothing left but an instalment waiting to be credited.
  await connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: 0 })
    .where('id', '=', id)
    .execute();
  await refused('/hocVien/doiTrangThai', stop);
  await connection.query
    .updateTable('eduDotThu')
    .set({ trangThai: 'da_cong' })
    .allowAllRows()
    .execute();
  // A running freeze, even with a balance of 0.
  await connection.query
    .insertInto('eduBaoLuu')
    .values({
      hocVienId: id,
      coSoId: ids.coSoA,
      ngayBatDau: todayVn(),
      hanCuoi: addDays(todayVn(), 30),
      soBuoiDongBang: 0,
      soBuoiCho: 0,
      trangThai: 'dang_bao_luu',
      lyDo: 'suc_khoe',
      nguoiTaoId: 'u1',
      createdAt: new Date(),
    })
    .execute();
  await refused('/hocVien/doiTrangThai', stop);
  expect(
    (
      await connection.query
        .selectFrom('eduHocVien')
        .select('trangThai')
        .where('id', '=', id)
        .executeTakeFirstOrThrow()
    ).trangThai,
  ).toBe('dang_hoc');
  expect(
    await connection.query
      .selectFrom('eduHocVienTrangThai')
      .select('id')
      .execute(),
  ).toHaveLength(0);
  // A pause is refused too while the freeze is open. Once it is closed, a pause goes through; with nothing left to
  // decide, so does a stop.
  const pause = { id, trangThai: 'tam_nghi', lyDo: 'khac' };
  const blocked = await post(admin, '/hocVien/doiTrangThai', pause);
  expect(blocked.status).toBe(400);
  expect(await text(blocked)).toContain('EDU_USE_RESUME_FLOW');
  await connection.query
    .updateTable('eduBaoLuu')
    .set({ trangThai: 'da_hoc_lai' })
    .allowAllRows()
    .execute();
  expect((await post(admin, '/hocVien/doiTrangThai', pause)).status).toBe(200);
  expect((await post(admin, '/hocVien/doiTrangThai', stop)).status).toBe(200);
});

test('with no sessions left there is nothing to freeze: the only way out is to stop', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection, 0);
  await connection.query
    .updateTable('eduDotThu')
    .set({ trangThai: 'da_cong' })
    .allowAllRows()
    .execute();
  const preview = await json(
    await post(admin, PREVIEW, { hocVienId: ids.hocVienA }),
  );
  expect(preview.data).toMatchObject({ soBuoiMat: 0, coTheBaoLuu: false });
  const freeze = await withKey(admin, CONFIRM, {
    hocVienId: ids.hocVienA,
    lua: 'bao_luu',
    lyDo: 'suc_khoe',
    hanCuoi: addDays(todayVn(), 30),
  });
  expect(freeze.status).toBe(400);
  expect(await text(freeze)).toContain('EDU_NOTHING_TO_FREEZE');
  expect(
    (
      await withKey(admin, CONFIRM, {
        hocVienId: ids.hocVienA,
        lua: 'khong_hoan',
        lyDo: 'khac',
      })
    ).status,
  ).toBe(201);
});
