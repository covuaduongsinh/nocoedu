import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { DatabaseManager } from '@nocobase/db';
import { z } from 'zod';

import type {
  McpServerService,
  McpSettingsPatch,
  McpSettingsSnapshot,
  McpToolContext,
  McpToolDefinition,
  RegisteredMcpToolInfo,
} from '../tokens.js';
import { createBuiltinMcpTools } from './mcp-generic-tools.js';
import { McpSettingsStore } from './mcp-settings.js';

const TOOL_NAME_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;

interface ToolEntry {
  readonly source: 'builtin' | 'extension';
  readonly definition: McpToolDefinition;
}

export class DefaultMcpServerService implements McpServerService {
  private readonly tools = new Map<string, ToolEntry>();
  private readonly settingsStore: McpSettingsStore;
  private readonly forcedCollections = new Set<string>();
  private readonly forcedApiPrefixes = new Set<string>();

  constructor(getDatabase?: () => DatabaseManager | undefined) {
    this.settingsStore = new McpSettingsStore(getDatabase ?? (() => undefined));
    const builtins = createBuiltinMcpTools(() => this.effectiveSettings());
    for (const [name, definition] of Object.entries(builtins)) {
      this.tools.set(name, { source: 'builtin', definition });
    }
  }

  registerTool<TInput extends z.ZodTypeAny>(
    name: string,
    definition: McpToolDefinition<TInput>,
  ): () => void {
    if (!TOOL_NAME_PATTERN.test(name)) {
      throw new Error(
        `Invalid MCP tool name "${name}". Must match ${TOOL_NAME_PATTERN.source}.`,
      );
    }
    if (this.tools.has(name)) {
      throw new Error(`MCP tool "${name}" is already registered.`);
    }
    this.tools.set(name, {
      source: 'extension',
      definition: definition,
    });
    return () => {
      this.tools.delete(name);
    };
  }

  listTools(): readonly RegisteredMcpToolInfo[] {
    return Array.from(this.tools.entries()).map(([name, entry]) => ({
      name,
      source: entry.source,
      description: entry.definition.description,
      readOnly: entry.definition.readOnlyHint ?? true,
    }));
  }

  blockCollections(
    names: readonly string[],
    apiPrefixes: readonly string[] = [],
  ): () => void {
    const collections = names.map((name) => name.trim()).filter(Boolean);
    const prefixes = apiPrefixes.map((path) => path.trim()).filter(Boolean);
    for (const name of collections) this.forcedCollections.add(name);
    for (const path of prefixes) this.forcedApiPrefixes.add(path);
    return () => {
      for (const name of collections) this.forcedCollections.delete(name);
      for (const path of prefixes) this.forcedApiPrefixes.delete(path);
    };
  }

  /** The stored settings plus what an application forced: what the tools judge a request by. */
  private async effectiveSettings(): Promise<McpSettingsSnapshot> {
    const settings = await this.getSettings();
    return {
      ...settings,
      blockedCollections: [
        ...new Set([...settings.blockedCollections, ...this.forcedCollections]),
      ],
      apiDenylist: [
        ...new Set([...settings.apiDenylist, ...this.forcedApiPrefixes]),
      ],
    };
  }

  getSettings(): Promise<McpSettingsSnapshot> {
    return this.settingsStore.read();
  }

  updateSettings(patch: McpSettingsPatch): Promise<McpSettingsSnapshot> {
    return this.settingsStore.save(patch);
  }

  async handleStreamableHttp(
    request: Request,
    context: McpToolContext,
  ): Promise<Response> {
    const settings = await this.getSettings();
    if (!settings.enabled) {
      return Response.json(
        {
          jsonrpc: '2.0',
          error: {
            code: -32000,
            message: 'MCP server is disabled by administrator.',
          },
          id: null,
        },
        { status: 503 },
      );
    }

    const server = this.createMcpServer(context);
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    await server.connect(transport);
    try {
      return await transport.handleRequest(request);
    } finally {
      await transport.close().catch(() => undefined);
      await server.close().catch(() => undefined);
    }
  }

  private createMcpServer(context: McpToolContext): McpServer {
    const server = new McpServer({
      name: 'nocobase-3-mcp-server',
      version: '0.1.0',
    });

    for (const [name, entry] of this.tools.entries()) {
      const def = entry.definition;
      server.registerTool(
        name,
        {
          description: def.description,
          inputSchema: def.inputSchema,
          annotations: {
            readOnlyHint: def.readOnlyHint ?? true,
            destructiveHint: def.destructiveHint ?? false,
          },
        },
        async (args) => {
          try {
            const output = await def.execute(args, context);
            const isError =
              typeof output === 'object' &&
              output !== null &&
              'ok' in output &&
              output.ok === false;
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(output, null, 2),
                },
              ],
              ...(isError ? { isError: true } : {}),
            };
          } catch (error) {
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    {
                      ok: false,
                      code: 'TOOL_EXECUTION_ERROR',
                      message:
                        error instanceof Error ? error.message : String(error),
                    },
                    null,
                    2,
                  ),
                },
              ],
              isError: true,
            };
          }
        },
      );
    }

    server.registerResource(
      'collections-schema',
      'nocobase://schema/collections',
      {
        title: 'NocoBase Collections Summary',
        description:
          'Permitted collections available in this NocoBase 3 application.',
        mimeType: 'application/json',
      },
      async () => {
        const listTool = this.tools.get('nb_list_collections')?.definition;
        const data = listTool
          ? await listTool.execute({ limit: 100 }, context)
          : { collections: [] };
        return {
          contents: [
            {
              uri: 'nocobase://schema/collections',
              mimeType: 'application/json',
              text: JSON.stringify(data, null, 2),
            },
          ],
        };
      },
    );

    server.registerPrompt(
      'nocobase-query-guide',
      {
        title: 'NocoBase 3 Query Guide',
        description:
          'Best practices for querying NocoBase 3 data safely through MCP.',
      },
      () => ({
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                'When working with NocoBase 3 over MCP:',
                '1. Start with nb_list_collections or domain-specific tools (such as edu_*) before querying raw tables.',
                '2. Inspect fields with nb_describe_collection before passing filter or sort.',
                '3. Always paginate nb_query_records with small pageSize (10-30) and select only required fields.',
                '4. Treat IDs as strings and inspect dryRun=true before executing mutations.',
              ].join('\n'),
            },
          },
        ],
      }),
    );

    return server;
  }
}
