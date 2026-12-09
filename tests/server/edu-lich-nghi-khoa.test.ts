import { afterEach, describe, expect, it } from 'vitest';

import {
  assertScheduleChangesOpen,
  scheduleChangesOpenFrom,
} from '../../server/edu/ngay-nghi.js';
import { adminSession, post, seedSchool, test } from '../helpers/edu.js';

const before = process.env.EDU_SCHEDULE_CHANGES_OPEN_FROM;
afterEach(() => {
  if (before === undefined) delete process.env.EDU_SCHEDULE_CHANGES_OPEN_FROM;
  else process.env.EDU_SCHEDULE_CHANGES_OPEN_FROM = before;
});

describe('the date postponing and holidays open on', () => {
  it('is 2027-01-01 (Vietnam time) unless it is moved', () => {
    delete process.env.EDU_SCHEDULE_CHANGES_OPEN_FROM;
    expect(scheduleChangesOpenFrom()).toBe('2027-01-01');
    expect(() => assertScheduleChangesOpen('2026-12-31')).toThrow(
      /open on 2027-01-01/u,
    );
    expect(() => assertScheduleChangesOpen('2027-01-01')).not.toThrow();
    process.env.EDU_SCHEDULE_CHANGES_OPEN_FROM = 'not a date';
    expect(scheduleChangesOpenFrom()).toBe('2027-01-01');
  });
});

test('before that day the three write routes answer 400 EDU_SCHEDULE_CHANGES_NOT_OPEN and write nothing', async ({
  testApp,
  connection,
}) => {
  await seedSchool(connection, { hlvA: 'x', hlvB: 'y', managerA: 'z' });
  const admin = await adminSession(testApp);
  process.env.EDU_SCHEDULE_CHANGES_OPEN_FROM = '2999-01-01';
  for (const [path, body] of [
    ['/buoiHoc/hoanHuy', { buoiHocId: 1, loai: 'hoan', lyDo: 'HLV ốm' }],
    [
      '/lichNghi/tao',
      {
        tuNgay: '2999-02-01',
        denNgay: '2999-02-02',
        lyDo: 'Tết',
        coSoId: null,
      },
    ],
    ['/lichNghi/huy', { id: 1 }],
  ] as const) {
    const response = await post(admin, path, body);
    expect(`${path} ${response.status}`).toBe(`${path} 400`);
    expect(await response.text()).toContain('EDU_SCHEDULE_CHANGES_NOT_OPEN');
  }
  expect(
    await connection.query.selectFrom('eduNgayNghi').select('id').execute(),
  ).toHaveLength(0);
});
