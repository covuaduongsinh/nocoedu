import { DEFAULT_ADMIN_CREDENTIALS } from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

import { TASK_ASSIGNED_KIND } from '../../server/edu/reminders.js';
import { addDays, todayVn } from '../../server/edu/so-du.js';
import { createStandaloneServer } from '../../server/standalone.js';
import {
  adminSession,
  post,
  seedSchool,
  userWithRole,
} from '../helpers/edu.js';

// The in-app channel is configured here, as in production, so a notification is really delivered.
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

// The to-do list where people already look (E-01 PR2): the home card and the notification of a new task.
// Every name is made up.

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const boss = await userWithRole(testApp, admin, 'vct-qt', 'edu_quan_tri');
  const hlvA = await userWithRole(testApp, admin, 'vct-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'vct-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'vct-ql-a',
    'edu_quan_ly_co_so',
  );
  await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  return { boss, hlvA, hlvB };
}

type Session = Awaited<ReturnType<typeof userWithRole>>['session'];

const create = async (session: Session, body: object): Promise<number> => {
  const response = await post(session, '/viec/tao', body);
  if (response.status !== 201) throw new Error(await response.text());
  return ((await response.json()) as { data: { id: number } }).data.id;
};

interface Mine {
  data: {
    tong: number;
    quaHan: number;
    hetHan: number;
    viec: {
      id: number;
      noiDung: string;
      hanXuLy: string | null;
      quaHan: boolean;
    }[];
  };
}

const mine = async (session: Session): Promise<Mine['data']> => {
  const response = await post(session, '/viec/cuaToi', {});
  expect(response.status).toBe(200);
  return ((await response.json()) as Mine).data;
};

test('a task given to somebody else tells them in the application, without its text; one for oneself does not', async ({
  testApp,
  connection,
}) => {
  const { boss, hlvA } = await setup(testApp, connection);
  const itemsOf = async (userId: string) =>
    connection.query
      .selectFrom('notificationInAppItems')
      .select(['title', 'body'])
      .where('userId', '=', userId)
      .where('kind', '=', TASK_ASSIGNED_KIND)
      .execute();
  const before = (await itemsOf(hlvA.id)).length;

  const due = addDays(todayVn(), 3);
  await create(boss.session, {
    noiDung: 'Gọi nhà Bé Mẫu Riêng về sách',
    nguoiDuocGiaoId: hlvA.id,
    hanXuLy: due,
  });
  // Delivered in the background, like every notification.
  await expect
    .poll(async () => (await itemsOf(hlvA.id)).length)
    .toBe(before + 1);
  const items = await itemsOf(hlvA.id);
  const sent = JSON.stringify(items.at(-1));
  expect(sent).not.toContain('Bé Mẫu Riêng');
  expect(sent).not.toContain('sách');
  expect(sent).toContain(
    `${due.slice(8, 10)}/${due.slice(5, 7)}/${due.slice(0, 4)}`,
  );

  // A task one makes for oneself is no news.
  const own = await create(hlvA.session, { noiDung: 'Soạn bài tuần sau' });
  // A second task given to the coach after it: once that one has arrived, the own task has had its chance too.
  await create(boss.session, {
    noiDung: 'Việc thứ hai',
    nguoiDuocGiaoId: hlvA.id,
  });
  await expect
    .poll(async () => (await itemsOf(hlvA.id)).length)
    .toBe(before + 2);
  expect(own).toBeGreaterThan(0);
});

test('the home card lists my open tasks, counts the late and the expired, and none of somebody else', async ({
  testApp,
  connection,
}) => {
  const { boss, hlvA, hlvB } = await setup(testApp, connection);
  const today = todayVn();
  const q = connection.query;

  // Six open tasks of mine: the card lists five, the nearest deadline first.
  const openIds: number[] = [];
  for (let i = 0; i < 6; i += 1)
    openIds.push(
      await create(boss.session, {
        noiDung: `Việc mẫu ${i}`,
        nguoiDuocGiaoId: hlvA.id,
        hanXuLy: addDays(today, 10 - i),
      }),
    );
  // One of them is past its deadline (written directly: the route refuses a deadline in the past).
  await q
    .updateTable('eduViec')
    .set({ hanXuLy: addDays(today, -1) })
    .where('id', '=', openIds[0])
    .execute();
  // One made 31 days ago: past handling, out of the list, in the expired count.
  const old = await create(hlvA.session, { noiDung: 'Việc cũ' });
  await q
    .updateTable('eduViec')
    .set({ ngayTao: addDays(today, -31) })
    .where('id', '=', old)
    .execute();
  // One done, one given to somebody else, one I made for somebody else: none of them is mine to do.
  const done = await create(hlvA.session, { noiDung: 'Việc đã xong' });
  expect((await post(hlvA.session, '/viec/xong', { id: done })).status).toBe(
    200,
  );
  await create(boss.session, {
    noiDung: 'Việc của người khác',
    nguoiDuocGiaoId: hlvB.id,
  });
  await create(boss.session, { noiDung: 'Việc của quản trị' });

  const card = await mine(hlvA.session);
  expect(card.tong).toBe(6);
  expect(card.quaHan).toBe(1);
  expect(card.hetHan).toBe(1);
  expect(card.viec).toHaveLength(5);
  expect(card.viec[0]).toMatchObject({ id: openIds[0], quaHan: true });
  expect(card.viec.map((task) => task.id)).not.toContain(old);

  const other = await mine(hlvB.session);
  expect(other.tong).toBe(1);
  expect(other.viec.map((task) => task.noiDung)).toEqual([
    'Việc của người khác',
  ]);
});
