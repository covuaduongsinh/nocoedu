import { databaseManagerToken } from '@nocobase/db';
import { expect } from 'vitest';

import { applyDeductionDifference } from '../../server/edu/balance.js';
import {
  FREEZE_JOB_USER,
  addMonths,
  expireOverdueFreezes,
  settleFrozenSessions,
} from '../../server/edu/bao-luu.js';
import { addDays, todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const PREVIEW = '/baoLuu/xemTruoc';
const MAKE = '/baoLuu/tao';
const LIST = '/baoLuu/danhSach';
const RESUME = '/baoLuu/hocLai';
const EXPIRE = '/baoLuu/xuLyHetHan';
const TODAY = '/trangChu/homNay';
const CLOSING = '/baoLuu/xemTruocDong';
const REGISTER = '/diemDanh/luu';
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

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
  const hlvA = await userWithRole(testApp, admin, 'bl-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'bl-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'bl-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  await connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: 10, trangThai: 'dang_hoc' })
    .where('id', '=', ids.hocVienA)
    .execute();
  return { admin, hlvA, managerA, ids };
}

/** A package paid in instalments with a payment `daysAgo` days ago; returns the package id. */
async function payment(
  connection: Q,
  ids: { hocVienA: number; coSoA: number },
  daysAgo: number,
  packageId?: number,
): Promise<number> {
  const q = connection.query;
  let goiHocId = packageId;
  if (goiHocId === undefined) {
    await q
      .insertInto('eduGoiHoc')
      .values({
        hocVienId: ids.hocVienA,
        soBuoi: 20,
        donGia: 150_000,
        thanhTien: 3_000_000,
        tienSach: 0,
        chiaDot: true,
        ngayMua: addDays(todayVn(), -daysAgo),
        nguoiTaoId: 'u1',
      })
      .execute();
    const row = await q
      .selectFrom('eduGoiHoc')
      .select('id')
      .where('hocVienId', '=', ids.hocVienA)
      .orderBy('id', 'desc')
      .executeTakeFirstOrThrow();
    goiHocId = Number(row.id);
  }
  const day = addDays(todayVn(), -daysAgo);
  await q
    .insertInto('eduThanhToan')
    .values({
      goiHocId,
      hocVienId: ids.hocVienA,
      coSoId: ids.coSoA,
      soTien: 1_500_000,
      hinhThuc: 'tien_mat',
      ngay: day,
      thang: day.slice(0, 7),
      nguoiGhiNhanId: 'u1',
    })
    .execute();
  return goiHocId;
}

test('adding months keeps the day, or the last day of a shorter month', () => {
  expect(addMonths('2027-01-15', 6)).toBe('2027-07-15');
  expect(addMonths('2027-08-31', 6)).toBe('2028-02-29');
  expect(addMonths('2026-12-10', 1)).toBe('2027-01-10');
});

test('a freeze keeps the debt, counts the sessions that wait, sets the student to paused and refuses a second one', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, managerA, ids } = await setup(testApp, connection);
  const goiHocId = await payment(connection, ids, 30);
  // An instalment still waiting: its sessions are part of what is frozen.
  await connection.query
    .insertInto('eduDotThu')
    .values({
      goiHocId,
      thuTu: 1,
      soBuoi: 5,
      hocPhi: 750_000,
      tienSach: 0,
      trangThai: 'cho_cong',
      createdAt: new Date(),
    })
    .execute();
  const deadline = addDays(todayVn(), 60);
  const preview = await json(
    await post(admin, PREVIEW, { hocVienId: ids.hocVienA, hanCuoi: deadline }),
  );
  expect(preview.data).toMatchObject({
    soBuoiConLai: 10,
    soBuoiCho: 5,
    soBuoiDongBang: 15,
    soNgay: 60,
    vanDe: null,
  });
  // The package is not paid up: the debt is shown and does not stop the freeze.
  expect(preview.data.conNo).toBeGreaterThan(0);

  const body = { hocVienId: ids.hocVienA, hanCuoi: deadline, lyDo: 'suc_khoe' };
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
    'a write needs an Idempotency-Key',
  ).toBe(400);
  const key = `${Date.now()}.${crypto.randomUUID()}`;
  const made = await withKey(admin, MAKE, body, key);
  expect(made.status).toBe(201);
  const freeze = (await json(made)).data;
  expect(freeze.soBuoiDongBang).toBe(15);
  expect(await json(await withKey(admin, MAKE, body, key))).toEqual({
    data: freeze,
  });
  const student = await connection.query
    .selectFrom('eduHocVien')
    .select(['trangThai', 'soBuoiConLai'])
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  // Nothing was deducted or refunded; the status moved through the history.
  expect(student).toMatchObject({ trangThai: 'tam_nghi', soBuoiConLai: 10 });
  const history = await connection.query
    .selectFrom('eduHocVienTrangThai')
    .select(['denTrangThai', 'lyDo'])
    .where('hocVienId', '=', ids.hocVienA)
    .execute();
  expect(history).toEqual([{ denTrangThai: 'tam_nghi', lyDo: 'suc_khoe' }]);

  const again = await withKey(admin, MAKE, body);
  expect(again.status).toBe(400);
  expect(await text(again)).toContain('EDU_FREEZE_ALREADY_ACTIVE');

  // The branch manager of the branch works with it; a coach and the other branch's data are out of reach.
  expect((await json(await post(managerA.session, LIST, {}))).data.tong).toBe(
    1,
  );
  expect((await post(hlvA.session, LIST, {})).status).toBe(403);
  expect(
    (await withKey(hlvA.session, MAKE, { ...body, hocVienId: ids.hocVienB }))
      .status,
  ).toBe(403);
  // The manager cannot freeze a student of another branch (the student is not in their scope).
  expect(
    (
      await withKey(managerA.session, MAKE, {
        ...body,
        hocVienId: ids.hocVienB,
      })
    ).status,
  ).toBe(404);
});

test('six months are counted from the latest payment, add up over several freezes, and a new payment starts them again', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const goiHocId = await payment(connection, ids, 100);
  const first = await json(
    await post(admin, PREVIEW, {
      hocVienId: ids.hocVienA,
      hanCuoi: addDays(todayVn(), 10),
    }),
  );
  const allowed: number = first.data.toiDaNgay;
  expect(first.data.ngayThuGanNhat).toBe(addDays(todayVn(), -100));
  expect(allowed).toBe(
    Math.round(
      (Date.parse(addMonths(addDays(todayVn(), -100), 6)) -
        Date.parse(addDays(todayVn(), -100))) /
        86_400_000,
    ),
  );
  // One day more than what is left is refused; the whole of it is allowed.
  const tooLong = await withKey(admin, MAKE, {
    hocVienId: ids.hocVienA,
    hanCuoi: addDays(todayVn(), allowed + 1),
    lyDo: 'suc_khoe',
  });
  expect(tooLong.status).toBe(400);
  expect(await text(tooLong)).toContain('EDU_FREEZE_TOO_LONG');

  // An earlier freeze of 40 days (after the payment) takes 40 days of the 6 months.
  await connection.query
    .insertInto('eduBaoLuu')
    .values({
      hocVienId: ids.hocVienA,
      coSoId: ids.coSoA,
      ngayBatDau: addDays(todayVn(), -60),
      hanCuoi: addDays(todayVn(), -20),
      soBuoiDongBang: 10,
      soBuoiCho: 0,
      trangThai: 'da_hoc_lai',
      ngayHocLai: addDays(todayVn(), -20),
      lyDo: 'suc_khoe',
      nguoiTaoId: 'u1',
      createdAt: new Date(),
    })
    .execute();
  const left = await json(
    await post(admin, PREVIEW, {
      hocVienId: ids.hocVienA,
      hanCuoi: addDays(todayVn(), 10),
    }),
  );
  expect(left.data.daDungNgay).toBe(40);
  expect(left.data.conLaiNgay).toBe(allowed - 40);
  expect(
    (
      await withKey(admin, MAKE, {
        hocVienId: ids.hocVienA,
        hanCuoi: addDays(todayVn(), allowed - 40 + 1),
        lyDo: 'suc_khoe',
      })
    ).status,
  ).toBe(400);
  const ok = await withKey(admin, MAKE, {
    hocVienId: ids.hocVienA,
    hanCuoi: addDays(todayVn(), allowed - 40),
    lyDo: 'suc_khoe',
  });
  expect(ok.status).toBe(201);

  // Bring the student back, pay a new instalment: the count starts again from that payment.
  const freeze = (await json(ok)).data;
  expect((await withKey(admin, RESUME, { id: freeze.id })).status).toBe(200);
  await payment(connection, ids, 0, goiHocId);
  const fresh = await json(
    await post(admin, PREVIEW, {
      hocVienId: ids.hocVienA,
      hanCuoi: addDays(todayVn(), 120),
    }),
  );
  expect(fresh.data).toMatchObject({
    ngayThuGanNhat: todayVn(),
    daDungNgay: 0,
    vanDe: null,
  });
  expect(
    (
      await withKey(admin, MAKE, {
        hocVienId: ids.hocVienA,
        hanCuoi: addDays(todayVn(), 120),
        lyDo: 'suc_khoe',
      })
    ).status,
  ).toBe(201);
});

test('the status paused alone makes no freeze, and nothing is deducted while one runs', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  await connection.query
    .updateTable('eduHocVien')
    .set({ trangThai: 'tam_nghi' })
    .where('id', '=', ids.hocVienA)
    .execute();
  expect((await json(await post(admin, LIST, {}))).data.tong).toBe(0);
  expect((await json(await post(admin, TODAY, {}))).data.baoLuu).toMatchObject({
    dangBaoLuu: 0,
  });
  expect(
    await connection.query.selectFrom('eduBaoLuu').select('id').execute(),
  ).toHaveLength(0);

  // Running freeze: an absence that would deduct leaves the balance as it is.
  expect(
    (
      await withKey(admin, MAKE, {
        hocVienId: ids.hocVienA,
        hanCuoi: addDays(todayVn(), 30),
        lyDo: 'khac',
      })
    ).status,
  ).toBe(201);
  const after = await applyDeductionDifference(connection as never, {
    hocVienId: ids.hocVienA,
    diemDanhId: 1,
    difference: 1,
    userId: 'u1',
  });
  expect(after).toBe(10);
  expect(
    await connection.query.selectFrom('eduSoDuNhatKy').select('id').execute(),
  ).toHaveLength(0);
});

test('resuming goes back to the old class or to one of the same branch, once, and only before the deadline', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, ids } = await setup(testApp, connection);
  const made = (
    await json(
      await withKey(managerA.session, MAKE, {
        hocVienId: ids.hocVienA,
        hanCuoi: addDays(todayVn(), 30),
        lyDo: 'lich_hoc',
      }),
    )
  ).data;
  // A class of another branch is refused.
  const other = await withKey(admin, RESUME, {
    id: made.id,
    lopMoiId: ids.lopB,
  });
  expect(other.status).toBe(400);
  expect(await text(other)).toContain('EDU_CLASS_OTHER_BRANCH');
  expect((await withKey(admin, RESUME, { id: made.id })).status).toBe(200);
  const student = await connection.query
    .selectFrom('eduHocVien')
    .select(['trangThai', 'lopId', 'soBuoiConLai'])
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(student).toMatchObject({
    trangThai: 'dang_hoc',
    lopId: ids.lopA,
    soBuoiConLai: 10,
  });
  const second = await withKey(admin, RESUME, { id: made.id });
  expect(second.status).toBe(400);
  expect(await text(second)).toContain('EDU_FREEZE_NOT_ACTIVE');
  const row = await connection.query
    .selectFrom('eduBaoLuu')
    .select(['trangThai', 'ngayHocLai'])
    .where('id', '=', made.id)
    .executeTakeFirstOrThrow();
  expect(row).toEqual({ trangThai: 'da_hoc_lai', ngayHocLai: todayVn() });
});

test('past the deadline the sessions are lost once, with no refund and no way back; the page of today warns 14 days ahead', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, ids } = await setup(testApp, connection);
  const goiHocId = await payment(connection, ids, 200);
  await connection.query
    .insertInto('eduDotThu')
    .values({
      goiHocId,
      thuTu: 1,
      soBuoi: 5,
      hocPhi: 750_000,
      tienSach: 0,
      trangThai: 'cho_cong',
      createdAt: new Date(),
    })
    .execute();
  const insert = (hanCuoi: string) =>
    connection.query
      .insertInto('eduBaoLuu')
      .values({
        hocVienId: ids.hocVienA,
        coSoId: ids.coSoA,
        ngayBatDau: addDays(hanCuoi, -30),
        hanCuoi,
        soBuoiDongBang: 15,
        soBuoiCho: 5,
        trangThai: 'dang_bao_luu',
        lyDo: 'suc_khoe',
        nguoiTaoId: 'u1',
        createdAt: new Date(),
      })
      .execute();
  await connection.query
    .updateTable('eduHocVien')
    .set({ trangThai: 'tam_nghi' })
    .where('id', '=', ids.hocVienA)
    .execute();
  // Ending in 5 days: a warning, nothing lost.
  await insert(addDays(todayVn(), 5));
  const warned = await json(await post(managerA.session, TODAY, {}));
  expect(warned.data.baoLuu).toEqual({
    dangBaoLuu: 1,
    sapHetHan: 1,
    quaHan: 0,
  });
  expect((await withKey(admin, EXPIRE, {})).status).toBe(200);
  expect(
    (
      await connection.query
        .selectFrom('eduHocVien')
        .select('soBuoiConLai')
        .where('id', '=', ids.hocVienA)
        .executeTakeFirstOrThrow()
    ).soBuoiConLai,
  ).toBe(10);

  // The deadline passes.
  await connection.query
    .updateTable('eduBaoLuu')
    .set({ hanCuoi: addDays(todayVn(), -1) })
    .where('hocVienId', '=', ids.hocVienA)
    .execute();
  const late = await json(await post(managerA.session, TODAY, {}));
  expect(late.data.baoLuu).toMatchObject({ dangBaoLuu: 1, quaHan: 1 });
  const row = await connection.query
    .selectFrom('eduBaoLuu')
    .select('id')
    .executeTakeFirstOrThrow();
  const resume = await withKey(admin, RESUME, { id: row.id });
  expect(resume.status).toBe(400);
  expect(await text(resume)).toContain('EDU_FREEZE_EXPIRED');

  const done = await json(await withKey(admin, EXPIRE, {}));
  expect(done.data).toEqual({ soBaoLuu: 1, soBuoiMat: 15, boQua: [] });
  // A second run finds nothing: the sessions are lost once.
  expect((await json(await withKey(admin, EXPIRE, {}))).data).toEqual({
    soBaoLuu: 0,
    soBuoiMat: 0,
    boQua: [],
  });
  const student = await connection.query
    .selectFrom('eduHocVien')
    .select('soBuoiConLai')
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(student.soBuoiConLai).toBe(0);
  const ledger = await connection.query
    .selectFrom('eduSoDuNhatKy')
    .select(['thayDoi', 'lyDo'])
    .where('hocVienId', '=', ids.hocVienA)
    .execute();
  expect(ledger).toEqual([{ thayDoi: -10, lyDo: 'het_han_bao_luu' }]);
  const instalment = await connection.query
    .selectFrom('eduDotThu')
    .select('trangThai')
    .where('goiHocId', '=', goiHocId)
    .executeTakeFirstOrThrow();
  expect(instalment.trangThai).toBe('het_han');
  const frozen = await connection.query
    .selectFrom('eduBaoLuu')
    .select(['trangThai', 'soBuoiMat'])
    .where('id', '=', row.id)
    .executeTakeFirstOrThrow();
  expect(frozen).toEqual({ trangThai: 'het_han', soBuoiMat: 15 });
  // No money moved: nothing was refunded.
  expect(
    await connection.query.selectFrom('eduSoQuy').select('id').execute(),
  ).toHaveLength(0);
});

test('the nightly job takes the sessions of overdue freezes only, once, under its own name', async ({
  testApp,
  connection,
}) => {
  const { ids } = await setup(testApp, connection);
  await connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: 8, trangThai: 'tam_nghi' })
    .where('id', '=', ids.hocVienB)
    .execute();
  await connection.query
    .updateTable('eduHocVien')
    .set({ trangThai: 'tam_nghi' })
    .where('id', '=', ids.hocVienA)
    .execute();
  const freeze = (hocVienId: number, coSoId: number, hanCuoi: string) =>
    connection.query
      .insertInto('eduBaoLuu')
      .values({
        hocVienId,
        coSoId,
        ngayBatDau: addDays(todayVn(), -40),
        hanCuoi,
        soBuoiDongBang: 10,
        soBuoiCho: 0,
        trangThai: 'dang_bao_luu',
        lyDo: 'suc_khoe',
        nguoiTaoId: 'u1',
        createdAt: new Date(),
      })
      .execute();
  // A ran out yesterday; B ends today, so that student still has the day.
  await freeze(ids.hocVienA, ids.coSoA, addDays(todayVn(), -1));
  await freeze(ids.hocVienB, ids.coSoB, todayVn());
  const database = testApp.application.container.resolve(databaseManagerToken);

  expect(await expireOverdueFreezes(database, todayVn())).toEqual({
    soBaoLuu: 1,
    soBuoiMat: 10,
    boQua: [],
    loi: [],
  });
  expect(await expireOverdueFreezes(database, todayVn())).toEqual({
    soBaoLuu: 0,
    soBuoiMat: 0,
    boQua: [],
    loi: [],
  });
  const balances = await connection.query
    .selectFrom('eduHocVien')
    .select(['id', 'soBuoiConLai'])
    .where('id', 'in', [ids.hocVienA, ids.hocVienB])
    .orderBy('id')
    .execute();
  expect(balances.map((row) => Number(row.soBuoiConLai))).toEqual([0, 8]);
  expect(
    await connection.query
      .selectFrom('eduSoDuNhatKy')
      .select(['hocVienId', 'thayDoi', 'lyDo', 'nguoiThucHienId'])
      .execute(),
  ).toEqual([
    {
      hocVienId: ids.hocVienA,
      thayDoi: -10,
      lyDo: 'het_han_bao_luu',
      nguoiThucHienId: FREEZE_JOB_USER,
    },
  ]);
});

test('a student who came back another way keeps every session: the status routes refuse, the job and the button skip', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  await connection.query
    .updateTable('eduHocVien')
    .set({ trangThai: 'tam_nghi' })
    .where('id', '=', ids.hocVienA)
    .execute();
  await connection.query
    .insertInto('eduBaoLuu')
    .values({
      hocVienId: ids.hocVienA,
      coSoId: ids.coSoA,
      ngayBatDau: addDays(todayVn(), -40),
      hanCuoi: addDays(todayVn(), -1),
      soBuoiDongBang: 10,
      soBuoiCho: 0,
      trangThai: 'dang_bao_luu',
      lyDo: 'suc_khoe',
      nguoiTaoId: 'u1',
      createdAt: new Date(),
    })
    .execute();

  // Neither status route takes the student out of the pause while the freeze runs.
  for (const to of ['dang_hoc', 'cho_xep_lop', 'hoc_thu']) {
    const direct = await post(admin, '/hocVien/doiTrangThai', {
      id: ids.hocVienA,
      trangThai: to,
    });
    expect(direct.status).toBe(400);
    expect(await text(direct)).toContain('EDU_USE_RESUME_FLOW');
  }
  const cell = await post(admin, '/hocVien/suaO', {
    id: ids.hocVienA,
    field: 'trangThai',
    value: 'dang_hoc',
    expected: 'tam_nghi',
  });
  expect(cell.status).toBe(400);
  expect(await text(cell)).toContain('EDU_USE_RESUME_FLOW');

  // A status written some other way (an import): nothing is taken from the student.
  await connection.query
    .updateTable('eduHocVien')
    .set({ trangThai: 'dang_hoc' })
    .where('id', '=', ids.hocVienA)
    .execute();
  const freezeId = Number(
    (
      await connection.query
        .selectFrom('eduBaoLuu')
        .select('id')
        .where('hocVienId', '=', ids.hocVienA)
        .executeTakeFirstOrThrow()
    ).id,
  );
  const database = testApp.application.container.resolve(databaseManagerToken);
  expect(await expireOverdueFreezes(database, todayVn())).toEqual({
    soBaoLuu: 0,
    soBuoiMat: 0,
    boQua: [freezeId],
    loi: [],
  });
  const button = await withKey(admin, EXPIRE, {});
  expect(button.status).toBe(200);
  expect((await json(button)).data).toEqual({
    soBaoLuu: 0,
    soBuoiMat: 0,
    boQua: [freezeId],
  });
  const student = await connection.query
    .selectFrom('eduHocVien')
    .select('soBuoiConLai')
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(Number(student.soBuoiConLai)).toBe(10);
  expect(
    await connection.query.selectFrom('eduSoDuNhatKy').select('id').execute(),
  ).toHaveLength(0);
});

test('a freeze left behind by a direct status write can be closed with nothing lost, and cannot be re-armed', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, ids } = await setup(testApp, connection);
  const database = testApp.application.container.resolve(databaseManagerToken);
  const status = (trangThai: string) =>
    connection.query
      .updateTable('eduHocVien')
      .set({ trangThai })
      .where('id', '=', ids.hocVienA)
      .execute();
  await connection.query
    .insertInto('eduBaoLuu')
    .values({
      hocVienId: ids.hocVienA,
      coSoId: ids.coSoA,
      ngayBatDau: addDays(todayVn(), -40),
      hanCuoi: addDays(todayVn(), -1),
      soBuoiDongBang: 10,
      soBuoiCho: 0,
      trangThai: 'dang_bao_luu',
      lyDo: 'suc_khoe',
      nguoiTaoId: 'u1',
      createdAt: new Date(),
    })
    .execute();
  const { id } = await connection.query
    .selectFrom('eduBaoLuu')
    .select('id')
    .where('hocVienId', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  const freezeId = Number(id);

  // It was written down the day it started, so the package bought below came after it.
  await connection.query
    .updateTable('eduBaoLuu')
    .set({ createdAt: daysAgo(40) })
    .where('id', '=', freezeId)
    .execute();

  // The Lark update made the student `dang_hoc`: staff cannot pause him again while the freeze is open.
  await status('dang_hoc');
  const again = await post(admin, '/hocVien/doiTrangThai', {
    id: ids.hocVienA,
    trangThai: 'tam_nghi',
    lyDo: 'suc_khoe',
  });
  expect(again.status).toBe(400);
  expect(await text(again)).toContain('EDU_USE_RESUME_FLOW');

  // Another direct write puts him back to paused, but he has bought a package since the freeze started.
  await status('tam_nghi');
  await connection.query
    .insertInto('eduGoiHoc')
    .values({
      hocVienId: ids.hocVienA,
      soBuoi: 20,
      donGia: 150_000,
      thanhTien: 3_000_000,
      tienSach: 0,
      chiaDot: false,
      ngayMua: addDays(todayVn(), -5),
      nguoiTaoId: 'u1',
    })
    .execute();
  expect(await expireOverdueFreezes(database, todayVn())).toEqual({
    soBaoLuu: 0,
    soBuoiMat: 0,
    boQua: [freezeId],
    loi: [],
  });
  const listed = (await json(await post(managerA.session, LIST, {}))).data;
  expect(listed.rows[0]).toMatchObject({ quaHan: true, coTheDong: true });

  const closed = await withKey(managerA.session, RESUME, { id: freezeId });
  expect(closed.status).toBe(200);
  expect(
    await connection.query
      .selectFrom('eduBaoLuu')
      .select(['trangThai', 'ngayHocLai', 'nguoiHocLaiId', 'soBuoiMat'])
      .where('id', '=', freezeId)
      .executeTakeFirstOrThrow(),
  ).toMatchObject({
    trangThai: 'da_hoc_lai',
    nguoiHocLaiId: managerA.id,
    soBuoiMat: null,
  });
  const student = await connection.query
    .selectFrom('eduHocVien')
    .select(['soBuoiConLai', 'trangThai'])
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(Number(student.soBuoiConLai)).toBe(10);
  expect(student.trangThai).toBe('tam_nghi');

  // Closed: the status can be changed again.
  expect(
    (
      await post(admin, '/hocVien/doiTrangThai', {
        id: ids.hocVienA,
        trangThai: 'dang_hoc',
      })
    ).status,
  ).toBe(200);
});

type Ids = Awaited<ReturnType<typeof setup>>['ids'];

/** A lesson of class A `days` days ago, where an absence with leave deducts and one without does not. */
async function lesson(connection: Q, ids: Ids, days: number): Promise<number> {
  const ngay = addDays(todayVn(), -days);
  await connection.query
    .insertInto('eduBuoiHoc')
    .values({
      lopId: ids.lopA,
      ngay,
      gioBatDau: '17:30',
      gioKetThuc: '19:00',
      truVangCoPhep: true,
      truVangKhongPhep: false,
    })
    .execute();
  const row = await connection.query
    .selectFrom('eduBuoiHoc')
    .select('id')
    .where('lopId', '=', ids.lopA)
    .where('ngay', '=', ngay)
    .executeTakeFirstOrThrow();
  return Number(row.id);
}

async function mark(
  who: Session,
  ids: Ids,
  buoiHocId: number,
  trangThai = 'co_mat',
): Promise<void> {
  const response = await post(who, REGISTER, {
    buoiHocId,
    danhSach: [{ hocVienId: ids.hocVienA, trangThai }],
  });
  expect(response.status).toBe(200);
}

/** A freeze of student A written straight to the table, so it can have started (and been made) in the past. */
async function pastFreeze(
  connection: Q,
  ids: Ids,
  {
    start,
    made = start,
    deadline,
    status,
  }: { start: number; made?: number; deadline: number; status: string },
): Promise<number> {
  await connection.query
    .insertInto('eduBaoLuu')
    .values({
      hocVienId: ids.hocVienA,
      coSoId: ids.coSoA,
      ngayBatDau: addDays(todayVn(), -start),
      hanCuoi: addDays(todayVn(), deadline),
      soBuoiDongBang: 10,
      soBuoiCho: 0,
      trangThai: 'dang_bao_luu',
      lyDo: 'suc_khoe',
      nguoiTaoId: 'u1',
      createdAt: daysAgo(made),
    })
    .execute();
  // As the Lark update leaves the student: the status written straight to the table.
  await connection.query
    .updateTable('eduHocVien')
    .set({ trangThai: status })
    .where('id', '=', ids.hocVienA)
    .execute();
  const row = await connection.query
    .selectFrom('eduBaoLuu')
    .select('id')
    .where('hocVienId', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  return Number(row.id);
}

async function balanceOfA(connection: Q, ids: Ids): Promise<number> {
  const row = await connection.query
    .selectFrom('eduHocVien')
    .select('soBuoiConLai')
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  return Number(row.soBuoiConLai);
}

async function ledgerOfA(connection: Q, ids: Ids) {
  const rows = await connection.query
    .selectFrom('eduSoDuNhatKy')
    .select(['thayDoi', 'lyDo'])
    .where('hocVienId', '=', ids.hocVienA)
    .orderBy('id')
    .execute();
  return rows.map((row: any) => [row.lyDo, Number(row.thayDoi)]);
}

/** "Sessions studied", as the reconciliation page adds it up. */
async function studied(connection: Q, ids: Ids): Promise<number> {
  const rows = await connection.query
    .selectFrom('eduDiemDanh')
    .select('soBuoiDaTru')
    .where('hocVienId', '=', ids.hocVienA)
    .execute();
  return rows.reduce(
    (sum: number, row: any) => sum + Number(row.soBuoiDaTru),
    0,
  );
}

test('sessions attended during a freeze are deducted once when it is closed, and are ordinary rows afterwards', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, ids } = await setup(testApp, connection);
  const earlier = await lesson(connection, ids, 30);
  await mark(admin, ids, earlier);
  expect(await balanceOfA(connection, ids)).toBe(9);

  const freezeId = await pastFreeze(connection, ids, {
    start: 20,
    deadline: 10,
    status: 'dang_hoc',
  });
  const first = await lesson(connection, ids, 10);
  const second = await lesson(connection, ids, 5);
  const absence = await lesson(connection, ids, 4);
  await mark(admin, ids, first);
  await mark(admin, ids, second);
  await mark(admin, ids, absence, 'vang_co_phep');
  expect(await balanceOfA(connection, ids)).toBe(9);

  // While it runs: a row the freeze covers gives nothing back (nothing was taken); an earlier one still does.
  await mark(admin, ids, first, 'vang_khong_phep');
  expect(await balanceOfA(connection, ids)).toBe(9);
  await mark(admin, ids, first);
  expect(await balanceOfA(connection, ids)).toBe(9);
  await mark(admin, ids, earlier, 'vang_khong_phep');
  expect(await balanceOfA(connection, ids)).toBe(10);
  await mark(admin, ids, earlier);
  expect(await balanceOfA(connection, ids)).toBe(9);

  expect((await post(hlvA.session, CLOSING, { id: freezeId })).status).toBe(
    403,
  );
  expect(
    (await json(await post(admin, CLOSING, { id: freezeId }))).data,
  ).toEqual({
    soBuoiTruBu: 2,
    soBuoiConLai: 9,
    soBuoiSauKhiTru: 7,
    soBuoiChoSauKhiTru: 0,
  });
  expect(await balanceOfA(connection, ids)).toBe(9);

  const key = `${Date.now()}.${crypto.randomUUID()}`;
  const closed = await withKey(admin, RESUME, { id: freezeId }, key);
  expect(closed.status).toBe(200);
  const done = (await json(closed)).data;
  expect(done).toEqual({
    id: freezeId,
    trangThai: 'da_hoc_lai',
    soBuoiTruBu: 2,
  });
  expect(await balanceOfA(connection, ids)).toBe(7);
  // Twice: the same key answers the same, a new one finds nothing to close. Neither deducts again.
  expect(
    (await json(await withKey(admin, RESUME, { id: freezeId }, key))).data,
  ).toEqual(done);
  const again = await withKey(admin, RESUME, { id: freezeId });
  expect(again.status).toBe(400);
  expect(await text(again)).toContain('EDU_FREEZE_NOT_ACTIVE');
  expect((await post(admin, CLOSING, { id: freezeId })).status).toBe(400);
  expect(await balanceOfA(connection, ids)).toBe(7);
  expect(await ledgerOfA(connection, ids)).toEqual([
    ['diem_danh', -1],
    ['diem_danh_sua', 1],
    ['diem_danh', -1],
    ['tru_bu_bao_luu', -1],
    ['tru_bu_bao_luu', -1],
  ]);
  // The reconciliation agrees with the balance: the absence the freeze covered cost nothing.
  expect(await studied(connection, ids)).toBe(3);

  // Afterwards a correction gives back exactly one, and nothing for the absence.
  await mark(admin, ids, first, 'vang_khong_phep');
  expect(await balanceOfA(connection, ids)).toBe(8);
  await mark(admin, ids, absence, 'vang_khong_phep');
  expect(await balanceOfA(connection, ids)).toBe(8);
  expect(await studied(connection, ids)).toBe(2);
});

test('an overdue freeze closed twice at once deducts once, crediting the instalment that falls due', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  await connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: 1 })
    .where('id', '=', ids.hocVienA)
    .execute();
  const goiHocId = await payment(connection, ids, 100);
  await connection.query
    .insertInto('eduDotThu')
    .values({
      goiHocId,
      thuTu: 1,
      soBuoi: 5,
      hocPhi: 750_000,
      tienSach: 0,
      trangThai: 'cho_cong',
      createdAt: new Date(),
    })
    .execute();
  // The Lark update left the student paused, but he has attended since: the job does not touch the freeze.
  const freezeId = await pastFreeze(connection, ids, {
    start: 40,
    deadline: -1,
    status: 'tam_nghi',
  });
  await mark(admin, ids, await lesson(connection, ids, 10));
  await mark(admin, ids, await lesson(connection, ids, 8));
  expect(await balanceOfA(connection, ids)).toBe(1);
  const database = testApp.application.container.resolve(databaseManagerToken);
  expect(await expireOverdueFreezes(database, todayVn())).toMatchObject({
    soBaoLuu: 0,
    boQua: [freezeId],
  });
  expect(
    (await json(await post(admin, CLOSING, { id: freezeId }))).data,
  ).toEqual({
    soBuoiTruBu: 2,
    soBuoiConLai: 1,
    soBuoiSauKhiTru: 4,
    soBuoiChoSauKhiTru: 0,
  });

  const results = await Promise.all([
    withKey(admin, RESUME, { id: freezeId }),
    withKey(admin, RESUME, { id: freezeId }),
  ]);
  expect(results.filter((r) => r.status === 200)).toHaveLength(1);
  expect(await balanceOfA(connection, ids)).toBe(4);
  expect(await ledgerOfA(connection, ids)).toEqual([
    ['tru_bu_bao_luu', -1],
    ['cong_dot', 5],
    ['tru_bu_bao_luu', -1],
  ]);
});

test('a backdated freeze covers nothing from before it was made', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  await mark(admin, ids, await lesson(connection, ids, 10));
  // Made 5 days ago, said to have started 40 days ago.
  await pastFreeze(connection, ids, {
    start: 40,
    made: 5,
    deadline: -1,
    status: 'tam_nghi',
  });
  // A register of before it was made, saved late: deducted as usual.
  await mark(admin, ids, await lesson(connection, ids, 8));
  expect(await balanceOfA(connection, ids)).toBe(8);
  // Neither lesson says the student came back, so the freeze expires.
  const database = testApp.application.container.resolve(databaseManagerToken);
  expect(await expireOverdueFreezes(database, todayVn())).toMatchObject({
    soBaoLuu: 1,
    soBuoiMat: 8,
    boQua: [],
  });
  expect(await ledgerOfA(connection, ids)).toEqual([
    ['diem_danh', -1],
    ['diem_danh', -1],
    ['het_han_bao_luu', -8],
  ]);
});

test('stopping for good during a freeze deducts what was attended before the rest is lost, and says so first', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  await pastFreeze(connection, ids, {
    start: 20,
    deadline: 10,
    status: 'dang_hoc',
  });
  for (const days of [9, 6, 3])
    await mark(admin, ids, await lesson(connection, ids, days));
  const preview = await json(
    await post(admin, '/nghiHan/xemTruoc', { hocVienId: ids.hocVienA }),
  );
  expect(preview.data).toMatchObject({ soBuoiTruBu: 3, soBuoiMat: 7 });
  const stopped = await withKey(admin, '/nghiHan/xacNhan', {
    hocVienId: ids.hocVienA,
    lua: 'khong_hoan',
    lyDo: 'suc_khoe',
  });
  expect(stopped.status).toBe(201);
  expect((await json(stopped)).data).toMatchObject({
    soBuoiTruBu: 3,
    soBuoiMat: 7,
  });
  expect(await balanceOfA(connection, ids)).toBe(0);
  expect(await ledgerOfA(connection, ids)).toEqual([
    ['tru_bu_bao_luu', -1],
    ['tru_bu_bao_luu', -1],
    ['tru_bu_bao_luu', -1],
    ['het_han_bao_luu', -7],
  ]);
});

/** The connection, with `change` run just before the first write to an attendance row: a correction saved meanwhile. */
function changedMeanwhile(connection: Q, change: () => Promise<unknown>) {
  let pending = true;
  const delayed = (builder: any): any =>
    new Proxy(builder, {
      get(target, property) {
        if (property === 'execute')
          return async () => {
            if (pending) {
              pending = false;
              await change();
            }
            return target.execute();
          };
        const value = target[property];
        return typeof value === 'function'
          ? (...args: unknown[]) => delayed(value.apply(target, args))
          : value;
      },
    });
  const query: any = connection.query;
  return {
    query: {
      selectFrom: (table: string) => query.selectFrom(table),
      insertInto: (table: string) => query.insertInto(table),
      updateTable: (table: string) =>
        table === 'eduDiemDanh'
          ? delayed(query.updateTable(table))
          : query.updateTable(table),
    },
  };
}

test('a correction saved while a freeze is being closed fails the closing instead of losing or inventing a charge', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const freezeId = await pastFreeze(connection, ids, {
    start: 20,
    deadline: 10,
    status: 'dang_hoc',
  });
  const session = await lesson(connection, ids, 5);
  // An absence that counts one session and a presence count the same, so correcting one into the other moves nothing.
  for (const [from, to] of [
    ['vang_co_phep', 'co_mat'],
    ['co_mat', 'vang_co_phep'],
  ] as const) {
    await mark(admin, ids, session, from);
    const row = connection.query
      .updateTable('eduDiemDanh')
      .set({ trangThai: to })
      .where('hocVienId', '=', ids.hocVienA);
    await expect(
      settleFrozenSessions(
        changedMeanwhile(connection, () => row.execute()) as never,
        { id: freezeId, hocVienId: ids.hocVienA },
        'u1',
      ),
    ).rejects.toMatchObject({ reason: 'EDU_BALANCE_CONFLICT' });
    expect(await balanceOfA(connection, ids)).toBe(10);
    expect(await studied(connection, ids)).toBe(1);
    expect(await ledgerOfA(connection, ids)).toEqual([]);
  }
});
