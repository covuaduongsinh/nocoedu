import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { describe, expect } from 'vitest';

import { createStandaloneServer } from '../fixtures/app/server/standalone.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
});

const ORIGIN = 'http://localhost';

function jsonHeaders(
  extra: Record<string, string> = {},
): Record<string, string> {
  return {
    'content-type': 'application/json',
    origin: ORIGIN,
    ...extra,
  };
}

function mcpHeaders(apiKey: string): Record<string, string> {
  return {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    origin: ORIGIN,
    'x-api-key': apiKey,
  };
}

async function callMcpRpc(
  request: (path: string, init?: RequestInit) => Promise<Response>,
  apiKey: string,
  method: string,
  params: Record<string, unknown> = {},
  id = 1,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await request('/mcp', {
    method: 'POST',
    headers: mcpHeaders(apiKey),
    body: JSON.stringify({
      jsonrpc: '2.0',
      id,
      method,
      params,
    }),
  });
  const text = await res.text();
  return {
    status: res.status,
    body: JSON.parse(text) as Record<string, unknown>,
  };
}

function parseToolPayload(
  rpcBody: Record<string, unknown>,
): Record<string, unknown> {
  const result = rpcBody.result as {
    content?: { type: string; text: string }[];
  };
  const first = result?.content?.[0]?.text ?? '{}';
  return JSON.parse(first) as Record<string, unknown>;
}

describe('@nocobase/app-plugin-mcp-server HTTP & MCP routes', () => {
  test('enforces auth/authz, executes MCP tools with field policy and CRUD settings', async ({
    testApp,
    connection,
    request,
  }) => {
    // 1. Anonymous requests are 401.
    expect(
      (
        await request('/mcp', {
          method: 'POST',
          headers: jsonHeaders({
            accept: 'application/json, text/event-stream',
          }),
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: {
              protocolVersion: '2025-03-26',
              capabilities: {},
              clientInfo: { name: 'test', version: '1.0.0' },
            },
          }),
        })
      ).status,
    ).toBe(401);
    expect((await request('/mcpServer/configuration')).status).toBe(401);
    expect((await request('/mcpServer/tools')).status).toBe(401);

    // 2. Seed a demo record.
    await connection.query
      .insertInto('mcpDemoItems')
      .values({
        code: 'ITEM-01',
        title: 'Public Title',
        secretNote: 'Top Secret',
      })
      .execute();

    // 3. Admin signs in and creates an admin API key.
    const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
    const adminKeyRes = await admin.fetch('/auth/api-key/create', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ name: 'admin-mcp-key', expiresIn: 86400 }),
    });
    expect(adminKeyRes.status).toBe(200);
    const adminApiKey = ((await adminKeyRes.json()) as { key: string }).key;

    // 4. Create an unprivileged user -> 403 on /mcp & /mcpServer/configuration.
    const plainCreds = {
      email: 'plain@example.com',
      password: 'plain-user-password-1',
    };
    const createPlain = await admin.fetch('/users', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ name: 'Plain User', ...plainCreds }),
    });
    expect(createPlain.status).toBe(201);
    const plainSession = await signIn(testApp, plainCreds);
    const plainKeyRes = await plainSession.fetch('/auth/api-key/create', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ name: 'plain-key', expiresIn: 86400 }),
    });
    const plainApiKey = ((await plainKeyRes.json()) as { key: string }).key;

    expect(
      (
        await request('/mcp', {
          method: 'POST',
          headers: mcpHeaders(plainApiKey),
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await request('/mcpServer/configuration', {
          headers: { 'x-api-key': plainApiKey },
        })
      ).status,
    ).toBe(403);

    // 5. Create a scoped bot role: can use MCP + read mcpDemoItems WITHOUT secretNote.
    const roleRes = await admin.fetch('/authorization/permissionSets', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({
        key: 'mcp_reader',
        title: 'MCP Reader',
        grants: [
          {
            resource: { type: 'settings', id: 'mcpServer.configuration' },
            actions: [{ action: 'use' }],
          },
          {
            resource: { type: 'database.collection', id: 'mcpDemoItems' },
            actions: [
              {
                action: 'read',
                policy: {
                  type: 'database',
                  fields: ['id', 'code', 'title'],
                  recordAccess: ['allRecords'],
                },
              },
            ],
          },
        ],
      }),
    });
    expect(roleRes.status).toBe(201);
    const assignRes = await admin.fetch(
      '/authorization/permissionSets/mcp_reader/assignments',
      {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({
          subject: { type: 'user', id: plainSession.user.id },
        }),
      },
    );
    expect(assignRes.status).toBe(201);

    // 6. Scoped reader calls MCP initialize + tools/list + read tools.
    const initRes = await callMcpRpc(request, plainApiKey, 'initialize', {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'openmausbot', version: '1.0.0' },
    });
    expect(initRes.status).toBe(200);
    expect(initRes.body.result).toMatchObject({
      serverInfo: { name: 'nocobase-3-mcp-server' },
    });

    const listToolsRes = await callMcpRpc(request, plainApiKey, 'tools/list');
    expect(listToolsRes.status).toBe(200);
    const listedToolNames = (
      listToolsRes.body.result as { tools: { name: string }[] }
    ).tools.map((t) => t.name);
    expect(listedToolNames).toEqual(
      expect.arrayContaining([
        'nb_list_collections',
        'nb_describe_collection',
        'nb_query_records',
        'nb_get_record',
        'nb_create_record',
        'nb_update_record',
        'nb_delete_record',
        'nb_list_api_endpoints',
        'nb_call_api',
      ]),
    );

    const colsRes = await callMcpRpc(request, plainApiKey, 'tools/call', {
      name: 'nb_list_collections',
      arguments: {},
    });
    const colsPayload = parseToolPayload(colsRes.body);
    expect(colsPayload.ok).toBe(true);
    const colNames = (colsPayload.collections as { name: string }[]).map(
      (c) => c.name,
    );
    expect(colNames).toContain('mcpDemoItems');
    expect(colNames).not.toContain('apikey');
    expect(colNames).not.toContain('mcpServerSettings');

    // Field-level policy hides `secretNote` from describe & query.
    const descRes = await callMcpRpc(request, plainApiKey, 'tools/call', {
      name: 'nb_describe_collection',
      arguments: { collection: 'mcpDemoItems' },
    });
    const descPayload = parseToolPayload(descRes.body);
    const fieldNames = (
      descPayload.collection as { fields: { name: string }[] }
    ).fields.map((f) => f.name);
    expect(fieldNames).toEqual(['id', 'code', 'title']);

    const queryRes = await callMcpRpc(request, plainApiKey, 'tools/call', {
      name: 'nb_query_records',
      arguments: {
        collection: 'mcpDemoItems',
        filter: { field: 'code', operator: 'eq', value: 'ITEM-01' },
      },
    });
    const queryPayload = parseToolPayload(queryRes.body);
    expect(queryPayload.ok).toBe(true);
    expect(queryPayload.items).toEqual([
      { id: 1, code: 'ITEM-01', title: 'Public Title' },
    ]);

    // Blocked API path test on nb_call_api.
    const deniedApiRes = await callMcpRpc(request, plainApiKey, 'tools/call', {
      name: 'nb_call_api',
      arguments: { method: 'GET', path: '/api/auth/list-sessions' },
    });
    expect(parseToolPayload(deniedApiRes.body)).toMatchObject({
      ok: false,
      code: 'PATH_DENIED',
    });

    const healthApiRes = await callMcpRpc(request, plainApiKey, 'tools/call', {
      name: 'nb_call_api',
      arguments: { method: 'GET', path: '/api/healthz' },
    });
    expect(parseToolPayload(healthApiRes.body)).toMatchObject({
      ok: true,
      status: 200,
    });

    // Write blocked while readOnly=true.
    const blockedCreateRes = await callMcpRpc(
      request,
      adminApiKey,
      'tools/call',
      {
        name: 'nb_create_record',
        arguments: {
          collection: 'mcpDemoItems',
          values: { code: 'ITEM-02', title: 'Blocked' },
        },
      },
    );
    expect(parseToolPayload(blockedCreateRes.body)).toMatchObject({
      ok: false,
      code: 'WRITE_DISABLED',
    });

    // 7. Admin enables write flags via PUT /mcpServer/configuration.
    const getCfgRes = await request('/mcpServer/configuration', {
      headers: { 'x-api-key': adminApiKey },
    });
    expect(getCfgRes.status).toBe(200);
    expect(
      ((await getCfgRes.json()) as { data: { readOnly: boolean } }).data
        .readOnly,
    ).toBe(true);

    const putCfgRes = await request('/mcpServer/configuration', {
      method: 'PUT',
      headers: jsonHeaders({ 'x-api-key': adminApiKey }),
      body: JSON.stringify({
        readOnly: false,
        allowCreate: true,
        allowUpdate: true,
        allowDelete: true,
      }),
    });
    expect(putCfgRes.status).toBe(200);

    // Reader still cannot create because database.collection only granted `read`.
    const readerCreateRes = await callMcpRpc(
      request,
      plainApiKey,
      'tools/call',
      {
        name: 'nb_create_record',
        arguments: {
          collection: 'mcpDemoItems',
          values: { code: 'ITEM-02', title: 'Forbidden' },
        },
      },
    );
    expect(parseToolPayload(readerCreateRes.body)).toMatchObject({
      ok: false,
      code: 'PERMISSION_DENIED',
    });

    // Admin creates -> gets -> updates -> deletes.
    const dryRunRes = await callMcpRpc(request, adminApiKey, 'tools/call', {
      name: 'nb_create_record',
      arguments: {
        collection: 'mcpDemoItems',
        values: { code: 'ITEM-02', title: 'Created via MCP' },
        dryRun: true,
      },
    });
    expect(parseToolPayload(dryRunRes.body)).toMatchObject({
      ok: true,
      dryRun: true,
    });

    const createRes = await callMcpRpc(request, adminApiKey, 'tools/call', {
      name: 'nb_create_record',
      arguments: {
        collection: 'mcpDemoItems',
        values: { code: 'ITEM-02', title: 'Created via MCP' },
      },
    });
    const createdPayload = parseToolPayload(createRes.body);
    expect(createdPayload.ok).toBe(true);
    const createdId = (createdPayload.record as { id: number }).id;

    const getRes = await callMcpRpc(request, adminApiKey, 'tools/call', {
      name: 'nb_get_record',
      arguments: { collection: 'mcpDemoItems', id: String(createdId) },
    });
    expect(parseToolPayload(getRes.body)).toMatchObject({
      ok: true,
      found: true,
      record: { code: 'ITEM-02', title: 'Created via MCP' },
    });

    const updateRes = await callMcpRpc(request, adminApiKey, 'tools/call', {
      name: 'nb_update_record',
      arguments: {
        collection: 'mcpDemoItems',
        id: createdId,
        values: { title: 'Updated via MCP' },
      },
    });
    expect(parseToolPayload(updateRes.body)).toMatchObject({
      ok: true,
      record: { title: 'Updated via MCP' },
    });

    const deleteRes = await callMcpRpc(request, adminApiKey, 'tools/call', {
      name: 'nb_delete_record',
      arguments: { collection: 'mcpDemoItems', id: createdId },
    });
    expect(parseToolPayload(deleteRes.body)).toMatchObject({
      ok: true,
      deleted: true,
    });

    // OpenAPI endpoint discovery hides denied namespaces (/api/mcpServer, /api/auth) and lists allowed endpoints.
    const hiddenEndpointsRes = await callMcpRpc(
      request,
      adminApiKey,
      'tools/call',
      {
        name: 'nb_list_api_endpoints',
        arguments: { tag: 'McpServer', pageSize: 20 },
      },
    );
    expect(parseToolPayload(hiddenEndpointsRes.body)).toMatchObject({
      ok: true,
      endpoints: [],
    });

    const endpointsRes = await callMcpRpc(request, adminApiKey, 'tools/call', {
      name: 'nb_list_api_endpoints',
      arguments: { search: 'healthz', pageSize: 20 },
    });
    const endpointsPayload = parseToolPayload(endpointsRes.body);
    expect(endpointsPayload.ok).toBe(true);
    const endpointPaths = (
      endpointsPayload.endpoints as { path: string }[]
    ).map((e) => e.path);
    expect(endpointPaths).toContain('/api/healthz');
  });
});
