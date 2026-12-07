import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import type {
  FetchLike,
  Transport,
} from '@modelcontextprotocol/sdk/shared/transport.js';
import {
  CallToolRequestSchema,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

export interface StdioBridgeConfig {
  readonly url: string;
  readonly apiKey: string;
  readonly headers: Readonly<Record<string, string>>;
}

export function normalizeMcpUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('NOCOBASE_URL is required.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid NOCOBASE_URL: "${rawUrl}".`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(
      `Unsupported protocol "${parsed.protocol}" in NOCOBASE_URL. Use http:// or https://.`,
    );
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  if (!cleanPath) {
    parsed.pathname = '/api/mcp';
  } else if (cleanPath.endsWith('/api')) {
    parsed.pathname = `${cleanPath}/mcp`;
  } else if (cleanPath.endsWith('/mcp')) {
    parsed.pathname = cleanPath;
  } else {
    parsed.pathname = `${cleanPath}/api/mcp`;
  }
  return parsed.toString();
}

export function loadBridgeConfig(
  env: NodeJS.ProcessEnv = process.env,
): StdioBridgeConfig {
  const rawUrl = env.NOCOBASE_URL ?? '';
  const apiKey = (env.NOCOBASE_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new Error('NOCOBASE_API_KEY is required.');
  }

  let extraHeaders: Record<string, string> = {};
  const rawHeaders = env.NOCOBASE_HEADERS?.trim();
  if (rawHeaders) {
    const parsed = JSON.parse(rawHeaders) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(
        'NOCOBASE_HEADERS must be a JSON object of string values.',
      );
    }
    extraHeaders = Object.fromEntries(
      Object.entries(parsed).map(([k, v]) => [k, String(v)]),
    );
  }

  return {
    url: normalizeMcpUrl(rawUrl),
    apiKey,
    headers: {
      ...extraHeaders,
      'x-api-key': apiKey,
    },
  };
}

export interface StdioMcpBridge {
  readonly client: Client;
  readonly server: Server;
  connect(stdioTransport: Transport): Promise<void>;
  close(): Promise<void>;
}

export function createStdioMcpBridge(
  config: StdioBridgeConfig,
  options?: { readonly fetch?: FetchLike },
): StdioMcpBridge {
  const remoteTransport = new StreamableHTTPClientTransport(
    new URL(config.url),
    {
      requestInit: { headers: { ...config.headers } },
      ...(options?.fetch ? { fetch: options.fetch } : {}),
    },
  );

  const client = new Client({
    name: 'nocobase-3-stdio-bridge',
    version: '0.1.0',
  });

  const server = new Server(
    {
      name: 'nocobase-3-mcp-stdio',
      version: '0.1.0',
    },
    {
      capabilities: {
        tools: {},
        resources: {},
        prompts: {},
      },
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async (req) =>
    client.listTools(req.params),
  );
  server.setRequestHandler(CallToolRequestSchema, async (req) =>
    client.callTool(req.params),
  );
  server.setRequestHandler(ListResourcesRequestSchema, async (req) =>
    client.listResources(req.params),
  );
  server.setRequestHandler(ReadResourceRequestSchema, async (req) =>
    client.readResource(req.params),
  );
  server.setRequestHandler(ListPromptsRequestSchema, async (req) =>
    client.listPrompts(req.params),
  );
  server.setRequestHandler(GetPromptRequestSchema, async (req) =>
    client.getPrompt(req.params),
  );

  return {
    client,
    server,
    async connect(stdioTransport: Transport): Promise<void> {
      await client.connect(remoteTransport);
      await server.connect(stdioTransport);
    },
    async close(): Promise<void> {
      await Promise.allSettled([
        server.close(),
        client.close(),
        remoteTransport.close(),
      ]);
    },
  };
}
