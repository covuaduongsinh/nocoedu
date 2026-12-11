import { databaseManagerToken } from '@nocobase/db';
import { describe, expect, it, vi } from 'vitest';

import {
  computeCareQueue,
  type QueueInput,
} from '../../server/edu/cham-soc-queue.js';
import {
  freezeCallDue,
  freezeToldDay,
  type FreezeTalk,
} from '../../server/edu/bao-luu-goi.js';
import { dispatchFreezeUntoldReminders } from '../../server/edu/reminders.js';
import { addDays, todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  idByMa,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// The calls of a freeze that is about to end (V-13). Every name and phone is made up.

/** 2026-03-10 10:00 in Vietnam. */
const NOW = new Date('2026-03-10T03:00:00Z');
const TODAY = '2026-03-10';
const inDays = (days: number) => addDays(TODAY, days);

const talk = (over: Partial<FreezeTalk> = {}): FreezeTalk => ({
  id: 1,
  ngay: TODAY,
  ketQua: 'lien_lac_duoc',
  loai: 'cham_soc',
  henLai: null,
  ...over,
});

const due = (daysLeft: number, talks: FreezeTalk[] = [], today = TODAY) =>
  freezeCallDue(inDays(daysLeft), talks, today);

describe('when a freeze asks for a call', () => {
  it('starts 14 days before the deadline and stops once the deadline passed', () => {
    expect(due(15)).toBe(false);
    expect(due(14)).toBe(true);
    expect(due(0)).toBe(true);
    // Past the deadline it is the other list, not this one.
    expect(due(-1)).toBe(false);
  });

  it('is back the next day after a call nobody answered', () => {
    const noAnswer = [talk({ ketQua: 'khong_nghe' })];
    expect(due(12, noAnswer)).toBe(false);
    expect(due(12, noAnswer, inDays(1))).toBe(true);
    expect(freezeToldDay(inDays(12), noAnswer)).toBeNull();
  });

  it('does not count a message nobody answered as telling the family', () => {
    const sent = [talk({ ketQua: 'da_nhan' })];
    expect(freezeToldDay(inDays(12), sent)).toBeNull();
    expect(due(12, sent, inDays(2))).toBe(false);
    expect(due(12, sent, inDays(3))).toBe(true);
  });

  it('closes the first call when the family was reached, and asks again 7 days before the deadline', () => {
    for (const ketQua of ['lien_lac_duoc', 'tu_choi']) {
      const reached = [talk({ ketQua })];
      expect(freezeToldDay(inDays(12), reached)).toBe(TODAY);
      expect(due(12, reached)).toBe(false);
      expect(due(12, reached, inDays(4))).toBe(false);
      // 7 days left.
      expect(due(12, reached, inDays(5))).toBe(true);
    }
  });

  it('stays closed when the family was reached inside the last 7 days', () => {
    const reached = [talk()];
    expect(due(6, reached)).toBe(false);
    expect(due(6, reached, inDays(6))).toBe(false);
  });

  it('waits until the day asked for, but never past the day before the deadline', () => {
    const later = [talk({ ketQua: 'hen_lai', henLai: inDays(3) })];
    expect(due(12, later, inDays(2))).toBe(false);
    expect(due(12, later, inDays(3))).toBe(true);
    const tooLate = [talk({ ketQua: 'hen_lai', henLai: inDays(40) })];
    expect(due(12, tooLate, inDays(10))).toBe(false);
    expect(due(12, tooLate, inDays(11))).toBe(true);
    expect(freezeToldDay(inDays(12), later)).toBeNull();
  });

  it('ignores talks from before the 14 days, and surveys', () => {
    expect(due(12, [talk({ ngay: inDays(-3) })])).toBe(true);
    expect(due(12, [talk({ loai: 'khao_sat' })])).toBe(true);
    expect(freezeToldDay(inDays(12), [talk({ loai: 'khao_sat' })])).toBeNull();
  });

  it('reads the newest talk of a day for how long to wait', () => {
    const talks = [
      talk({ id: 1, ketQua: 'khong_nghe' }),
      talk({ id: 2, ketQua: 'hen_lai', henLai: inDays(4) }),
    ];
    expect(due(12, talks, inDays(1))).toBe(false);
  });
});

describe('the freezes in the care queue', () => {
  const input = (over: Partial<QueueInput>): QueueInput => ({
    contacts: [],
    students: [
      { id: 1, coSoId: 1, trangThai: 'tam_nghi', soBuoiConLai: 0 },
      { id: 2, coSoId: 1, trangThai: 'tam_nghi', soBuoiConLai: 0 },
    ],
    talks: [],
    parentsOf: new Map(),
    absences: new Map(),
    firstDay: new Map(),
    leftDay: new Map(),
    told: new Set(),
    reviews: [],
    ...over,
  });
  const signals = (over: Partial<QueueInput>) =>
    computeCareQueue(input(over), NOW).map((i) => `${i.tinHieu}:${i.id}`);

  it('lists the one ending soon and, first, the one already past its deadline', () => {
    expect(
      signals({
        freezes: [
          { hocVienId: 1, hanCuoi: inDays(14), ngayHenQuayLai: null },
          { hocVienId: 2, hanCuoi: inDays(-1), ngayHenQuayLai: null },
        ],
      }),
    ).toEqual(['bao_luu_qua_han:2', 'bao_luu_sap_het:1']);
  });

  it('keeps an overdue one in the list whatever was said to the family', () => {
    expect(
      signals({
        freezes: [{ hocVienId: 2, hanCuoi: inDays(-3), ngayHenQuayLai: null }],
        talks: [
          {
            id: 1,
            lienHeId: null,
            phuHuynhId: null,
            hocVienId: 2,
            chieu: 'di',
            ngay: TODAY,
            henLai: null,
            ketQua: 'lien_lac_duoc',
            loai: 'cham_soc',
          },
        ],
      }),
    ).toEqual(['bao_luu_qua_han:2']);
  });

  it('reads a talk with the parent as a talk about the freeze', () => {
    expect(
      signals({
        freezes: [{ hocVienId: 1, hanCuoi: inDays(10), ngayHenQuayLai: null }],
        parentsOf: new Map([[1, [77]]]),
        talks: [
          {
            id: 1,
            lienHeId: null,
            phuHuynhId: 77,
            hocVienId: null,
            chieu: 'den',
            ngay: TODAY,
            henLai: null,
            ketQua: 'lien_lac_duoc',
            loai: 'cham_soc',
          },
        ],
      }),
    ).toEqual([]);
  });

  it('asks about a student who did not come back on the promised day', () => {
    const freezes = [
      { hocVienId: 1, hanCuoi: inDays(90), ngayHenQuayLai: inDays(-1) },
    ];
    expect(signals({ freezes })).toEqual(['bao_luu_hen_ve:1']);
    // The day itself has not passed yet.
    expect(
      signals({
        freezes: [{ ...freezes[0]!, ngayHenQuayLai: TODAY }],
      }),
    ).toEqual([]);
  });
});

const withKey = (
  who: Awaited<ReturnType<typeof adminSession>>,
  path: string,
  body: Record<string, unknown>,
) =>
  who.fetch(path, {
    method: 'POST',
    headers: {
      ...jsonHeaders(),
      'idempotency-key': `${Date.now()}.${crypto.randomUUID()}`,
    },
    body: JSON.stringify(body),
  });

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'blg-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'blg-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'blg-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  await connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: 6, trangThai: 'dang_hoc' })
    .where('id', '=', ids.hocVienA)
    .execute();
  await connection.query
    .insertInto('eduPhuHuynh')
    .values({
      ma: 'PH-BLG',
      hoTen: 'Phụ huynh Mẫu 01',
      soDienThoai: '0900000001',
    })
    .execute();
  const phuHuynhId = await idByMa(connection, 'eduPhuHuynh', 'PH-BLG');
  await connection.query
    .insertInto('eduHocVienPhuHuynh')
    .values({ hocVienId: ids.hocVienA, phuHuynhId, quanHe: 'me' })
    .execute();
  const made = await withKey(admin, '/baoLuu/tao', {
    hocVienId: ids.hocVienA,
    hanCuoi: addDays(todayVn(), 10),
    lyDo: 'lich_hoc',
  });
  expect(made.status).toBe(201);
  const freezeId = ((await made.json()) as { data: { id: number } }).data.id;
  return { admin, hlvA, managerA, ids, freezeId, phuHuynhId };
}

type Queue = {
  data: { muc: { tinHieu: string; id: number; soDienThoai: string | null }[] };
};
const freezeItems = async (
  who: Awaited<ReturnType<typeof adminSession>>,
): Promise<string[]> =>
  ((await (await post(who, '/chamSoc/homNay', {})).json()) as Queue).data.muc
    .filter((item) => item.tinHieu.startsWith('bao_luu'))
    .map((item) => `${item.tinHieu}:${item.id}`);

const balance = async (
  connection: Parameters<typeof seedSchool>[0],
  id: number,
) =>
  Number(
    (
      await connection.query
        .selectFrom('eduHocVien')
        .select('soBuoiConLai')
        .where('id', '=', id)
        .executeTakeFirstOrThrow()
    ).soBuoiConLai,
  );

test('a freeze ending in 10 days is a call in the queue until the family is reached, and no session moves', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, ids, phuHuynhId } = await setup(testApp, connection);
  const expected = [`bao_luu_sap_het:${ids.hocVienA}`];
  expect(await freezeItems(admin)).toEqual(expected);
  expect(await freezeItems(managerA.session)).toEqual(expected);
  const before = await balance(connection, ids.hocVienA);

  const log = (ketQua: string) =>
    post(admin, '/tuongTac/ghi', {
      phuHuynhId: phuHuynhId,
      kenh: 'zalo',
      ketQua,
    });
  const listed = async () =>
    (
      (await (await post(admin, '/baoLuu/danhSach', {})).json()) as {
        data: { rows: { daBaoNgay: string | null }[] };
      }
    ).data.rows[0]!.daBaoNgay;

  expect((await log('da_nhan')).status).toBe(201);
  expect(await listed()).toBeNull();

  expect((await log('lien_lac_duoc')).status).toBe(201);
  expect(await listed()).toBe(todayVn());
  expect(await freezeItems(admin)).toEqual([]);
  expect(await balance(connection, ids.hocVienA)).toBe(before);
});

test('the day the family says the student comes back is optional, kept inside the freeze and never moves the deadline', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, freezeId } = await setup(testApp, connection);
  const set = (
    who: Awaited<ReturnType<typeof adminSession>>,
    ngayHenQuayLai: string | null,
  ) => withKey(who, '/baoLuu/henQuayLai', { id: freezeId, ngayHenQuayLai });
  const row = () =>
    connection.query
      .selectFrom('eduBaoLuu')
      .select(['ngayHenQuayLai', 'hanCuoi'])
      .where('id', '=', freezeId)
      .executeTakeFirstOrThrow();
  const deadline = (await row()).hanCuoi;

  expect((await set(hlvA.session, addDays(todayVn(), 3))).status).toBe(403);
  expect((await set(admin, addDays(todayVn(), 30))).status).toBe(400);
  expect((await set(admin, addDays(todayVn(), -1))).status).toBe(400);
  expect((await set(admin, addDays(todayVn(), 3))).status).toBe(200);
  expect(await row()).toMatchObject({
    ngayHenQuayLai: addDays(todayVn(), 3),
    hanCuoi: deadline,
  });
  expect((await set(admin, null)).status).toBe(200);
  expect((await row()).ngayHenQuayLai).toBeNull();
});

test('three days before the deadline the administrator is reminded of a family nobody told, with counts only', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, phuHuynhId } = await setup(testApp, connection);
  const database = testApp.application.container.resolve(databaseManagerToken);
  const notify = vi.fn(async () => undefined);
  const run = (today: string) =>
    dispatchFreezeUntoldReminders(database, { notify } as never, { today });
  const deadline = addDays(todayVn(), 10);

  expect((await run(addDays(deadline, -4))).notificationsSent).toBe(0);
  expect((await run(addDays(deadline, -3))).notificationsSent).toBe(1);
  const [kind, message] = notify.mock.calls[0] as unknown as [
    string,
    { to: string[]; data: Record<string, unknown> },
  ];
  expect(kind).toBe('edu.freeze-untold');
  // The administrator, not the branch manager.
  expect(message.to).not.toContain(managerA.id);
  expect(message.to.length).toBeGreaterThan(0);
  expect(message.data).toMatchObject({ count: 1 });
  expect(JSON.stringify(message)).not.toContain('Học viên Mẫu');

  await post(admin, '/tuongTac/ghi', {
    phuHuynhId: phuHuynhId,
    kenh: 'goi',
    ketQua: 'lien_lac_duoc',
  });
  expect((await run(addDays(deadline, -3))).notificationsSent).toBe(0);
});
