import { databaseManagerToken } from '@nocobase/db';
import { expect, vi } from 'vitest';

import { todayVn, weekdayOf } from '../../server/edu/so-du.js';
import { createUpcomingSessions } from '../../server/edu/tao-buoi.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

/** Sessions created every night from the timetables (V-07). Made-up names only. */
async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'tb-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'tb-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'tb-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  await q.deleteFrom('eduLopLich').allowAllRows().execute();
  // 2027-01-04 is a Monday.
  const monday = '2027-01-04';
  for (const lopId of [ids.lopA, ids.lopB])
    await q
      .insertInto('eduLopLich')
      .values({
        lopId,
        thu: weekdayOf(monday),
        gioBatDau: '17:30',
        gioKetThuc: '19:00',
      })
      .execute();
  const database = testApp.application.container.resolve(databaseManagerToken);
  const sessionsOf = async (lopId: number) =>
    (
      await q
        .selectFrom('eduBuoiHoc')
        .select(['ngay', 'trangThai', 'nguonTao', 'hlvId', 'lopLichId'])
        .where('lopId', '=', lopId)
        .where('ngay', '>=', '2026-12-01')
        .orderBy('ngay', 'asc')
        .execute()
    ).map((row: any) => ({ ...row }));
  const turnOn = (coSoId: number, day: string | null) =>
    q
      .updateTable('eduCoSo')
      .set({ tuTaoBuoiTuNgay: day })
      .where('id', '=', coSoId)
      .execute();
  return { admin, ids, q, database, sessionsOf, turnOn, hlvA, monday };
}

test(
  'the night job creates two weeks once, only for a branch that has it on and never before 2027',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    expect(
      await createUpcomingSessions(s.database, '2027-01-02'),
    ).toMatchObject({ created: 0 });

    await s.turnOn(s.ids.coSoA, '2027-01-02');
    expect(await createUpcomingSessions(s.database, '2027-01-02')).toEqual({
      created: 2,
      failed: [],
    });
    expect(await createUpcomingSessions(s.database, '2027-01-02')).toEqual({
      created: 0,
      failed: [],
    });
    const made = await s.sessionsOf(s.ids.lopA);
    expect(made.map((row: any) => row.ngay)).toEqual([
      '2027-01-04',
      '2027-01-11',
    ]);
    expect(made[0]).toMatchObject({
      trangThai: 'du_kien',
      nguonTao: 'may',
      hlvId: s.hlvA.id,
    });
    expect(Number(made[0].lopLichId)).toBeGreaterThan(0);
    // The other branch is off.
    expect(await s.sessionsOf(s.ids.lopB)).toEqual([]);

    // A day in 2026 is never filled, whatever the switch says.
    await s.turnOn(s.ids.coSoB, '2026-12-01');
    await createUpcomingSessions(s.database, '2026-12-22');
    expect(
      (await s.sessionsOf(s.ids.lopB)).map((row: any) => row.ngay),
    ).toEqual(['2027-01-04']);
  },
);

test(
  'a cancelled lesson is not created again and a closed class gets none',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    // Made by the button, then cancelled.
    const response = await post(s.admin, '/buoiHoc/taoTheoLich', {
      lopId: s.ids.lopA,
      tuNgay: s.monday,
      denNgay: s.monday,
    });
    expect(response.status).toBe(201);
    expect(await s.sessionsOf(s.ids.lopA)).toMatchObject([{ nguonTao: 'tay' }]);
    await s.q
      .updateTable('eduBuoiHoc')
      .set({ trangThai: 'huy' })
      .where('lopId', '=', s.ids.lopA)
      .where('ngay', '=', s.monday)
      .execute();
    await s.turnOn(s.ids.coSoA, '2027-01-02');
    await s.turnOn(s.ids.coSoB, '2027-01-02');
    await s.q
      .updateTable('eduLop')
      .set({ trangThai: 'da_dong' })
      .where('id', '=', s.ids.lopB)
      .execute();
    await createUpcomingSessions(s.database, '2027-01-02');
    expect(
      (await s.sessionsOf(s.ids.lopA)).map((row: any) => [
        row.ngay,
        row.trangThai,
      ]),
    ).toEqual([
      ['2027-01-04', 'huy'],
      ['2027-01-11', 'du_kien'],
    ]);
    expect(await s.sessionsOf(s.ids.lopB)).toEqual([]);
  },
);

const sync = async (
  s: Awaited<ReturnType<typeof setup>>,
  body: Record<string, unknown>,
) => {
  const response = await post(s.admin, '/lop/dongBoBuoi', {
    lopId: s.ids.lopA,
    tuNgay: todayVn(),
    ...body,
  });
  expect(response.status).toBe(200);
  return ((await response.json()) as any).data;
};

test(
  'a new time moves the empty lessons and leaves what people wrote alone',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2027-01-02T03:00:00Z'),
    });
    const s = await setup(testApp, connection);
    await s.turnOn(s.ids.coSoA, '2027-01-02');
    await createUpcomingSessions(s.database, '2027-01-02');
    // Somebody was booked into the second Monday before the timetable changed.
    await s.q
      .insertInto('eduDangKyBuoi')
      .values({
        hocVienId: s.ids.hocVienB,
        lopId: s.ids.lopA,
        ngay: '2027-01-11',
        gioBatDau: '17:30',
        loai: 'hoc_bu',
        nguoiTaoId: 'u1',
        createdAt: new Date().toISOString(),
      })
      .execute();
    await s.q
      .updateTable('eduLopLich')
      .set({ gioBatDau: '18:00', gioKetThuc: '19:30' })
      .where('lopId', '=', s.ids.lopA)
      .execute();

    const preview = await sync(s, { apDung: false });
    expect(preview).toMatchObject({ sua: 1, bo: 0 });
    expect(preview.vuong).toMatchObject([
      { ngay: '2027-01-11', lyDo: 'da_co_du_lieu' },
    ]);
    const times = async () =>
      (
        await s.q
          .selectFrom('eduBuoiHoc')
          .select(['ngay', 'gioBatDau'])
          .where('lopId', '=', s.ids.lopA)
          .where('ngay', '>=', '2027-01-02')
          .orderBy('ngay', 'asc')
          .execute()
      ).map((row: any) => `${row.ngay} ${row.gioBatDau}`);
    // A preview writes nothing.
    expect(await times()).toEqual(['2027-01-04 17:30', '2027-01-11 17:30']);
    await sync(s, { apDung: true });
    expect(await times()).toEqual(['2027-01-04 18:00', '2027-01-11 17:30']);
    // The next night adds no second lesson on either day.
    await createUpcomingSessions(s.database, '2027-01-02');
    expect(await times()).toEqual(['2027-01-04 18:00', '2027-01-11 17:30']);
  },
);

test(
  'a cancelled lesson gets no twin at the new time, and a new coach leaves substitutes alone',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2027-01-02T03:00:00Z'),
    });
    const s = await setup(testApp, connection);
    await s.turnOn(s.ids.coSoA, '2027-01-02');
    await createUpcomingSessions(s.database, '2027-01-02');
    await s.q
      .updateTable('eduBuoiHoc')
      .set({ trangThai: 'huy' })
      .where('lopId', '=', s.ids.lopA)
      .where('ngay', '=', '2027-01-04')
      .execute();
    await s.q
      .updateTable('eduBuoiHoc')
      .set({ hlvId: 'substitute' })
      .where('lopId', '=', s.ids.lopA)
      .where('ngay', '=', '2027-01-11')
      .execute();
    await s.q
      .updateTable('eduLopLich')
      .set({ gioBatDau: '18:00' })
      .where('lopId', '=', s.ids.lopA)
      .execute();
    await s.q
      .updateTable('eduLop')
      .set({ hlvId: 'new-coach' })
      .where('id', '=', s.ids.lopA)
      .execute();
    const result = await sync(s, {
      apDung: true,
      hlv: { cu: s.hlvA.id, moi: 'new-coach' },
    });
    expect(result.vuong).toMatchObject([{ ngay: '2027-01-04', lyDo: 'nghi' }]);
    await createUpcomingSessions(s.database, '2027-01-03');
    const rows = await s.sessionsOf(s.ids.lopA);
    expect(
      rows
        .filter((row: any) => row.ngay >= '2027-01-02')
        .map((row: any) => [row.ngay, row.trangThai, row.hlvId]),
    ).toEqual([
      ['2027-01-04', 'huy', s.hlvA.id],
      // The substitute keeps the lesson; its time still follows the timetable.
      ['2027-01-11', 'du_kien', 'substitute'],
    ]);
  },
);

test(
  'the classes with no main coach are listed for those who run the classes',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    await s.q
      .updateTable('eduLop')
      .set({ hlvId: null })
      .where('id', '=', s.ids.lopB)
      .execute();
    const response = await post(s.admin, '/lop/chuaCoHlv', {});
    expect(response.status).toBe(200);
    expect(((await response.json()) as any).data.lop).toHaveLength(1);
    expect((await post(s.hlvA.session, '/lop/chuaCoHlv', {})).status).toBe(403);
    // A coach cannot hand lessons to somebody else, and nobody can name a coach the class does not have.
    const body = {
      lopId: s.ids.lopA,
      tuNgay: todayVn(),
      hlv: { cu: s.hlvA.id, moi: 'somebody' },
      apDung: true,
    };
    expect((await post(s.hlvA.session, '/lop/dongBoBuoi', body)).status).toBe(
      403,
    );
    expect((await post(s.admin, '/lop/dongBoBuoi', body)).status).toBe(400);
  },
);
