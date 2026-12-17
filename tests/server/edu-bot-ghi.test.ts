import { DEFAULT_ADMIN_CREDENTIALS } from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

import { botDayKey } from '../../server/edu/bot-tools.js';
import {
  TASK_ASSIGNED_KIND,
  TASK_DONE_KIND,
} from '../../server/edu/reminders.js';
import { todayVn } from '../../server/edu/so-du.js';
import { createStandaloneServer } from '../../server/standalone.js';
import { botTool, botWithKey, mcp, unassign } from '../helpers/edu-bot.js';
import {
  adminSession,
  post,
  seedSchool,
  userWithRole,
} from '../helpers/edu.js';

// The writing tools of the AI assistant account (PLAN-DSC-EDU-MAUSBOT-17, step 3). Every name is made up. The concurrent
// cases mean little on SQLite alone: this file belongs in the PostgreSQL job of `ds-check.yml`.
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
    notification: { channels: { inbox: { type: 'in-app' } } },
  },
});

const day = (days: number): string =>
  todayVn(new Date(Date.now() + days * 86_400_000));
const operationKey = () => `${Date.now()}.${crypto.randomUUID()}`;

async function assignWrite(
  admin: Awaited<ReturnType<typeof adminSession>>,
  userId: string,
) {
  const res = await post(
    admin,
    '/authorization/permissionSets/edu_bot_ghi/assignments',
    { subject: { type: 'user', id: userId } },
  );
  expect(res.status).toBe(201);
}

test('a Vietnam day has its own counter of assistant tasks', () => {
  expect(botDayKey(new Date('2026-12-31T16:59:59Z'))).toBe('BOT-20261231');
  expect(botDayKey(new Date('2026-12-31T17:00:00Z'))).toBe('BOT-20270101');
});

test('the assistant makes and closes tasks only within its rules, and only while the write set is held', async ({
  testApp,
  connection,
  request,
}) => {
  const admin = await adminSession(testApp);
  const bot = await botWithKey(testApp, admin);
  const manager = await userWithRole(
    testApp,
    admin,
    'quan-ly',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: 'a',
    hlvB: 'b',
    managerA: manager.id,
  });
  const q = connection.query;
  const make = (args: Record<string, unknown> = {}) =>
    botTool(request, bot.secret, 'edu_bot_tao_viec', {
      noiDung: 'Nội dung riêng của việc',
      nguoiNhanId: manager.id,
      idempotencyKey: operationKey(),
      ...args,
    });
  const close = (id: unknown, args: Record<string, unknown> = {}) =>
    botTool(request, bot.secret, 'edu_bot_xong_viec', {
      id,
      ketQua: 'Kết quả riêng của việc',
      idempotencyKey: operationKey(),
      ...args,
    });
  const rows = () => q.selectFrom('eduViec').selectAll().execute();
  const row = (id: unknown) =>
    q
      .selectFrom('eduViec')
      .selectAll()
      .where('id', '=', Number(id))
      .executeTakeFirstOrThrow();
  const told = async (userId: string, kind: string) =>
    q
      .selectFrom('notificationInAppItems')
      .select(['title', 'body'])
      .where('userId', '=', userId)
      .where('kind', '=', kind)
      .execute();

  // Without the write set the same key writes nothing.
  expect(await make()).toMatchObject({ ok: false, code: 'PERMISSION_DENIED' });
  expect(await close(1)).toMatchObject({
    ok: false,
    code: 'PERMISSION_DENIED',
  });
  expect(await rows()).toHaveLength(0);
  await assignWrite(admin, bot.id);

  // Every rule of making a task.
  for (const [args, code] of [
    [{ nguoiNhanId: bot.id }, 'EDU_TASK_ASSIGNEE_UNKNOWN'],
    [{ nguoiNhanId: 'nobody' }, 'EDU_TASK_ASSIGNEE_UNKNOWN'],
    [{ hanXuLy: day(-1) }, 'EDU_TASK_DEADLINE_PAST'],
    [{ hanXuLy: '2027-02-30' }, 'INVALID_INPUT'],
    [{ noiDung: ' ' }, 'INVALID_INPUT'],
    [{ truongLa: 1 }, 'INVALID_INPUT'],
    [{ noiDung: 'a'.repeat(501) }, 'INVALID_INPUT'],
    [{ coSoId: 9999 }, 'EDU_BRANCH_NOT_FOUND'],
    [{ idempotencyKey: 'khong-dung-dang' }, 'INVALID_OPERATION_KEY'],
  ] as const) {
    expect({ args, answer: await make(args) }).toMatchObject({
      answer: { ok: false, code },
    });
  }
  expect(await rows()).toHaveLength(0);

  const key = operationKey();
  const first = await make({
    idempotencyKey: key,
    coSoId: ids.coSoA,
    hanXuLy: day(0),
  });
  expect(first).toMatchObject({ ok: true, replayed: false });
  expect(await row(first.id)).toMatchObject({
    nguoiTaoId: bot.id,
    nguoiDuocGiaoId: manager.id,
    trangThai: 'mo',
    hanXuLy: day(0),
    ngayTao: day(0),
  });
  expect(
    await make({ idempotencyKey: key, coSoId: ids.coSoA, hanXuLy: day(0) }),
  ).toEqual({ ok: true, id: first.id, replayed: true });
  expect(
    await make({ idempotencyKey: key, noiDung: 'Nội dung khác' }),
  ).toMatchObject({ ok: false, code: 'OPERATION_CONFLICT' });
  expect(await rows()).toHaveLength(1);
  await expect
    .poll(async () => (await told(manager.id, TASK_ASSIGNED_KIND)).length)
    .toBe(1);

  // The same key sent twice at once writes one row.
  const twin = operationKey();
  const both = await Promise.all([
    make({ idempotencyKey: twin }),
    make({ idempotencyKey: twin }),
  ]);
  expect(both.map((answer) => answer.ok)).toEqual([true, true]);
  expect(both[0]?.id).toBe(both[1]?.id);
  expect(both.map((answer) => answer.replayed).sort()).toEqual([false, true]);
  expect(await rows()).toHaveLength(2);

  // Closing: only a task given to the assistant, even one it made itself for somebody else.
  expect(await close(first.id)).toMatchObject({
    ok: false,
    code: 'EDU_TASK_NOT_FOUND',
  });
  expect(await close(999_999)).toMatchObject({
    ok: false,
    code: 'EDU_TASK_NOT_FOUND',
  });
  const forBot = async () => {
    const made = await post(admin, '/viec/tao', {
      noiDung: 'Việc giao cho trợ lý',
      nguoiDuocGiaoId: bot.id,
    });
    expect(made.status).toBe(201);
    return ((await made.json()) as { data: { id: number } }).data.id;
  };
  const task = await forBot();
  expect((await close(task, { ketQua: 'a'.repeat(201) })).code).toBe(
    'INVALID_INPUT',
  );
  const closeKey = operationKey();
  expect(await close(task, { idempotencyKey: closeKey })).toEqual({
    ok: true,
    id: task,
    replayed: false,
  });
  expect(await row(task)).toMatchObject({
    trangThai: 'xong',
    ngayXong: day(0),
    nguoiXongId: bot.id,
    lyDoXong: 'Kết quả riêng của việc',
  });
  expect(await close(task, { idempotencyKey: closeKey })).toEqual({
    ok: true,
    id: task,
    replayed: true,
  });
  expect(await close(task)).toMatchObject({
    ok: false,
    code: 'EDU_TASK_ALREADY_DONE',
  });
  const creator = (await q
    .selectFrom('eduViec')
    .select('nguoiTaoId')
    .where('id', '=', task)
    .executeTakeFirstOrThrow()) as { nguoiTaoId: string };
  await expect
    .poll(async () => (await told(creator.nguoiTaoId, TASK_DONE_KIND)).length)
    .toBe(1);
  expect(
    JSON.stringify(await told(creator.nguoiTaoId, TASK_DONE_KIND)),
  ).not.toMatch(/riêng|trợ lý/u);

  // Two different requests closing the same task at once: one wins.
  const raced = await forBot();
  const race = await Promise.all([close(raced), close(raced)]);
  expect(race.map((answer) => answer.ok).sort()).toEqual([false, true]);
  expect(race.find((answer) => !answer.ok)?.code).toBe('EDU_TASK_ALREADY_DONE');

  // Reopened and closed again: the giver is told both times.
  const reTask = await forBot();
  const giver = (await q
    .selectFrom('eduViec')
    .select('nguoiTaoId')
    .where('id', '=', reTask)
    .executeTakeFirstOrThrow()) as { nguoiTaoId: string };
  const doneBefore = (await told(giver.nguoiTaoId, TASK_DONE_KIND)).length;
  expect((await close(reTask)).ok).toBe(true);
  const reopened = await post(admin, '/viec/moLai', { id: reTask });
  expect(reopened.status).toBeLessThan(300);
  expect((await close(reTask)).ok).toBe(true);
  await expect
    .poll(async () => (await told(giver.nguoiTaoId, TASK_DONE_KIND)).length)
    .toBe(doneBefore + 2);

  // 30 a day: the 30th is made, the 31st is not, also when both arrive together. A retry is not counted.
  await q
    .updateTable('eduBoDem')
    .set({ giaTri: 29 })
    .where('khoa', '=', botDayKey(new Date()))
    .execute();
  const before = (await rows()).length;
  const last = await Promise.all([make(), make()]);
  expect(last.map((answer) => answer.ok).sort()).toEqual([false, true]);
  expect(last.find((answer) => !answer.ok)?.code).toBe('EDU_BOT_TASK_LIMIT');
  expect((await rows()).length).toBe(before + 1);
  expect((await make({ idempotencyKey: twin })).replayed).toBe(true);

  // The generic tools stay read-only.
  const generic = await mcp(request, bot.secret, 'tools/call', {
    name: 'nb_create_record',
    arguments: { collection: 'eduViec', values: { noiDung: 'x' } },
  });
  expect(generic.body.result?.isError).toBe(true);
  expect((await rows()).length).toBe(before + 1);

  // Taking the write set away stops the writing, a retry of an old request too, with the same key.
  await unassign(admin, 'edu_bot_ghi', bot.id);
  expect(await make({ idempotencyKey: twin })).toMatchObject({
    ok: false,
    code: 'PERMISSION_DENIED',
  });
  expect((await botTool(request, bot.secret, 'edu_bot_viec')).ok).toBe(true);
});
