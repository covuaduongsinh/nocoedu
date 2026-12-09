import { expect } from 'vitest';

import { addDays, todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const CHANGE = '/buoiHoc/doiGiaoVien';
const TEACHERS = '/diemDanh/giaoVien?ungVien=1';

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'gv-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'gv-hlv-b', 'edu_hlv');
  const sub = await userWithRole(testApp, admin, 'gv-sub', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'gv-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'gv-kt', 'edu_ke_toan');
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
      .values({ lopId, ngay, gioBatDau: '17:30', gioKetThuc: '19:00' })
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
    sub,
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
const sessionIdsOf = async (
  who: { session: Parameters<typeof post>[0] },
  path = '/buoiHoc/findMany',
) =>
  ((await json(await post(who.session, path, { limit: 100 }))).data as any[])
    .map((row) => Number(row.id))
    .sort((a, b) => a - b);

test('a substitute sees only the sessions given to them, from yesterday to tomorrow, and nothing else of the class', async ({
  testApp,
  connection,
}) => {
  const { managerA, sub, ids, sessionA, oldA, sessionB, q } = await setup(
    testApp,
    connection,
  );

  // Before: the substitute coaches no class and sees nothing.
  expect(await sessionIdsOf(sub)).toEqual([]);
  expect(
    (await json(await post(sub.session, '/hocVien/findMany', {}))).data,
  ).toEqual([]);

  const changed = await post(managerA.session, CHANGE, {
    buoiHocId: sessionA,
    hlvId: sub.id,
  });
  expect(changed.status).toBe(200);

  // The given session, its register and its class list; not the old session, not the other branch.
  expect(await sessionIdsOf(sub)).toEqual([sessionA]);
  const students = (
    await json(await post(sub.session, '/hocVien/findMany', {}))
  ).data as { id: number }[];
  expect(students.map((row) => Number(row.id))).toEqual([ids.hocVienA]);
  const saved = await post(sub.session, '/diemDanh/luu', {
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

  // "Change the id": the register of another session or of the old one is refused.
  for (const buoiHocId of [sessionB, oldA]) {
    const other = await post(sub.session, '/diemDanh/luu', {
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

  // Nothing else of the class: notes, groups, tests, levels, balances.
  const notes = await post(sub.session, '/nhanXet/luu', {
    hocVienId: ids.hocVienA,
    thang: todayVn().slice(0, 7),
    noiDung: 'x',
  });
  expect(notes.status).toBe(403);
  const move = await post(sub.session, '/hocVien/chuyenNhom', {
    hocVienId: ids.hocVienA,
    nhomId: 1,
  });
  expect(move.status).toBeGreaterThanOrEqual(400);
  const levelUp = await post(sub.session, '/hocVien/lenCap', {
    hocVienId: ids.hocVienA,
  });
  expect(levelUp.status).toBeGreaterThanOrEqual(400);
  expect(
    (await json(await post(sub.session, '/lop/findMany', {}))).data,
  ).toEqual([]);

  // The window: a session older than yesterday is out of reach again.
  await q
    .updateTable('eduBuoiHoc')
    .set({ ngay: addDays(todayVn(), -3) })
    .where('id', '=', sessionA)
    .execute();
  expect(await sessionIdsOf(sub)).toEqual([]);
  await q
    .updateTable('eduBuoiHoc')
    .set({ ngay: addDays(todayVn(), 1) })
    .where('id', '=', sessionA)
    .execute();
  expect(await sessionIdsOf(sub)).toEqual([sessionA]);
  void oldA;
});

test('only a branch manager and an administrator change the teacher, inside their scope and to a coach', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, sub, managerA, keToan, sessionA, sessionB } =
    await setup(testApp, connection);

  expect(
    (await post(hlvA.session, CHANGE, { buoiHocId: sessionA, hlvId: sub.id }))
      .status,
  ).toBe(403);
  expect(
    (await post(keToan.session, CHANGE, { buoiHocId: sessionA, hlvId: sub.id }))
      .status,
  ).toBe(403);
  // Another branch: not found for the manager.
  expect(
    (
      await post(managerA.session, CHANGE, {
        buoiHocId: sessionB,
        hlvId: sub.id,
      })
    ).status,
  ).toBe(404);
  // The named person must be a coach.
  for (const hlvId of [keToan.id, managerA.id, 'nobody']) {
    const response = await post(managerA.session, CHANGE, {
      buoiHocId: sessionA,
      hlvId,
    });
    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).toContain('EDU_NOT_A_COACH');
  }
  expect(
    (await post(admin, CHANGE, { buoiHocId: sessionB, hlvId: sub.id })).status,
  ).toBe(200);

  // The choices: every coach for who may change a teacher, only the own classes' teachers for a coach.
  const choices = (
    (await json(await post(managerA.session, TEACHERS, {}))).data as {
      id: string;
    }[]
  ).map((row) => row.id);
  expect(choices).toEqual(expect.arrayContaining([sub.id, hlvA.id]));
  const own = (
    (await json(await post(hlvA.session, TEACHERS, {}))).data as {
      id: string;
    }[]
  ).map((row) => row.id);
  expect(own).not.toContain(sub.id);
});

test('a called-off session keeps its teacher; a marked one changes only by an administrator with a reason', async ({
  testApp,
  connection,
}) => {
  const { admin, sub, managerA, ids, q, sessionA, oldA } = await setup(
    testApp,
    connection,
  );

  await q
    .updateTable('eduBuoiHoc')
    .set({ trangThai: 'huy', lyDoNghi: 'Nghỉ' })
    .where('id', '=', oldA)
    .execute();
  const off = await post(managerA.session, CHANGE, {
    buoiHocId: oldA,
    hlvId: sub.id,
  });
  expect(off.status).toBe(400);
  expect(JSON.stringify(await off.json())).toContain('EDU_SESSION_CALLED_OFF');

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
  const byManager = await post(managerA.session, CHANGE, {
    buoiHocId: sessionA,
    hlvId: sub.id,
    lyDo: 'Giáo viên đổi lịch',
  });
  expect(byManager.status).toBe(400);
  expect(JSON.stringify(await byManager.json())).toContain(
    'EDU_SESSION_ALREADY_MARKED',
  );
  const noReason = await post(admin, CHANGE, {
    buoiHocId: sessionA,
    hlvId: sub.id,
  });
  expect(noReason.status).toBe(400);
  expect(JSON.stringify(await noReason.json())).toContain(
    'EDU_REASON_REQUIRED',
  );
  const done = await post(admin, CHANGE, {
    buoiHocId: sessionA,
    hlvId: sub.id,
    lyDo: 'Giáo viên đổi lịch',
  });
  expect(done.status).toBe(200);
  const row = await q
    .selectFrom('eduBuoiHoc')
    .select('hlvId')
    .where('id', '=', sessionA)
    .executeTakeFirstOrThrow();
  expect(row.hlvId).toBe(sub.id);
});
