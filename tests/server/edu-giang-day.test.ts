import { expect } from 'vitest';

import { addDays, todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const ADD = '/buoiHoc/troGiang/dat';
const REMOVE = '/buoiHoc/troGiang/bo';
const LIST = '/buoiHoc/troGiang/danhSach';

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'gd-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'gd-hlv-b', 'edu_hlv');
  const helper = await userWithRole(testApp, admin, 'gd-helper', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'gd-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'gd-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  const today = todayVn();
  const session = async (lopId: number, ngay: string) => {
    await q
      .insertInto('eduBuoiHoc')
      .values({
        lopId,
        ngay,
        gioBatDau: '17:30',
        gioKetThuc: '19:00',
        hlvId: lopId === ids.lopA ? hlvA.id : hlvB.id,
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
  const sessionA = await session(ids.lopA, today);
  const oldA = await session(ids.lopA, addDays(today, -5));
  const sessionB = await session(ids.lopB, today);
  return {
    admin,
    hlvA,
    hlvB,
    helper,
    managerA,
    keToan,
    ids,
    q,
    sessionA,
    oldA,
    sessionB,
  };
}

const json = async (response: Response) => (await response.json()) as any;
const sessionIdsOf = async (who: { session: Parameters<typeof post>[0] }) =>
  (
    (await json(await post(who.session, '/buoiHoc/findMany', { limit: 100 })))
      .data as any[]
  )
    .map((row) => Number(row.id))
    .sort((a, b) => a - b);

test('an assistant opens only the session they assist, and nothing else of the class', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, helper, ids, sessionA, oldA, sessionB } =
    await setup(testApp, connection);
  expect(await sessionIdsOf(helper)).toEqual([]);

  const added = await post(managerA.session, ADD, {
    buoiHocId: sessionA,
    userId: helper.id,
  });
  expect(added.status).toBe(200);
  // The same call again changes nothing.
  expect(
    (
      await post(managerA.session, ADD, {
        buoiHocId: sessionA,
        userId: helper.id,
      })
    ).status,
  ).toBe(200);
  const listed = await json(
    await post(managerA.session, LIST, { buoiHocId: sessionA }),
  );
  expect(listed.data).toHaveLength(1);
  expect(listed.data[0]).toMatchObject({
    userId: helper.id,
    vaiTro: 'tro_giang',
  });

  expect(await sessionIdsOf(helper)).toEqual([sessionA]);
  const students = (
    await json(await post(helper.session, '/hocVien/findMany', {}))
  ).data as { id: number }[];
  expect(students.map((row) => Number(row.id))).toEqual([ids.hocVienA]);
  const saved = await post(helper.session, '/diemDanh/luu', {
    buoiHocId: sessionA,
    danhSach: [
      {
        hocVienId: ids.hocVienA,
        trangThai: 'co_mat',
        daLamBtvn: false,
        nhanXet: null,
      },
    ],
  });
  expect(saved.status).toBe(200);
  for (const buoiHocId of [sessionB, oldA]) {
    const other = await post(helper.session, '/diemDanh/luu', {
      buoiHocId,
      danhSach: [
        {
          hocVienId: ids.hocVienA,
          trangThai: 'co_mat',
          daLamBtvn: false,
          nhanXet: null,
        },
      ],
    });
    expect(other.status, `session ${buoiHocId}`).toBeGreaterThanOrEqual(400);
  }
  expect(
    (
      await post(helper.session, '/nhanXet/luu', {
        hocVienId: ids.hocVienA,
        thang: todayVn().slice(0, 7),
        noiDung: 'x',
      })
    ).status,
  ).toBe(403);
  expect(
    (await json(await post(helper.session, '/lop/findMany', {}))).data,
  ).toEqual([]);

  // Removing the assistant takes the session away again.
  // The register was taken, so only an administrator, with a reason, changes who taught it.
  expect(
    (
      await post(managerA.session, REMOVE, {
        buoiHocId: sessionA,
        userId: helper.id,
      })
    ).status,
  ).toBe(400);
  expect(
    (
      await post(admin, REMOVE, {
        buoiHocId: sessionA,
        userId: helper.id,
        lyDo: 'Người hỗ trợ nhầm',
      })
    ).status,
  ).toBe(200);
  expect(await sessionIdsOf(helper)).toEqual([]);
  expect(
    (
      await post(admin, REMOVE, {
        buoiHocId: sessionA,
        userId: helper.id,
        lyDo: 'Người hỗ trợ nhầm',
      })
    ).status,
  ).toBe(404);
});

test('who may add an assistant: a branch manager inside the branch, a coach never, and only to a coach', async ({
  testApp,
  connection,
}) => {
  const {
    admin,
    hlvA,
    helper,
    managerA,
    keToan,
    sessionA,
    sessionB,
    oldA,
    ids,
    q,
  } = await setup(testApp, connection);
  const body = { buoiHocId: sessionA, userId: helper.id };
  expect((await post(hlvA.session, ADD, body)).status).toBe(403);
  expect((await post(keToan.session, ADD, body)).status).toBe(403);
  expect(
    (
      await post(managerA.session, ADD, {
        buoiHocId: sessionB,
        userId: helper.id,
      })
    ).status,
  ).toBe(404);
  // The administrator adds anywhere, but never at the time of another lesson of the same coach (E-02): the session of
  // branch B is at the same hour as the one of branch A the helper is given below, so it is a lesson of tomorrow.
  await q
    .insertInto('eduBuoiHoc')
    .values({
      lopId: ids.lopB,
      ngay: addDays(todayVn(), 1),
      gioBatDau: '17:30',
      gioKetThuc: '19:00',
    })
    .execute();
  const tomorrowB = Number(
    (
      await q
        .selectFrom('eduBuoiHoc')
        .select('id')
        .where('lopId', '=', ids.lopB)
        .where('ngay', '=', addDays(todayVn(), 1))
        .executeTakeFirstOrThrow()
    ).id,
  );
  expect(
    (await post(admin, ADD, { buoiHocId: tomorrowB, userId: helper.id }))
      .status,
  ).toBe(200);
  for (const userId of [keToan.id, managerA.id, 'nobody']) {
    const response = await post(managerA.session, ADD, {
      buoiHocId: sessionA,
      userId,
    });
    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).toContain('EDU_NOT_A_COACH');
  }
  // The main teacher of the session is not an assistant of it.
  const main = await post(managerA.session, ADD, {
    buoiHocId: sessionA,
    userId: hlvA.id,
  });
  expect(JSON.stringify(await main.json())).toContain(
    'EDU_ALREADY_MAIN_TEACHER',
  );
  // One person has one role in a session.
  expect((await post(managerA.session, ADD, body)).status).toBe(200);
  const clash = await post(managerA.session, ADD, { ...body, vaiTro: 'chinh' });
  expect(clash.status).toBe(409);

  // A called-off session has no teachers to change.
  await q
    .updateTable('eduBuoiHoc')
    .set({ trangThai: 'huy', lyDoNghi: 'Nghỉ' })
    .where('id', '=', oldA)
    .execute();
  const off = await post(managerA.session, ADD, {
    buoiHocId: oldA,
    userId: helper.id,
  });
  expect(JSON.stringify(await off.json())).toContain('EDU_SESSION_CALLED_OFF');

  // A taken register changes only by an administrator with a reason.
  await q
    .insertInto('eduDiemDanh')
    .values({
      buoiHocId: sessionA,
      hocVienId: ids.hocVienA,
      trangThai: 'co_mat',
      soBuoiDaTru: 0,
    })
    .execute();
  await q
    .updateTable('eduBuoiHoc')
    .set({ trangThai: 'da_diem_danh' })
    .where('id', '=', sessionA)
    .execute();
  const byManager = await post(managerA.session, REMOVE, {
    ...body,
    lyDo: 'Đổi người hỗ trợ',
  });
  expect(JSON.stringify(await byManager.json())).toContain(
    'EDU_SESSION_ALREADY_MARKED',
  );
  const noReason = await post(admin, REMOVE, body);
  expect(JSON.stringify(await noReason.json())).toContain(
    'EDU_REASON_REQUIRED',
  );
  expect(
    (await post(admin, REMOVE, { ...body, lyDo: 'Đổi người hỗ trợ' })).status,
  ).toBe(200);
});

test('the lookup by teacher splits the sessions by role and finds the ones an assistant helped with', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, helper, managerA, sessionA } = await setup(
    testApp,
    connection,
  );
  expect(
    (
      await post(managerA.session, ADD, {
        buoiHocId: sessionA,
        userId: helper.id,
      })
    ).status,
  ).toBe(200);
  const today = todayVn();
  const range = {
    tuNgay: addDays(today, -7),
    denNgay: addDays(today, 1),
    cheDo: 'giaoVien',
  };
  const all = (await json(await post(admin, '/diemDanh/traCuu', range)))
    .data as any[];
  const main = all.find((row) => row.hlvId === hlvA.id);
  const assistant = all.find((row) => row.hlvId === helper.id);
  expect(main).toMatchObject({ soCaChinh: 2, soCaTroGiang: 0 });
  expect(assistant).toMatchObject({ soCa: 1, soCaChinh: 0, soCaTroGiang: 1 });

  const filtered = (
    await json(
      await post(admin, '/diemDanh/traCuu', { ...range, hlvId: helper.id }),
    )
  ).data as any[];
  expect(filtered).toHaveLength(1);
  expect(filtered[0]).toMatchObject({ hlvId: helper.id, soCaTroGiang: 1 });
  const bySession = (
    await json(
      await post(admin, '/diemDanh/traCuu', {
        ...range,
        cheDo: 'buoi',
        hlvId: helper.id,
      }),
    )
  ).data as any[];
  expect(bySession.map((row) => Number(row.buoiHocId))).toEqual([sessionA]);
});

test('the pay of an assistant is private to the administrator and counted apart from the main pay', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, helper, managerA, keToan, sessionA, q } = await setup(
    testApp,
    connection,
  );
  // The pay of an assistant is a milestone of role `tro_giang` from a day (E-05), from the first of this month.
  const firstOfMonth = `${todayVn().slice(0, 7)}-01`;
  const rate = (soTien: number) => ({
    userId: helper.id,
    vaiTro: 'tro_giang',
    ngayApDung: firstOfMonth,
    soTien,
  });
  for (const person of [hlvA, helper, managerA, keToan]) {
    expect(
      (await post(person.session, '/hoSoGv/mocThuLao/them', rate(1))).status,
    ).toBe(403);
  }
  // No profile yet.
  expect((await post(admin, '/hoSoGv/mocThuLao/them', rate(1))).status).toBe(
    404,
  );
  expect(
    (
      await post(admin, '/hoSoGv/createOne', {
        values: { userId: helper.id, tenVietTat: 'Tro', thuLaoMotBuoi: 200000 },
      })
    ).status,
  ).toBe(200);
  expect((await post(admin, '/hoSoGv/mocThuLao/them', rate(-1))).status).toBe(
    400,
  );
  const set = await post(admin, '/hoSoGv/mocThuLao/them', rate(80000));
  expect(set.status).toBe(200);

  // The record API never carries the column.
  const records = (await json(await post(admin, '/hoSoGv/findMany', {})))
    .data as any[];
  expect(records.length).toBeGreaterThan(0);
  for (const row of records) expect(row).not.toHaveProperty('thuLaoTroGiang');

  await post(managerA.session, ADD, { buoiHocId: sessionA, userId: helper.id });
  await q
    .insertInto('eduDiemDanh')
    .values({
      buoiHocId: sessionA,
      hocVienId: (
        await q
          .selectFrom('eduHocVien')
          .select('id')
          .limit(1)
          .executeTakeFirstOrThrow()
      ).id,
      trangThai: 'co_mat',
      soBuoiDaTru: 0,
    })
    .execute();
  await q
    .updateTable('eduBuoiHoc')
    .set({ trangThai: 'da_diem_danh' })
    .where('id', '=', sessionA)
    .execute();

  const thang = todayVn().slice(0, 7);
  const pay = (await json(await post(admin, '/hoSoGv/thuLao', { thang }))).data;
  const row = pay.rows.find((r: any) => r.userId === helper.id);
  expect(row).toMatchObject({
    soBuoi: 0,
    soBuoiTroGiang: 1,
    thuLaoTroGiang: 80000,
    tongTroGiang: 80000,
    tong: 0,
  });
  expect(pay.thamKhao).toBe(true);
  const detail = (
    await json(
      await post(admin, '/hoSoGv/chiTietBuoiDay', { thang, userId: helper.id }),
    )
  ).data;
  expect(detail.rows.map((r: any) => [r.id, r.vaiTro])).toEqual([
    [sessionA, 'tro_giang'],
  ]);
});
