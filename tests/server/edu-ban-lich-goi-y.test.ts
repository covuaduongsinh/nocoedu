import { expect } from 'vitest';

import { addDays, todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  idByMa,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// E-02 PR2: the choices offered are only people free at that time; the busy ones are counted, never named. Every name
// is made up.

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'gy-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'gy-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'gy-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  await q
    .insertInto('eduLop')
    .values({
      ma: 'LOP-A2',
      ten: 'Lớp Mẫu A2',
      coSoId: ids.coSoA,
      levelKey: 'tot',
      levelOrder: 1,
    })
    .execute();
  const lopA2 = await idByMa(connection, 'eduLop', 'LOP-A2');
  const today = todayVn();
  const session = async (
    lopId: number,
    ngay: string,
    gioBatDau: string,
    gioKetThuc: string,
  ) => {
    await q
      .insertInto('eduBuoiHoc')
      .values({ lopId, ngay, gioBatDau, gioKetThuc })
      .execute();
    const row = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .where('lopId', '=', lopId)
      .where('ngay', '=', ngay)
      .where('gioBatDau', '=', gioBatDau)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  return { admin, hlvA, hlvB, managerA, ids, q, lopA2, today, session };
}

const coachChoices = async (
  session: Parameters<typeof post>[0],
  buoiHocId?: number,
) => {
  const response = await post(
    session,
    `/diemDanh/giaoVien?ungVien=1${buoiHocId ? `&buoiHocId=${buoiHocId}` : ''}`,
    {},
  );
  expect(response.status).toBe(200);
  const text = await response.text();
  const body = JSON.parse(text) as {
    data: { id: string }[];
    meta?: { soBan: number };
  };
  return { ids: body.data.map((row) => row.id), soBan: body.meta?.soBan, text };
};

test('the substitute list offers only coaches free at the session and counts the busy ones without naming their class', async ({
  testApp,
  connection,
}) => {
  const { managerA, hlvA, hlvB, ids, q, today, session } = await setup(
    testApp,
    connection,
  );
  // Coach B teaches class B (branch B) today from 17:30 to 19:00.
  const lessonB = await session(ids.lopB, today, '17:30', '19:00');
  const lessonA = await session(ids.lopA, today, '17:30', '19:00');

  const busy = await coachChoices(managerA.session, lessonA);
  expect(busy.ids).toContain(hlvA.id);
  expect(busy.ids).not.toContain(hlvB.id);
  expect(busy.soBan).toBe(1);
  expect(busy.text).not.toContain('Lớp Mẫu B1');
  expect(busy.text).not.toContain('L-B1');

  // Without a session the list is as before: every coach, no count.
  const all = await coachChoices(managerA.session);
  expect(all.ids).toEqual(expect.arrayContaining([hlvA.id, hlvB.id]));
  expect(all.soBan).toBeUndefined();

  // A cancelled lesson keeps nobody busy.
  await q
    .updateTable('eduBuoiHoc')
    .set({ trangThai: 'huy' })
    .where('id', '=', lessonB)
    .execute();
  const free = await coachChoices(managerA.session, lessonA);
  expect(free.ids).toContain(hlvB.id);
  expect(free.soBan).toBe(0);

  // A session outside the caller's scope is not found.
  const otherBranch = await session(ids.lopB, today, '08:00', '09:00');
  expect(
    (
      await post(
        managerA.session,
        `/diemDanh/giaoVien?ungVien=1&buoiHocId=${otherBranch}`,
        {},
      )
    ).status,
  ).toBe(404);
});

test('the make-up search leaves out a student busy at that time and says how many', async ({
  testApp,
  connection,
}) => {
  const { admin, ids, lopA2, today, session } = await setup(
    testApp,
    connection,
  );
  // Student A belongs to class A, which meets today from 17:30 to 19:00.
  await session(ids.lopA, today, '17:30', '19:00');
  const sameTime = await session(lopA2, today, '18:00', '19:30');
  const after = await session(lopA2, today, '19:00', '20:30');

  const search = async (buoiHocId: number) => {
    const response = await post(admin, '/buoiHoc/timHocVienBu', {
      buoiHocId,
      tuKhoa: 'Mẫu A',
    });
    expect(response.status).toBe(200);
    return (
      (await response.json()) as {
        data: { hocVien: { id: number }[]; soBan: number };
      }
    ).data;
  };
  const clash = await search(sameTime);
  expect(clash.hocVien.map((row) => row.id)).not.toContain(ids.hocVienA);
  expect(clash.soBan).toBe(1);
  const touching = await search(after);
  expect(touching.hocVien.map((row) => row.id)).toContain(ids.hocVienA);
  expect(touching.soBan).toBe(0);
});

test('make-up suggestions are sessions of other classes of the branch in 14 days that do not clash', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, ids, q, lopA2, today, session } = await setup(
    testApp,
    connection,
  );
  const tomorrow = addDays(today, 1);
  // The student's own class meets tomorrow from 17:30 to 19:00.
  const own = await session(ids.lopA, tomorrow, '17:30', '19:00');
  const clashing = await session(lopA2, tomorrow, '18:00', '19:30');
  const free = await session(lopA2, tomorrow, '08:00', '09:30');
  const touching = await session(lopA2, tomorrow, '19:00', '20:30');
  const tooFar = await session(lopA2, addDays(today, 20), '08:00', '09:30');
  const cancelled = await session(lopA2, addDays(today, 2), '08:00', '09:30');
  await q
    .updateTable('eduBuoiHoc')
    .set({ trangThai: 'huy' })
    .where('id', '=', cancelled)
    .execute();
  const otherBranch = await session(ids.lopB, tomorrow, '08:00', '09:30');

  const suggestions = async () => {
    const response = await post(managerA.session, '/hocVien/goiYBuoiBu', {
      hocVienId: ids.hocVienA,
    });
    expect(response.status).toBe(200);
    return (
      (await response.json()) as { data: { buoi: { buoiHocId: number }[] } }
    ).data.buoi.map((row) => row.buoiHocId);
  };
  const offered = await suggestions();
  expect(offered).toEqual([free, touching]);
  for (const id of [own, clashing, tooFar, cancelled, otherBranch])
    expect(offered).not.toContain(id);

  // Booking one takes it off the suggestions; the server checks the clash again.
  expect(
    (
      await post(admin, '/buoiHoc/themHocVienBu', {
        buoiHocId: free,
        hocVienId: ids.hocVienA,
      })
    ).status,
  ).toBe(200);
  expect(await suggestions()).toEqual([touching]);

  // A student outside the caller's branch is not found.
  expect(
    (
      await post(managerA.session, '/hocVien/goiYBuoiBu', {
        hocVienId: ids.hocVienB,
      })
    ).status,
  ).toBe(404);
});

test('make-up suggestions need a signed-in person who may take attendance', async ({
  testApp,
  connection,
  request,
}) => {
  const admin = await adminSession(testApp);
  const ids = await seedSchool(connection, {
    hlvA: 'x',
    hlvB: 'y',
    managerA: 'z',
  });
  const api = await userWithRole(testApp, admin, 'gy-api', 'edu_api_doc');
  expect(
    (
      await post(api.session, '/hocVien/goiYBuoiBu', {
        hocVienId: ids.hocVienA,
      })
    ).status,
  ).toBe(403);
  expect(
    (
      await request('/hocVien/goiYBuoiBu', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost',
        },
        body: JSON.stringify({ hocVienId: ids.hocVienA }),
      })
    ).status,
  ).toBe(401);
});
