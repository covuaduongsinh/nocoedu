import { expect } from 'vitest';

import seed from '../../database/main/seeds/202612170001_edu_bot_grant.js';
import { COACH_SET } from '../../server/edu/coach.js';
import { botWithKey, mcp } from '../helpers/edu-bot.js';
import { adminSession, jsonHeaders, seedSchool, test } from '../helpers/edu.js';

/** Every operation the application documents, with its path parameters filled in. */
async function documentedOperations(
  admin: Awaited<ReturnType<typeof adminSession>>,
) {
  const res = await admin.fetch('/swagger');
  expect(res.status).toBe(200);
  const doc = (await res.json()) as {
    paths: Record<string, Record<string, unknown>>;
  };
  return Object.entries(doc.paths).flatMap(([path, item]) =>
    Object.keys(item)
      .filter((method) =>
        ['get', 'post', 'put', 'patch', 'delete'].includes(method),
      )
      .map((method) => ({
        method: method.toUpperCase(),
        path: path.replace(/^\/api/u, '').replace(/\{[^}]+\}/gu, '1'),
      })),
  );
}

const OLD_TOOLS = [
  'edu_tim_hoc_vien',
  'edu_tra_cuu_lop',
  'edu_tuyen_sinh_han',
  'edu_can_thu_hoc_phi',
  'edu_bao_cao_tong_hop',
];

test('the bot key opens the MCP gate and nothing else, and reads no data through the old tools', async ({
  testApp,
  connection,
  request,
}) => {
  const admin = await adminSession(testApp);
  await seedSchool(connection, { hlvA: 'a', hlvB: 'b', managerA: 'c' });
  const bot = await botWithKey(testApp, admin);

  // The right to make keys was removed again and the key still works.
  const list = await mcp(request, bot.secret, 'tools/list');
  expect(list.status).toBe(200);
  const names = (list.body.result?.tools ?? []).map((t) => t.name);
  expect(names).toContain('nb_query_records');

  const attempts = names.filter(
    (name) => name.startsWith('nb_') || OLD_TOOLS.includes(name),
  );
  expect(attempts).toEqual(expect.arrayContaining(OLD_TOOLS));
  for (const name of attempts) {
    const answer = await mcp(request, bot.secret, 'tools/call', {
      name,
      arguments: {
        collection: 'eduHocVien',
        collectionName: 'eduHocVien',
        q: 'Học viên',
        query: 'Học viên',
        values: {},
        filterByTk: 1,
      },
    });
    const leaked = /Học viên Mẫu|HS-/u.test(JSON.stringify(answer.body));
    expect({ name, leaked }).toEqual({ name, leaked: false });
  }

  const operations = await documentedOperations(admin);
  expect(operations.length).toBeGreaterThan(50);
  const extra = [
    { method: 'GET', path: '/viec/danhSach' },
    { method: 'GET', path: '/ext/hocVien' },
    { method: 'POST', path: '/auth/update-user' },
    { method: 'POST', path: '/auth/api-key/create' },
    { method: 'GET', path: '/authz/snapshot' },
    { method: 'POST', path: '/eduHocVien/findMany' },
    { method: 'POST', path: '/hocVien/findMany' },
    { method: 'POST', path: '/file/upload' },
  ];
  const open: string[] = [];
  for (const { method, path } of [...operations, ...extra]) {
    if (path === '/mcp') continue;
    const res = await request(path, {
      method,
      headers: { ...jsonHeaders(), 'x-api-key': bot.secret },
      ...(method === 'GET' ? {} : { body: '{}' }),
    });
    if (res.status < 300) open.push(`${method} ${path} ${res.status}`);
  }
  // What answers without any sign-in is not opened by the key.
  const anonymous: string[] = [];
  for (const entry of open) {
    const [method = 'GET', path = '/'] = entry.split(' ');
    const res = await request(path, {
      method,
      headers: jsonHeaders(),
      ...(method === 'GET' ? {} : { body: '{}' }),
    });
    if (res.status >= 300) anonymous.push(entry);
  }
  // What the platform opens to every scoped key besides the MCP gate: the caller's own session and permissions, and
  // catalogues with no club data. Anything new here fails this test.
  expect(anonymous.sort()).toEqual([
    'GET /agents/available 200',
    'GET /agents/dist/manifest 200',
    'GET /authorization/permissionSets/grantableOptions 200',
    'GET /authorization/permissions 200',
    'GET /cli/manifest 200',
    'POST /auth/get-session 200',
  ]);
}, 180_000);

test('an expired key, a deleted key and a locked account are refused', async ({
  testApp,
  connection,
  request,
}) => {
  const admin = await adminSession(testApp);
  const status = async (secret: string) =>
    (await mcp(request, secret, 'tools/list')).status;

  // One bot, several keys: the test environment limits how often somebody signs in.
  const bot = await botWithKey(testApp, admin, { keys: 3 });
  const [expired, deleted, kept] = bot.all;
  if (!expired || !deleted || !kept) throw new Error('three keys expected');
  for (const key of bot.all) expect(await status(key.secret)).toBe(200);

  await connection.query
    .updateTable('apikey')
    .set({ expiresAt: new Date(Date.now() - 1000) })
    .where('id', '=', expired.keyId)
    .execute();
  expect(await status(expired.secret)).toBe(401);

  const gone = await bot.session.fetch(`/apiKeys/${deleted.keyId}`, {
    method: 'DELETE',
    headers: jsonHeaders(),
  });
  expect(gone.status).toBe(204);
  expect(await status(deleted.secret)).toBe(401);

  expect(await status(kept.secret)).toBe(200);
  const off = await admin.fetch(`/users/${bot.id}/disable`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: '{}',
  });
  expect(off.status).toBeLessThan(300);
  expect([401, 403]).toContain(await status(kept.secret));
});

test('the bot account can be given a task; the two bot sets are assigned to nobody and seeding twice changes nothing', async ({
  testApp,
  connection,
}) => {
  const sets = () =>
    connection.query
      .selectFrom('authorizationPermissionSets')
      .select(['key', 'grants', 'updatedAt'])
      .orderBy('key')
      .execute();
  const before = await sets();
  await seed.run({ query: connection.query } as never);
  expect(await sets()).toEqual(before);
  expect(before.map((row) => row.key)).toEqual(
    expect.arrayContaining(['edu_bot', 'edu_bot_ghi']),
  );

  const admin = await adminSession(testApp);
  const created = await admin.fetch('/users', {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({
      name: 'Trợ lý AI thử',
      email: 'tro-ly-ai-thu@example.com',
      password: 'tro-ly-ai-thu-password',
    }),
  });
  const bot = ((await created.json()) as { data: { id: string } }).data;
  const assigned = await admin.fetch(
    '/authorization/permissionSets/edu_bot/assignments',
    {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ subject: { type: 'user', id: bot.id } }),
    },
  );
  expect(assigned.status).toBe(201);
  const other = await admin.fetch('/users', {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({
      name: 'Người thường',
      email: 'nguoi-thuong@example.com',
      password: 'nguoi-thuong-password',
    }),
  });
  const plain = ((await other.json()) as { data: { id: string } }).data;
  const coached = await admin.fetch(
    `/authorization/permissionSets/${COACH_SET}/assignments`,
    {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ subject: { type: 'user', id: plain.id } }),
    },
  );
  expect(coached.status).toBe(201);
  const people = await admin.fetch('/viec/nguoiNhan', {
    method: 'POST',
    headers: jsonHeaders(),
    body: '{}',
  });
  expect(people.status).toBe(200);
  const listed = (
    (await people.json()) as {
      data: { nguoi: { id: string; laTroLy: boolean }[] };
    }
  ).data.nguoi;
  // Earlier tests in this file leave their own bot accounts behind, so look at these two only.
  const flag = (id: string) => listed.find((p) => p.id === id)?.laTroLy;
  expect(flag(bot.id)).toBe(true);
  expect(flag(plain.id)).toBe(false);
  const made = await admin.fetch('/viec/tao', {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ noiDung: 'Việc thử', nguoiDuocGiaoId: bot.id }),
  });
  expect(made.status).toBeLessThan(300);
});
