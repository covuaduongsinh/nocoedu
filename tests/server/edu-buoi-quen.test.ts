import { databaseManagerToken } from '@nocobase/db';
import { describe, expect, it } from 'vitest';

import { isForgotten } from '../../server/edu/buoi-quen.js';
import { dispatchForgottenAttendanceReminders } from '../../server/edu/reminders.js';
import { addDays, todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

/**
 * Sessions nobody took (V-08): a session is forgotten once it ended 120 minutes ago, the oldest comes first, the total
 * is never cut, and a coach sees only their own. Made-up names only.
 */
const data = async (response: Response) =>
  ((await response.json()) as { data: any }).data;

describe('a forgotten session', () => {
  const session = {
    ngay: '2027-01-10',
    gioBatDau: '17:30',
    gioKetThuc: '19:00',
  };
  const at = (time: string) => new Date(`2027-01-10T${time}:00+07:00`);

  it('is not one half an hour after it ended', () => {
    expect(isForgotten(session, at('19:30'))).toBe(false);
  });

  it('is one 120 minutes after it ended, in Vietnam time', () => {
    expect(isForgotten(session, at('20:59'))).toBe(false);
    expect(isForgotten(session, at('21:00'))).toBe(true);
  });

  it('counts from the start when no end is written, and from midnight when neither is', () => {
    expect(isForgotten({ ...session, gioKetThuc: null }, at('19:30'))).toBe(
      true,
    );
    expect(isForgotten({ ngay: '2027-01-10' }, at('23:59'))).toBe(false);
    expect(
      isForgotten(
        { ngay: '2027-01-10' },
        new Date('2027-01-11T02:00:00+07:00'),
      ),
    ).toBe(true);
  });
});

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'bq-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'bq-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'bq-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  const today = todayVn();
  const add = async (
    lopId: number,
    offset: number,
    extra: Record<string, unknown> = {},
  ) => {
    const ngay = addDays(today, offset);
    await q
      .insertInto('eduBuoiHoc')
      .values({
        lopId,
        ngay,
        gioBatDau: '17:30',
        gioKetThuc: '19:00',
        ...extra,
      })
      .execute();
    const row = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .where('lopId', '=', lopId)
      .where('ngay', '=', ngay)
      .where('gioBatDau', '=', (extra.gioBatDau as string) ?? '17:30')
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  return { admin, hlvA, hlvB, ids, q, today, add };
}

test('the coach screen lists their own forgotten sessions, oldest first, with the true total', async ({
  testApp,
  connection,
}) => {
  const { hlvA, hlvB, ids, add } = await setup(testApp, connection);
  const old: number[] = [];
  for (let offset = -25; offset <= -1; offset += 1)
    old.push(await add(ids.lopA, offset));
  await add(ids.lopA, -30, { trangThai: 'da_diem_danh' });
  await add(ids.lopA, -31, { trangThai: 'huy' });
  const other = await add(ids.lopB, -3);

  const mine = await data(await post(hlvA.session, '/homNay/cuaToi', {}));
  expect(mine.quen.tong).toBe(25);
  expect(mine.quen.buoi).toHaveLength(20);
  expect(mine.quen.buoi.map((row: any) => row.id)).toEqual(old.slice(0, 20));

  const theirs = await data(await post(hlvB.session, '/homNay/cuaToi', {}));
  expect(theirs.quen.buoi.map((row: any) => row.id)).toEqual([other]);
});

test('the coach screen leaves holidays out and shows the next 14 days', async ({
  testApp,
  connection,
}) => {
  const { hlvA, ids, q, today, add } = await setup(testApp, connection);
  await add(ids.lopA, -2);
  await q
    .insertInto('eduNgayNghi')
    .values({
      coSoId: null,
      tuNgay: addDays(today, -2),
      denNgay: addDays(today, -2),
      lyDo: 'Nghỉ mẫu',
      trangThai: 'hieu_luc',
      nguoiTaoId: 'seed',
      taoLuc: new Date().toISOString().slice(0, 24),
    })
    .execute();
  const soon = await add(ids.lopA, 1);
  const last = await add(ids.lopA, 14);
  await add(ids.lopA, 15);
  await add(ids.lopB, 2);

  const mine = await data(await post(hlvA.session, '/homNay/cuaToi', {}));
  expect(mine.quen).toEqual({ tong: 0, buoi: [] });
  expect(mine.sapToi.map((row: any) => row.id)).toEqual([soon, last]);
});

test('the home page puts the oldest session first and counts all of them', async ({
  testApp,
  connection,
}) => {
  const { admin, ids, add } = await setup(testApp, connection);
  const added: number[] = [];
  for (let offset = -55; offset <= -1; offset += 1)
    added.push(await add(ids.lopA, offset));

  const summary = await data(await post(admin, '/trangChu/tomTat', {}));
  expect(summary.tongChuaDiemDanh).toBe(55);
  expect(summary.chuaDiemDanh).toHaveLength(50);
  expect(summary.chuaDiemDanh[0].id).toBe(added[0]);
});

test('the evening message is off until turned on, goes to each coach and carries a count only', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, ids, add } = await setup(testApp, connection);
  await add(ids.lopA, -1);
  await add(ids.lopA, -2);
  await add(ids.lopB, -1, { trangThai: 'huy' });
  const sent: { to: readonly string[]; data: unknown; key: unknown }[] = [];
  const notifications = {
    notify: async (_kind: string, input: any) => {
      sent.push({
        to: input.to,
        data: input.data,
        key: input.idempotencyKey,
      });
    },
  } as any;
  const database = testApp.application.container.resolve(databaseManagerToken);

  await dispatchForgottenAttendanceReminders(database, notifications);
  expect(sent).toEqual([]);

  const saved = await post(admin, '/luatNhac/luu', {
    loai: 'diem_danh_quen',
    batDat: true,
    nguoiNhan: [],
  });
  expect(saved.status).toBe(200);
  await dispatchForgottenAttendanceReminders(database, notifications);
  expect(sent.map(({ to, data }) => ({ to, data }))).toEqual([
    { to: [hlvA.id], data: { count: 2 } },
  ]);
  expect(String(sent[0]?.key)).toContain(hlvA.id);
  expect(sent.some(({ to }) => to.includes(hlvB.id))).toBe(false);
});
