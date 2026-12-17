import {
  authenticationToken,
  type AuthEnv,
} from '@nocobase/app-plugin-authentication';
import {
  authorizationToken,
  type AuthorizationEnv,
} from '@nocobase/app-plugin-authorization';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
  listResponse,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { describeAudit } from '@nocobase/audit';
import { databaseManagerToken } from '@nocobase/db';
import { Hono, type Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { z } from 'zod';

import type {
  McpSettingsPatch,
  McpSettingsSnapshot,
  RegisteredMcpToolInfo,
} from '../tokens.js';
import { MCP_SETTINGS_ID, mcpServerServiceToken } from '../tokens.js';

export const McpSettingsViewSchema: z.ZodType<McpSettingsSnapshot> = z.object({
  enabled: z.boolean(),
  readOnly: z.boolean(),
  allowCreate: z.boolean(),
  allowUpdate: z.boolean(),
  allowDelete: z.boolean(),
  allowApiCall: z.boolean(),
  maxPageSize: z.number().int().min(1).max(100),
  allowedCollections: z.array(z.string()),
  blockedCollections: z.array(z.string()),
  apiAllowlist: z.array(z.string()),
  apiDenylist: z.array(z.string()),
  updatedAt: z.string().nullable(),
});

export const McpSettingsPatchSchema: z.ZodType<McpSettingsPatch> =
  z.strictObject({
    enabled: z.boolean().optional(),
    readOnly: z.boolean().optional(),
    allowCreate: z.boolean().optional(),
    allowUpdate: z.boolean().optional(),
    allowDelete: z.boolean().optional(),
    allowApiCall: z.boolean().optional(),
    maxPageSize: z.number().int().min(1).max(100).optional(),
    allowedCollections: z.array(z.string().trim().min(1)).max(200).optional(),
    blockedCollections: z.array(z.string().trim().min(1)).max(200).optional(),
    apiAllowlist: z.array(z.string().trim().min(1)).max(200).optional(),
    apiDenylist: z.array(z.string().trim().min(1)).max(200).optional(),
  });

export const McpToolInfoSchema: z.ZodType<RegisteredMcpToolInfo> = z.object({
  name: z.string(),
  source: z.enum(['builtin', 'extension']),
  description: z.string(),
  readOnly: z.boolean(),
});

function requireMcpPermission(action: 'read' | 'configure' | 'use') {
  return createMiddleware<AuthorizationEnv>(async (c, next) => {
    await c.get('authz').require({
      resource: { type: 'settings', id: MCP_SETTINGS_ID },
      action,
    });
    await next();
  });
}

export const mcpRoutes: AppApiRouteContribution<AppPluginApplication> =
  defineApiRoutes((app) => {
    const router = new Hono();
    const mcpTransportRouter = new Hono<AuthorizationEnv>();
    const mcpConfigRouter = new Hono<AuthorizationEnv>();

    const auth = app.container.resolve(authenticationToken);
    const authorization = app.container.resolve(authorizationToken);
    const mcpService = app.container.resolve(mcpServerServiceToken);
    const database = app.container.resolve(databaseManagerToken);

    // What the tools of one request changed, read back by the audit of that request.
    const changed = new WeakMap<
      Request,
      { collection: string; key: string | number }[]
    >();

    const handleMcp = async (c: Context<AuthorizationEnv>) => {
      const authSession = (c as unknown as Context<AuthEnv>).get('auth');
      const userId = authSession?.user.id ?? 'anonymous';
      const idempotencyPrincipal = authSession
        ? `${app.appName || 'app'}:${authSession.user.id}`
        : undefined;
      return mcpService.handleStreamableHttp(c.req.raw, {
        userId,
        authorization: c.get('authz'),
        requestHeaders: c.req.raw.headers,
        database,
        app,
        idempotencyPrincipal,
        noteAuditTarget: (target) => {
          const targets = changed.get(c.req.raw) ?? [];
          targets.push(target);
          changed.set(c.req.raw, targets);
        },
      });
    };

    mcpTransportRouter.use(
      '*',
      // A scoped or service-account key may come through here: each tool authorizes what it does, within the key's scope.
      auth.required({ scopedKeys: true }),
      authorization.middleware(),
      requireMcpPermission('use'),
    );
    mcpTransportRouter.post(
      '/',
      describeRoute({ hide: true }),
      describeAudit({
        resource: 'mcpServer',
        action: 'rpc',
        captureBody: false,
        resolveTargets: (_result, c) => {
          const targets = changed.get(c.req.raw);
          return targets && { targets };
        },
      }),
      handleMcp,
    );
    mcpTransportRouter.get('/', describeRoute({ hide: true }), handleMcp);
    mcpTransportRouter.delete('/', describeRoute({ hide: true }), handleMcp);

    mcpConfigRouter.use('*', auth.required(), authorization.middleware());
    mcpConfigRouter.get(
      '/configuration',
      requireMcpPermission('read'),
      describeRoute({
        tags: ['McpServer'],
        summary: 'Get MCP server configuration',
        operationId: 'mcpServerGetConfiguration',
        responses: {
          '200': dataResponse(McpSettingsViewSchema),
          ...apiErrorResponses,
        },
      }),
      async (c) => c.json({ data: await mcpService.getSettings() }),
    );
    mcpConfigRouter.put(
      '/configuration',
      requireMcpPermission('configure'),
      describeRoute({
        tags: ['McpServer'],
        summary: 'Update MCP server configuration',
        operationId: 'mcpServerUpdateConfiguration',
        responses: {
          '200': dataResponse(McpSettingsViewSchema),
          ...apiErrorResponses,
        },
      }),
      describeAudit({
        resource: 'mcpServer',
        action: 'configure',
      }),
      apiValidator('json', McpSettingsPatchSchema),
      async (c) => {
        const updated = await mcpService.updateSettings(c.req.valid('json'));
        return c.json({ data: updated });
      },
    );
    mcpConfigRouter.get(
      '/tools',
      requireMcpPermission('read'),
      describeRoute({
        tags: ['McpServer'],
        summary: 'List registered MCP tools',
        operationId: 'mcpServerListTools',
        responses: {
          '200': listResponse(McpToolInfoSchema),
          ...apiErrorResponses,
        },
      }),
      (c) => {
        const tools = mcpService.listTools();
        return c.json({ data: tools, meta: { total: tools.length } });
      },
    );

    router.route('/mcp', mcpTransportRouter);
    router.route('/mcpServer', mcpConfigRouter);

    return router;
  });
