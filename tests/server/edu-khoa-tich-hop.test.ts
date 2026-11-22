// The integration keys page (`/khoa-tich-hop`) creates and revokes keys through Better Auth's `/api/auth/api-key/*`.
// These cases pin what a key created there does on the server: it is its owner on a guarded route, it manages no keys,
// it cannot turn itself into a sign-in session through `/list-sessions` (`server/config/auth.ts`), and once revoked
// it is refused with 401.
import { expect } from 'vitest';

import {
  adminSession,
  jsonHeaders,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

test('a key is its owner on a guarded route, manages no keys and is refused once revoked', async ({
  testApp,
  connection,
  request,
}) => {
  const admin = await adminSession(testApp);
  const service = await userWithRole(
    testApp,
    admin,
    'nocofin-service-mau',
    'edu_ke_toan',
  );
  await seedSchool(connection, { hlvA: 'a', hlvB: 'b', managerA: 'c' });

  const created = await service.session.fetch('/auth/api-key/create', {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({
      name: 'nocofin đọc gói buổi',
      expiresIn: 365 * 24 * 60 * 60,
    }),
  });
  expect(created.status).toBe(200);
  const { key, id: keyId } = (await created.json()) as {
    key: string;
    id: string;
  };
  expect(key.length).toBeGreaterThan(20);
  const withKey = (init: RequestInit = {}): RequestInit => ({
    ...init,
    headers: { 'x-api-key': key, ...jsonHeaders() },
  });

  // The page's list: the owner's key by its name and first characters, never the key or its hash.
  const listed = await service.session.fetch('/auth/api-key/list');
  expect(listed.status).toBe(200);
  const listText = await listed.text();
  expect(listText).not.toContain(key);
  const list = JSON.parse(listText) as {
    apiKeys: Record<string, unknown>[];
  };
  expect(list.apiKeys).toHaveLength(1);
  expect(list.apiKeys[0]).toMatchObject({
    id: keyId,
    name: 'nocofin đọc gói buổi',
    enabled: true,
  });
  expect(list.apiKeys[0]).not.toHaveProperty('key');
  expect(key.startsWith(String(list.apiKeys[0]?.start))).toBe(true);
  // Another person sees none of it.
  const other = await userWithRole(testApp, admin, 'nguoi-khac', 'edu_ke_toan');
  const otherList = (await (
    await other.session.fetch('/auth/api-key/list')
  ).json()) as { apiKeys: unknown[] };
  expect(otherList.apiKeys).toEqual([]);

  // A guarded route answers the key exactly as it answers its owner's sign-in.
  const body = JSON.stringify({});
  const bySession = await service.session.fetch('/coSo/findMany', {
    method: 'POST',
    headers: jsonHeaders(),
    body,
  });
  const byKey = await request(
    '/coSo/findMany',
    withKey({ method: 'POST', body }),
  );
  expect(bySession.status).toBe(200);
  expect(byKey.status).toBe(200);
  const sessionRows = await bySession.json();
  expect(await byKey.json()).toEqual(sessionRows);
  expect((sessionRows as { data: unknown[] }).data.length).toBeGreaterThan(0);

  // No key manages keys, its own included.
  for (const [path, init] of [
    ['/auth/api-key/list', { method: 'GET' }],
    ['/auth/api-key/get?id=' + keyId, { method: 'GET' }],
    [
      '/auth/api-key/create',
      { method: 'POST', body: JSON.stringify({ name: 'tu-tao' }) },
    ],
    [
      '/auth/api-key/update',
      { method: 'POST', body: JSON.stringify({ keyId, name: 'doi-ten' }) },
    ],
    [
      '/auth/api-key/delete',
      { method: 'POST', body: JSON.stringify({ keyId }) },
    ],
  ] as const) {
    const response = await request(path, withKey(init));
    expect(`${path} ${response.status}`).toBe(`${path} 403`);
  }
  // Nor reads the sign-in session tokens that `bearer()` would replay as a full session.
  const sessions = await request('/auth/list-sessions', withKey());
  expect(sessions.status).toBe(403);
  const refusal = await sessions.text();
  expect(refusal).not.toMatch(/"token"/u);
  // Better Auth answers its own endpoints with `{ code, message }`; the code is the one `server/config/auth.ts` sets.
  expect(JSON.parse(refusal)).toMatchObject({
    code: 'API_KEY_SESSION_FORBIDDEN',
  });
  // The owner's own sign-in still lists its sessions.
  expect((await service.session.fetch('/auth/list-sessions')).status).toBe(200);

  // Revoked from the sign-in, as the page does: the key is refused with 401, not 500.
  const revoked = await service.session.fetch('/auth/api-key/delete', {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ keyId }),
  });
  expect(revoked.status).toBe(200);
  const afterRevoke = await request(
    '/coSo/findMany',
    withKey({ method: 'POST', body }),
  );
  expect(afterRevoke.status).toBe(401);
  expect(
    (await (await service.session.fetch('/auth/api-key/list')).json()) as {
      apiKeys: unknown[];
    },
  ).toMatchObject({ apiKeys: [] });
});
