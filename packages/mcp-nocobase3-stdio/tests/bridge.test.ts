import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
  createStdioMcpBridge,
  loadBridgeConfig,
  normalizeMcpUrl,
} from '../src/bridge.js';

describe('@nocobase/mcp-nocobase3-stdio', () => {
  it('normalizes NocoBase 3 base URLs to /api/mcp', () => {
    expect(normalizeMcpUrl('https://example.com')).toBe(
      'https://example.com/api/mcp',
    );
    expect(normalizeMcpUrl('https://example.com/main')).toBe(
      'https://example.com/main/api/mcp',
    );
    expect(normalizeMcpUrl('http://127.0.0.1:13000/main/api')).toBe(
      'http://127.0.0.1:13000/main/api/mcp',
    );
    expect(normalizeMcpUrl('http://127.0.0.1:13000/main/api/mcp/')).toBe(
      'http://127.0.0.1:13000/main/api/mcp',
    );
  });

  it('rejects missing or invalid env config', () => {
    expect(() =>
      loadBridgeConfig({ NOCOBASE_URL: 'https://example.com' }),
    ).toThrow(/NOCOBASE_API_KEY/);
    expect(() =>
      loadBridgeConfig({
        NOCOBASE_URL: 'ftp://example.com',
        NOCOBASE_API_KEY: 'key-1',
      }),
    ).toThrow(/Unsupported protocol/);
  });

  it('parses NOCOBASE_URL, NOCOBASE_API_KEY, and optional NOCOBASE_HEADERS', () => {
    const cfg = loadBridgeConfig({
      NOCOBASE_URL: 'https://example.com/main',
      NOCOBASE_API_KEY: 'secret-key',
      NOCOBASE_HEADERS: '{"CF-Access-Client-Id":"id-1"}',
    });
    expect(cfg.url).toBe('https://example.com/main/api/mcp');
    expect(cfg.headers).toEqual({
      'CF-Access-Client-Id': 'id-1',
      'x-api-key': 'secret-key',
    });
  });

  it('forwards tools/list and tools/call to Streamable HTTP with x-api-key', async () => {
    const observedKeys: string[] = [];
    const remoteFetch = async (
      input: string | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      const req = new Request(input, init);
      observedKeys.push(req.headers.get('x-api-key') ?? '');
      const remoteServer = new McpServer({
        name: 'remote-test',
        version: '1.0.0',
      });
      remoteServer.registerTool(
        'echo_ping',
        {
          description: 'Echoes input',
          inputSchema: z.object({ text: z.string() }),
        },
        ({ text }) => ({
          content: [{ type: 'text', text: JSON.stringify({ echoed: text }) }],
        }),
      );
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      await remoteServer.connect(transport);
      try {
        return await transport.handleRequest(req);
      } finally {
        await transport.close().catch(() => undefined);
        await remoteServer.close().catch(() => undefined);
      }
    };

    const bridge = createStdioMcpBridge(
      {
        url: 'http://127.0.0.1:13000/main/api/mcp',
        apiKey: 'test-api-key-123',
        headers: { 'x-api-key': 'test-api-key-123' },
      },
      { fetch: remoteFetch },
    );

    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    const localClient = new Client({
      name: 'openmausbot-mock',
      version: '1.0.0',
    });

    await bridge.connect(serverTransport);
    await localClient.connect(clientTransport);

    try {
      const listed = await localClient.listTools();
      expect(listed.tools.map((t) => t.name)).toEqual(['echo_ping']);

      const called = await localClient.callTool({
        name: 'echo_ping',
        arguments: { text: 'hello-mausbot' },
      });
      expect(called.content).toEqual([
        { type: 'text', text: '{"echoed":"hello-mausbot"}' },
      ]);
      expect(observedKeys.every((k) => k === 'test-api-key-123')).toBe(true);
    } finally {
      await localClient.close();
      await bridge.close();
    }
  });
});
