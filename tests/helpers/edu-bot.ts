import { adminSession, post, userWithRole } from './edu.js';

type TestApp = Parameters<typeof adminSession>[0];
type Session = Awaited<ReturnType<typeof adminSession>>;

export const BOT_KEY_GRANTS = [
  {
    resource: { type: 'settings', id: 'mcpServer.configuration' },
    actions: [{ action: 'use' }],
  },
  {
    resource: { type: 'settings', id: 'edu.bot' },
    actions: [{ action: 'read' }, { action: 'write' }],
  },
];

export async function assign(admin: Session, set: string, userId: string) {
  const res = await post(
    admin,
    `/authorization/permissionSets/${set}/assignments`,
    { subject: { type: 'user', id: userId } },
  );
  if (res.status !== 201) throw new Error(`assign ${set}: ${res.status}`);
}

export async function unassign(admin: Session, set: string, userId: string) {
  const res = await admin.fetch(
    `/authorization/permissionSets/${set}/assignments/${encodeURIComponent(`user:${userId}:${set}`)}`,
    { method: 'DELETE', headers: { origin: 'http://localhost' } },
  );
  if (res.status >= 300) throw new Error(`unassign ${set}: ${res.status}`);
}

/**
 * The bot account the way step 7.3 of the plan sets it up: it holds `edu_bot`. A key can only carry what the account
 * holds while the key is made, so for that moment the account also holds `edu_bot_ghi` and the right to make keys;
 * both are removed again. `writeWhileMaking: false` leaves the write set out, to show what goes wrong without it.
 */
export async function botWithKey(
  testApp: TestApp,
  admin: Session,
  options: {
    keepWrite?: boolean;
    grants?: unknown[];
    keys?: number;
    writeWhileMaking?: boolean;
  } = {},
) {
  const maker = 'test_key_maker';
  await post(admin, '/authorization/permissionSets', {
    key: maker,
    title: maker,
    grants: [
      {
        resource: { type: 'settings', id: 'personalApiKeys' },
        actions: [{ action: 'create' }],
      },
    ],
  });
  const bot = await userWithRole(testApp, admin, 'tro-ly-ai', 'edu_bot');
  const writeWhileMaking = options.writeWhileMaking ?? true;
  if (writeWhileMaking) await assign(admin, 'edu_bot_ghi', bot.id);
  await assign(admin, maker, bot.id);
  const all: { keyId: string; secret: string }[] = [];
  for (let index = 0; index < (options.keys ?? 1); index += 1) {
    const res = await post(bot.session, '/apiKeys', {
      name: `bot-${index}`,
      expiresInDays: 90,
      permissions: { grants: options.grants ?? BOT_KEY_GRANTS },
    });
    if (res.status !== 201)
      throw new Error(`create key: ${res.status} ${await res.text()}`);
    const { data } = (await res.json()) as {
      data: { key: { id: string }; secret: string };
    };
    all.push({ keyId: data.key.id, secret: data.secret });
  }
  await unassign(admin, maker, bot.id);
  if (writeWhileMaking && !options.keepWrite)
    await unassign(admin, 'edu_bot_ghi', bot.id);
  const [first] = all;
  if (!first) throw new Error('no key was made');
  return { ...bot, ...first, all };
}

export async function mcp(
  request: (path: string, init?: RequestInit) => Promise<Response>,
  secret: string,
  method: string,
  params: Record<string, unknown> = {},
) {
  const res = await request('/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      origin: 'http://localhost',
      'x-api-key': secret,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const text = await res.text();
  return {
    status: res.status,
    body: JSON.parse(text) as {
      result?: {
        content?: { text: string }[];
        tools?: { name: string }[];
        isError?: boolean;
      };
    },
  };
}

/** The JSON one bot tool answered. */
export async function botTool(
  request: (path: string, init?: RequestInit) => Promise<Response>,
  secret: string,
  name: string,
  args: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  const answer = await mcp(request, secret, 'tools/call', {
    name,
    arguments: args,
  });
  const text = answer.body.result?.content?.[0]?.text;
  if (!text) throw new Error(`${name}: ${answer.status}`);
  // What the MCP library refuses by itself (an input outside the schema) is plain text, not JSON.
  return text.startsWith('{')
    ? (JSON.parse(text) as Record<string, unknown>)
    : { ok: false, code: 'INVALID_INPUT', message: text };
}
