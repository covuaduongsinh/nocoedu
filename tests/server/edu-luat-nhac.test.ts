import { randomBytes } from 'node:crypto';

import { DEFAULT_ADMIN_CREDENTIALS } from '@nocobase/app-plugin-authentication/testing';
import { notificationServiceToken } from '@nocobase/app-plugin-notification/server';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { describe, expect, it } from 'vitest';

import { formatMoc, parseMoc } from '../../shared/edu-luat-nhac.js';
import { addDays } from '../../server/edu/luat-nhac.js';
import {
  ADMISSIONS_REMINDER_KIND,
  COMPLAINT_REMINDER_KIND,
  dispatchAdmissionsReminders,
  dispatchComplaintReminders,
  dispatchTuitionReminders,
} from '../../server/edu/reminders.js';
import { todayVn } from '../../server/edu/so-du.js';
import { createStandaloneServer } from '../../server/standalone.js';
import {
  adminSession,
  post,
  seedSchool,
  userWithRole,
} from '../helpers/edu.js';

// The reminder rules (D2-08). Every name and phone is made up.

const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: {
      secret: 'test-auth-secret-at-least-32-characters',
      trustedOrigins: ['http://localhost'],
    },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
    notification: {
      channels: {
        inbox: { type: 'in-app' },
        webPush: { type: 'web-push' },
      },
    },
    push: {
      contact: 'mailto:admin@covua.edu.vn',
      privateKey: randomBytes(32).toString('hex'),
    },
  },
});

describe('the days of a reminder', () => {
  it('reads a list: whole numbers of 0-30, no repeat, the largest first, at most five', () => {
    expect(parseMoc('0,1')).toEqual([1, 0]);
    expect(parseMoc('3, 3, 1,x,31,-2,0')).toEqual([3, 1, 0]);
    expect(parseMoc('')).toEqual([]);
    expect(parseMoc(null)).toEqual([]);
    expect(parseMoc('0,1,2,3,4,5,6')).toEqual([6, 5, 4, 3, 2]);
    expect(formatMoc([1, 0])).toBe('1,0');
  });

  it('adds days to a calendar day', () => {
    expect(addDays('2026-12-07', 1)).toBe('2026-12-08');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-12-07', 0)).toBe('2026-12-07');
  });
});

const data = async <T>(response: Response): Promise<T> =>
  ((await response.json()) as { data: T }).data;

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'ln-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'ln-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'ln-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'ln-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  return { admin, hlvA, managerA, keToan, ids };
}

test('only the administrator reads or changes the rules', async ({
  testApp,
  connection,
  request,
}) => {
  const { admin, hlvA, managerA, keToan } = await setup(testApp, connection);
  const save = {
    loai: 'tuyen_sinh',
    batDat: true,
    mocNgay: [1, 0],
    nguoiNhan: ['edu_quan_tri'],
  };
  expect((await post(admin, '/luatNhac/danhSach', {})).status).toBe(200);
  for (const who of [hlvA.session, managerA.session, keToan.session]) {
    expect((await post(who, '/luatNhac/danhSach', {})).status).toBe(403);
    expect((await post(who, '/luatNhac/luu', save)).status).toBe(403);
    expect(
      (await post(who, '/luatNhac/xemTruoc', { loai: 'tuyen_sinh' })).status,
    ).toBe(403);
  }
  const anonymous = await request('/luatNhac/danhSach', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
    },
    body: '{}',
  });
  expect(anonymous.status).toBe(401);
});

test('with no row each kind is on, on the day itself, for the people it always told', async ({
  testApp,
  connection,
}) => {
  const { admin } = await setup(testApp, connection);
  const list = await data<{
    rows: {
      loai: string;
      batDat: boolean;
      mocNgay: number[];
      macDinh: boolean;
      coMoc: boolean;
      nguoiNhan: string[];
    }[];
  }>(await post(admin, '/luatNhac/danhSach', {}));
  expect(list.rows.map((row) => row.loai)).toEqual([
    'tuyen_sinh',
    'hoc_phi',
    'sinh_nhat',
    'phan_anh',
    'diem_danh_quen',
    'tin_thu_hai',
  ]);
  for (const row of list.rows) {
    // The evening message to coaches starts off (V-08).
    expect(row.batDat).toBe(
      row.loai !== 'diem_danh_quen' && row.loai !== 'tin_thu_hai',
    );
    expect(row.mocNgay).toEqual([0]);
    expect(row.macDinh).toBe(true);
  }
  expect(list.rows[0]?.coMoc).toBe(true);
  expect(list.rows[1]?.coMoc).toBe(false);
  expect(list.rows[1]?.nguoiNhan).toEqual(['edu_quan_tri', 'edu_ke_toan']);
});

test('saving checks the rule and keeps one row per kind', async ({
  testApp,
  connection,
}) => {
  const { admin } = await setup(testApp, connection);
  const body = (patch: object) => ({
    loai: 'tuyen_sinh',
    batDat: true,
    mocNgay: [1, 0],
    nguoiNhan: ['edu_quan_tri'],
    ...patch,
  });
  // A day beyond 30, more than five days, nobody to tell, an unknown kind or recipient: refused.
  expect(
    (await post(admin, '/luatNhac/luu', body({ mocNgay: [31] }))).status,
  ).toBe(400);
  expect(
    (await post(admin, '/luatNhac/luu', body({ mocNgay: [5, 4, 3, 2, 1, 0] })))
      .status,
  ).toBe(400);
  expect(
    (await post(admin, '/luatNhac/luu', body({ nguoiNhan: [] }))).status,
  ).toBe(400);
  expect(
    (await post(admin, '/luatNhac/luu', body({ loai: 'khac' }))).status,
  ).toBe(400);
  expect(
    (await post(admin, '/luatNhac/luu', body({ nguoiNhan: ['root'] }))).status,
  ).toBe(400);
  // Tuition has no due day: days other than 0 make no sense.
  expect(
    (
      await post(
        admin,
        '/luatNhac/luu',
        body({ loai: 'hoc_phi', mocNgay: [1, 0] }),
      )
    ).status,
  ).toBe(400);

  const first = await post(admin, '/luatNhac/luu', body({}));
  expect(first.status).toBe(200);
  expect(
    await data<{ mocNgay: number[]; macDinh: boolean }>(first),
  ).toMatchObject({ mocNgay: [1, 0], macDinh: false });
  // Saving again changes the row, it never adds one.
  await post(admin, '/luatNhac/luu', body({ mocNgay: [2, 0] }));
  const rows = await connection.query
    .selectFrom('eduLuatNhac')
    .select(['loai', 'mocNgay', 'capNhatBoiId'])
    .execute();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ loai: 'tuyen_sinh', mocNgay: '2,0' });
  expect(rows[0]?.capNhatBoiId).toBeTruthy();
});

test('the preview counts what a rule would send and names nobody', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  // The preview counts on the real day of the club.
  const today = todayVn();
  for (const [name, due] of [
    ['Phụ huynh Xem Trước 1', today],
    ['Phụ huynh Xem Trước 2', addDays(today, 1)],
  ] as const) {
    await connection.query
      .insertInto('eduLienHe')
      .values({
        hoTen: name,
        soDienThoai: '0907776655',
        coSoId: ids.coSoA,
        kenh: 'facebook',
        trangThai: 'moi',
        ngayNhac: due,
        ngayTao: '2026-12-01',
      })
      .execute();
  }
  const response = await post(admin, '/luatNhac/xemTruoc', {
    loai: 'tuyen_sinh',
    mocNgay: [1, 0],
  });
  expect(response.status).toBe(200);
  const text = JSON.stringify(await response.clone().json());
  expect(text).not.toContain('Phụ huynh Xem Trước');
  expect(text).not.toContain('0907776655');
  const preview = await data<{
    slots: { moc: number; branches: { count: number }[] }[];
  }>(response);
  expect(preview.slots.map((slot) => slot.moc)).toEqual([1, 0]);
  const countOn = (moc: number) =>
    preview.slots
      .find((slot) => slot.moc === moc)
      ?.branches.reduce((sum, branch) => sum + branch.count, 0) ?? 0;
  expect(countOn(0)).toBe(1);
  expect(countOn(1)).toBe(1);
});

test('no rule sends as it always did; days send once each; a switch-off sends nothing', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, ids } = await setup(testApp, connection);
  const notifications = testApp.application.container.resolve(
    notificationServiceToken,
  );
  const database = testApp.application.container.resolve(databaseManagerToken);
  const today = '2026-12-07';
  // One contact due today and one due tomorrow, in the branch of the manager.
  for (const due of [today, addDays(today, 1)]) {
    await connection.query
      .insertInto('eduLienHe')
      .values({
        hoTen: 'Phụ huynh Nhắc Hạn',
        soDienThoai: '0905554433',
        coSoId: ids.coSoA,
        kenh: 'facebook',
        trangThai: 'dang_cham_soc',
        ngayNhac: due,
        ngayTao: '2026-12-01',
      })
      .execute();
  }
  const itemsOf = async () =>
    (
      await connection.query
        .selectFrom('notificationInAppItems')
        .select(['title', 'body', 'kind'])
        .where('userId', '=', managerA.id)
        .where('kind', '=', ADMISSIONS_REMINDER_KIND)
        .execute()
    ).length;

  // 1. No rule: only what is due today, one notification, the key the reminder always had.
  const plain = await dispatchAdmissionsReminders(database, notifications, {
    today,
    occurrenceId: 'occ-1',
  });
  expect(plain.totalRecords).toBe(1);
  await expect.poll(itemsOf).toBe(1);

  // 2. Days [1, 0]: the day before and the day itself, so two notifications; the day itself repeats the first key.
  await post(admin, '/luatNhac/luu', {
    loai: 'tuyen_sinh',
    batDat: true,
    mocNgay: [1, 0],
    nguoiNhan: ['edu_quan_tri'],
  });
  const both = await dispatchAdmissionsReminders(database, notifications, {
    today,
    occurrenceId: 'occ-1',
  });
  expect(both.totalRecords).toBe(2);
  expect(both.notificationsSent).toBe(2);
  await expect.poll(itemsOf).toBe(2);
  // Running it again with the same occurrence adds nothing.
  await dispatchAdmissionsReminders(database, notifications, {
    today,
    occurrenceId: 'occ-1',
  });
  await expect.poll(itemsOf).toBe(2);
  // The text carries counts, never a name or a phone.
  const shown = JSON.stringify(
    await connection.query
      .selectFrom('notificationInAppItems')
      .select(['title', 'body'])
      .where('userId', '=', managerA.id)
      .execute(),
  );
  expect(shown).not.toContain('Phụ huynh Nhắc Hạn');
  expect(shown).not.toContain('0905554433');

  // 3. Switched off: nothing is sent, for admissions and for tuition.
  await post(admin, '/luatNhac/luu', {
    loai: 'tuyen_sinh',
    batDat: false,
    mocNgay: [1, 0],
    nguoiNhan: ['edu_quan_tri'],
  });
  await post(admin, '/luatNhac/luu', {
    loai: 'hoc_phi',
    batDat: false,
    mocNgay: [0],
    nguoiNhan: ['edu_quan_tri', 'edu_ke_toan'],
  });
  const off = await dispatchAdmissionsReminders(database, notifications, {
    today,
    occurrenceId: 'occ-2',
  });
  expect(off).toEqual({
    notificationsSent: 0,
    branchesNotified: 0,
    totalRecords: 0,
  });
  await connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: -1, trangThai: 'dang_hoc' })
    .where('coSoId', '=', ids.coSoA)
    .execute();
  const tuition = await dispatchTuitionReminders(database, notifications, {
    today,
    occurrenceId: 'occ-2',
  });
  expect(tuition.notificationsSent).toBe(0);
  await expect.poll(itemsOf).toBe(2);
});

test('the recipients of a rule decide who is told besides the branch managers', async ({
  testApp,
  connection,
}) => {
  const { admin, keToan, ids } = await setup(testApp, connection);
  const notifications = testApp.application.container.resolve(
    notificationServiceToken,
  );
  const database = testApp.application.container.resolve(databaseManagerToken);
  await connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: -1, trangThai: 'dang_hoc' })
    .where('coSoId', '=', ids.coSoA)
    .execute();
  // Tuition goes to the accountant by default; leave the accountant out and they hear nothing.
  await post(admin, '/luatNhac/luu', {
    loai: 'hoc_phi',
    batDat: true,
    mocNgay: [0],
    nguoiNhan: ['edu_quan_tri'],
  });
  await dispatchTuitionReminders(database, notifications, {
    today: '2026-12-07',
    occurrenceId: 'occ-3',
  });
  const keToanItems = await connection.query
    .selectFrom('notificationInAppItems')
    .select('id')
    .where('userId', '=', keToan.id)
    .execute();
  expect(keToanItems).toHaveLength(0);
});

test('an overdue complaint reminds the managers of its branch once a day, with a count only', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, ids } = await setup(testApp, connection);
  const notifications = testApp.application.container.resolve(
    notificationServiceToken,
  );
  const database = testApp.application.container.resolve(databaseManagerToken);
  const student = await connection.query
    .selectFrom('eduHocVien')
    .select('id')
    .where('coSoId', '=', ids.coSoA)
    .executeTakeFirstOrThrow();
  const created = await post(managerA.session, '/phanAnh/tao', {
    coSoId: ids.coSoA,
    hocVienId: Number(student.id),
    kenh: 'goi',
    noiDung: 'Nội dung phản ánh bịa để thử.',
    mucDo: 'trung_binh',
  });
  expect(created.status).toBe(201);

  // The list narrows to one student: this is what the label on the student file asks.
  const totalOf = async (hocVienId: number) =>
    (
      await data<{ total: number }>(
        await post(managerA.session, '/phanAnh/danhSach', {
          trangThai: 'mo',
          hocVienId,
        }),
      )
    ).total;
  expect(await totalOf(Number(student.id))).toBe(1);
  expect(await totalOf(Number(student.id) + 100_000)).toBe(0);

  // Still inside its deadline: nothing to say.
  const early = await dispatchComplaintReminders(database, notifications);
  expect(early.totalRecords).toBe(0);

  const later = new Date(Date.now() + 30 * 24 * 3_600_000);
  const preview = await post(admin, '/luatNhac/xemTruoc', { loai: 'phan_anh' });
  expect(preview.status).toBe(200);

  const first = await dispatchComplaintReminders(database, notifications, {
    now: later,
  });
  expect(first.totalRecords).toBe(1);
  const items = () =>
    connection.query
      .selectFrom('notificationInAppItems')
      .select(['title', 'body'])
      .where('userId', '=', managerA.id)
      .where('kind', '=', COMPLAINT_REMINDER_KIND)
      .execute();
  await expect.poll(async () => (await items()).length).toBe(1);
  expect(JSON.stringify(await items())).not.toContain('Nội dung phản ánh bịa');
  // The same day again adds nothing.
  await dispatchComplaintReminders(database, notifications, { now: later });
  await expect.poll(async () => (await items()).length).toBe(1);

  // Switched off: nothing.
  await post(admin, '/luatNhac/luu', {
    loai: 'phan_anh',
    batDat: false,
    mocNgay: [0],
    nguoiNhan: ['edu_quan_tri'],
  });
  const off = await dispatchComplaintReminders(database, notifications, {
    now: later,
  });
  expect(off.notificationsSent).toBe(0);
});
