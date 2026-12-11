import { databaseManagerToken } from '@nocobase/db';
import { expect, vi } from 'vitest';

import { dispatchWeeklySummary } from '../../server/edu/tin-thu-hai.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

/**
 * The Monday message (V-20): off until turned on, counts only. Made-up names only.
 */
test('sends the administrator counts only, once the rule is turned on', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const thay = await userWithRole(testApp, admin, 'tin-qt', 'edu_quan_tri');
  await seedSchool(connection, { managerA: 'nobody' });
  const database = testApp.application.container.resolve(databaseManagerToken);
  const notify = vi.fn();
  const send = () => dispatchWeeklySummary(database, { notify } as never);

  expect((await send()).notificationsSent).toBe(0);
  expect(notify).not.toHaveBeenCalled();

  const saved = await post(admin, '/luatNhac/luu', {
    loai: 'tin_thu_hai',
    batDat: true,
    mocNgay: [0],
    nguoiNhan: ['edu_quan_tri'],
  });
  expect(saved.status).toBe(200);
  const summary = await send();
  expect(summary.notificationsSent).toBe(1);
  expect(notify.mock.calls[0]?.[1]).toMatchObject({ to: [thay.id] });
  const sent = notify.mock.calls[0]?.[1] as { data: Record<string, unknown> };
  expect(Object.keys(sent.data).sort()).toEqual([
    'attending',
    'funds',
    'never',
    'paused',
    'stopped',
    'unmarked',
  ]);
  for (const value of Object.values(sent.data))
    expect(typeof value).toBe('number');
});
