import type { AuthorizationContext } from '@nocobase/authorization/core';
import type { DatabaseManager } from '@nocobase/db';
import {
  createServiceToken,
  type ServiceContainer,
  type ServiceToken,
} from '@nocobase/service-provider';
import type { Hono } from 'hono';
import type { z } from 'zod';

export const MCP_SETTINGS_ID = 'mcpServer.configuration';
export const MCP_PLUGIN_PACKAGE = '@nocobase/app-plugin-mcp-server';

export interface McpHostApplication {
  readonly container: ServiceContainer;
  readonly router?: Hono;
  readonly apiRouter?: Hono;
  readonly publicBasePath?: string;
}

export interface McpSettingsSnapshot {
  readonly enabled: boolean;
  readonly readOnly: boolean;
  readonly allowCreate: boolean;
  readonly allowUpdate: boolean;
  readonly allowDelete: boolean;
  readonly allowApiCall: boolean;
  readonly maxPageSize: number;
  readonly allowedCollections: readonly string[];
  readonly blockedCollections: readonly string[];
  readonly apiAllowlist: readonly string[];
  readonly apiDenylist: readonly string[];
  readonly updatedAt: string | null;
}

export interface McpSettingsPatch {
  readonly enabled?: boolean;
  readonly readOnly?: boolean;
  readonly allowCreate?: boolean;
  readonly allowUpdate?: boolean;
  readonly allowDelete?: boolean;
  readonly allowApiCall?: boolean;
  readonly maxPageSize?: number;
  readonly allowedCollections?: readonly string[];
  readonly blockedCollections?: readonly string[];
  readonly apiAllowlist?: readonly string[];
  readonly apiDenylist?: readonly string[];
}

export interface McpToolContext {
  readonly userId: string;
  readonly authorization: AuthorizationContext;
  readonly requestHeaders: Headers;
  readonly database: DatabaseManager;
  readonly app: McpHostApplication;
  readonly idempotencyPrincipal?: string;
}

export interface McpToolDefinition<TInput extends z.ZodTypeAny = z.ZodTypeAny> {
  readonly description: string;
  readonly inputSchema: TInput;
  readonly readOnlyHint?: boolean;
  readonly destructiveHint?: boolean;
  readonly execute: (
    input: z.infer<TInput>,
    context: McpToolContext,
  ) => unknown;
}

export interface RegisteredMcpToolInfo {
  readonly name: string;
  readonly source: 'builtin' | 'extension';
  readonly description: string;
  readonly readOnly: boolean;
}

export interface McpServerService {
  registerTool<TInput extends z.ZodTypeAny>(
    name: string,
    definition: McpToolDefinition<TInput>,
  ): () => void;
  listTools(): readonly RegisteredMcpToolInfo[];
  getSettings(): Promise<McpSettingsSnapshot>;
  updateSettings(patch: McpSettingsPatch): Promise<McpSettingsSnapshot>;
  handleStreamableHttp(
    request: Request,
    context: McpToolContext,
  ): Promise<Response>;
}

export const mcpServerServiceToken: ServiceToken<McpServerService> =
  createServiceToken<McpServerService>('@nocobase/app-plugin-mcp-server');
