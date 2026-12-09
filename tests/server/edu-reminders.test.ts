import { randomBytes } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import {
  notificationServiceToken,
  notificationTemplateRegistryToken,
} from '@nocobase/app-plugin-notification/server';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { expect } from 'vitest';

import {
  ADMISSIONS_REMINDER_KIND,
  TUITION_REMINDER_KIND,
  dispatchAdmissionsReminders,
  dispatchTuitionReminders,
} from '../../server/edu/reminders.js';
import { createStandaloneServer } from '../../server/standalone.js';
import { adminSession, seedSchool, userWithRole } from '../helpers/edu.js';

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

test('reminders register notification kinds, scope recipients by role and branch, and deduplicate by idempotency key', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'rem-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'rem-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'rem-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'rem-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  void signIn;

  const registry = testApp.application.container.resolve(
    notificationTemplateRegistryToken,
  );
  const admissionsKind = registry.get(ADMISSIONS_REMINDER_KIND);
  const tuitionKind = registry.get(TUITION_REMINDER_KIND);
  expect(admissionsKind).toBeDefined();
  expect(tuitionKind).toBeDefined();
  expect(admissionsKind?.policies).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ type: 'in-app', policy: 'required' }),
      expect.objectContaining({ type: 'web-push', policy: 'on' }),
    ]),
  );

  await connection.query
    .insertInto('eduLienHe')
    .values({
      hoTen: 'Phụ huynh Nhắc Việc',
      soDienThoai: '0901112233',
      coSoId: ids.coSoA,
      kenh: 'facebook',
      trangThai: 'dang_cham_soc',
      ngayNhac: '2026-12-07',
      ngayTao: '2026-12-01',
    })
    .execute();

  await connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: -1, trangThai: 'dang_hoc' })
    .where('coSoId', '=', ids.coSoA)
    .execute();

  const notifications = testApp.application.container.resolve(
    notificationServiceToken,
  );
  const database = testApp.application.container.resolve(databaseManagerToken);

  const admSummary = await dispatchAdmissionsReminders(
    database,
    notifications,
    { today: '2026-12-07', occurrenceId: 'occ-adm-1' },
  );
  expect(admSummary.branchesNotified).toBeGreaterThanOrEqual(1);
  expect(admSummary.totalRecords).toBe(1);

  const tuiSummary = await dispatchTuitionReminders(database, notifications, {
    today: '2026-12-07',
    occurrenceId: 'occ-tui-1',
  });
  expect(tuiSummary.branchesNotified).toBeGreaterThanOrEqual(1);
  expect(tuiSummary.totalRecords).toBeGreaterThanOrEqual(1);

  const q = connection.query;
  const itemsFor = async (userId: string) =>
    q
      .selectFrom('notificationInAppItems')
      .select(['id', 'title', 'kind', 'actionUrl'])
      .where('userId', '=', userId)
      .execute();

  await expect.poll(async () => (await itemsFor(managerA.id)).length).toBe(2);

  const qlItems = await itemsFor(managerA.id);
  const ktItems = await itemsFor(keToan.id);
  const hlvItems = await itemsFor(hlvA.id);

  // A notification shows on a locked phone: it carries counts, never a parent's or a student's name or code.
  const shown = await q
    .selectFrom('notificationInAppItems')
    .select(['title', 'body'])
    .where('userId', '=', managerA.id)
    .execute();
  const shownText = JSON.stringify(shown);
  expect(shownText).not.toContain('Phụ huynh Nhắc Việc');
  const students = await q
    .selectFrom('eduHocVien')
    .select(['hoTen', 'ma'])
    .execute();
  for (const student of students) {
    expect(shownText).not.toContain(String(student.hoTen));
    if (student.ma) expect(shownText).not.toContain(String(student.ma));
  }

  expect(qlItems.some((i) => i.kind === ADMISSIONS_REMINDER_KIND)).toBe(true);
  expect(qlItems.some((i) => i.kind === TUITION_REMINDER_KIND)).toBe(true);
  await expect
    .poll(async () =>
      (await itemsFor(keToan.id)).some((i) => i.kind === TUITION_REMINDER_KIND),
    )
    .toBe(true);
  expect(ktItems.some((i) => i.kind === ADMISSIONS_REMINDER_KIND)).toBe(false);
  expect(hlvItems).toHaveLength(0);

  // Repeating the same occurrenceId is deduplicated by notification idempotencyKey.
  await dispatchAdmissionsReminders(database, notifications, {
    today: '2026-12-07',
    occurrenceId: 'occ-adm-1',
  });
  const qlItemsAfterRepeat = await itemsFor(managerA.id);
  expect(
    qlItemsAfterRepeat.filter((i) => i.kind === ADMISSIONS_REMINDER_KIND),
  ).toHaveLength(1);
});
