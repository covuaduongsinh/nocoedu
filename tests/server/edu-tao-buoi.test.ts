import { databaseManagerToken } from '@nocobase/db';
import { expect } from 'vitest';

import { weekdayOf } from '../../server/edu/so-du.js';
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
