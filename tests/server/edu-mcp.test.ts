import { expect } from 'vitest';

import {
  adminSession,
  jsonHeaders,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

function mcpHeaders(apiKey: string): Record<string, string> {
  return {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    origin: 'http://localhost',
    'x-api-key': apiKey,
  };
}

async function callMcp(
  request: (path: string, init?: RequestInit) => Promise<Response>,
  apiKey: string,
  method: string,
  params: Record<string, unknown> = {},
): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await request('/mcp', {
    method: 'POST',
    headers: mcpHeaders(apiKey),
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const text = await res.text();
  return {
    status: res.status,
    body: JSON.parse(text) as Record<string, unknown>,
  };
}

function parseToolOutput(
  rpcBody: Record<string, unknown>,
): Record<string, unknown> {
  const result = rpcBody.result as {
    content?: { type: string; text: string }[];
  };
  return JSON.parse(result?.content?.[0]?.text ?? '{}') as Record<
    string,
    unknown
  >;
}

test('exposes NocoEdu domain tools over /api/mcp and enforces NocoEdu branch/role scope with x-api-key', async ({
  testApp,
  connection,
  request,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'mcp-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'mcp-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'mcp-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });

  // Grant MCP `use` via an additive permission set without modifying NocoEdu's 5 seeded sets.
  const mcpRole = await admin.fetch('/authorization/permissionSets', {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({
      key: 'edu_mcp_bot_use',
      title: 'MCP Bot Use',
      grants: [
        {
          resource: { type: 'settings', id: 'mcpServer.configuration' },
          actions: [{ action: 'use' }],
        },
      ],
    }),
  });
  expect(mcpRole.status).toBe(201);

  for (const userId of [managerA.id, hlvA.id]) {
    const assign = await admin.fetch(
      '/authorization/permissionSets/edu_mcp_bot_use/assignments',
      {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ subject: { type: 'user', id: userId } }),
      },
    );
    expect(assign.status).toBe(201);
  }

  const createKey = async (
    session: typeof admin,
    name: string,
  ): Promise<string> => {
    const res = await session.fetch('/auth/api-key/create', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ name, expiresIn: 86400 }),
    });
    expect(res.status).toBe(200);
    return ((await res.json()) as { key: string }).key;
  };

  const [adminKey, mgrKey, hlvKey] = await Promise.all([
    createKey(admin, 'edu-mcp-admin'),
    createKey(managerA.session, 'edu-mcp-mgr'),
    createKey(hlvA.session, 'edu-mcp-hlv'),
  ]);

  const listRes = await callMcp(request, adminKey, 'tools/list');
  expect(listRes.status).toBe(200);
  const toolNames = (
    listRes.body.result as { tools: { name: string }[] }
  ).tools.map((t) => t.name);
  expect(toolNames).toEqual(
    expect.arrayContaining([
      'nb_list_collections',
      'nb_query_records',
      'edu_tim_hoc_vien',
      'edu_tra_cuu_lop',
      'edu_tuyen_sinh_han',
      'edu_can_thu_hoc_phi',
      'edu_bao_cao_tong_hop',
    ]),
  );

  // Branch manager only receives students from coSoA via edu_tim_hoc_vien.
  const mgrStudentsRes = await callMcp(request, mgrKey, 'tools/call', {
    name: 'edu_tim_hoc_vien',
    arguments: { limit: 20 },
  });
  expect(mgrStudentsRes.status).toBe(200);
  const mgrPayload = parseToolOutput(mgrStudentsRes.body) as {
    authorized: boolean;
    students: { coSoId: number }[];
  };
  expect(mgrPayload.authorized).toBe(true);
  expect(mgrPayload.students.length).toBeGreaterThan(0);
  expect(mgrPayload.students.every((s) => s.coSoId === ids.coSoA)).toBe(true);

  // Coach cannot access revenue reports over MCP.
  const hlvReportRes = await callMcp(request, hlvKey, 'tools/call', {
    name: 'edu_bao_cao_tong_hop',
    arguments: { loai: 'doanhThu', maxRows: 20 },
  });
  expect(hlvReportRes.status).toBe(200);
  expect(parseToolOutput(hlvReportRes.body)).toMatchObject({
    authorized: false,
  });
});
