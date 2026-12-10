import { randomBytes } from 'node:crypto';

import { DEFAULT_ADMIN_CREDENTIALS } from '@nocobase/app-plugin-authentication/testing';
import { notificationServiceToken } from '@nocobase/app-plugin-notification/server';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { describe, expect, it } from 'vitest';

import {
  BIRTHDAY_REMINDER_KIND,
  dispatchBirthdayReminders,
} from '../../server/edu/reminders.js';
import {
  birthdayIn,
  callName,
  findBirthdays,
  nextBirthday,
} from '../../server/edu/sinh-nhat.js';
import { createStandaloneServer } from '../../server/standalone.js';
import {
  adminSession,
  post,
  seedSchool,
  userWithRole,
} from '../helpers/edu.js';

// D2-11: birthdays of the students. Every name and date is made up.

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

describe('the day a birthday is celebrated', () => {
  it('moves 29 February to the 28th in other years', () => {
    expect(birthdayIn('2016-02-29', 2027)).toBe('2027-02-28');
    expect(birthdayIn('2016-02-29', 2028)).toBe('2028-02-29');
    expect(birthdayIn('không rõ', 2027)).toBeNull();
  });

  it('looks into the next year once this year has passed', () => {
    expect(nextBirthday('2016-01-02', '2026-12-30')).toBe('2027-01-02');
    expect(nextBirthday('2016-12-30', '2026-12-30')).toBe('2026-12-30');
  });

  it('calls a child by the last word of the name', () => {
    expect(callName('  Nguyễn Văn  An ')).toBe('An');
  });
});

test('the coming week lists studying students only, each branch to its own manager, with no birth year', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'sn-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'sn-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'sn-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as unknown as { query: any }).query;
  const database = testApp.application.container.resolve(databaseManagerToken);
  const born = (id: number, ngaySinh: string) =>
    q
      .updateTable('eduHocVien')
      .set({ ngaySinh })
      .where('id', '=', id)
      .execute();
  await born(ids.hocVienA, '2016-01-02');
  await born(ids.hocVienB, '2015-12-30');
  // A student who stopped, born on the same day: never listed.
  await q
    .insertInto('eduHocVien')
    .values({
      ma: 'HS-NGHI',
      hoTen: 'Học viên Đã Nghỉ',
      namSinh: 2016,
      ngaySinh: '2016-12-30',
      levelKey: 'tot',
      levelOrder: 1,
      coSoId: ids.coSoA,
      trangThai: 'da_nghi',
    })
    .execute();

  const week = await findBirthdays(database, '2026-12-30', 7);
  expect(week.map((item) => [item.hocVienId, item.ngay])).toEqual([
    [ids.hocVienB, '2026-12-30'],
    [ids.hocVienA, '2027-01-02'],
  ]);
  expect(await findBirthdays(database, '2027-01-03', 7)).toEqual([]);

  const notifications = testApp.application.container.resolve(
    notificationServiceToken,
  );
  const itemsOf = async () =>
    await q
      .selectFrom('notificationInAppItems')
      .select(['title', 'body'])
      .where('userId', '=', managerA.id)
      .where('kind', '=', BIRTHDAY_REMINDER_KIND)
      .execute();
  const today = '2027-01-02';
  const sent = await dispatchBirthdayReminders(database, notifications, {
    today,
  });
  expect(sent.totalRecords).toBe(1);
  await expect.poll(async () => (await itemsOf()).length).toBe(1);
  const [item] = await itemsOf();
  expect(`${item.title} ${item.body}`).toContain('A (Lớp Mẫu A1)');
  expect(`${item.title} ${item.body}`).not.toContain('2016');
  expect(`${item.title} ${item.body}`).not.toContain('Học viên Mẫu');
  // A second run the same day sends nothing new.
  await dispatchBirthdayReminders(database, notifications, { today });
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(await itemsOf()).toHaveLength(1);
  // The manager of branch A hears nothing of branch B.
  await dispatchBirthdayReminders(database, notifications, {
    today: '2026-12-30',
  });
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(await itemsOf()).toHaveLength(1);

  expect((await post(hlvA.session, '/hocVien/sinhNhat', {})).status).toBe(403);
  const mine = await post(managerA.session, '/hocVien/sinhNhat', {});
  expect(mine.status).toBe(200);
  const body = await mine.text();
  expect(body).not.toContain('2016-01-02');
  expect(body).not.toContain('Học viên Mẫu B');
  const preview = await post(admin, '/luatNhac/xemTruoc', {
    loai: 'sinh_nhat',
  });
  expect(preview.status).toBe(200);
  expect(await preview.text()).not.toContain('Học viên Mẫu');
});
