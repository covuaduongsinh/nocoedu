import { authorizationToken } from '@nocobase/app-plugin-authorization';
import {
  apiDocsToken,
  executeIdempotentMutation,
} from '@nocobase/app-server/router';
import { AuthorizationDeniedError } from '@nocobase/authorization/core';
import {
  isUniqueConstraintViolation,
  RepositoryError,
  type DatabaseConnection,
  type RepositoryPolicy,
} from '@nocobase/db';
import { z } from 'zod';

import type {
  McpSettingsSnapshot,
  McpToolContext,
  McpToolDefinition,
} from '../tokens.js';
import {
  McpFilterInputSchema,
  McpIncludeSchema,
  McpSortInputSchema,
  parseRecordId,
  serializeValue,
  toFilterAst,
  toSelectAst,
  toSortAst,
} from './mcp-filters.js';
import {
  DEFAULT_API_DENYLIST,
  DEFAULT_BLOCKED_COLLECTIONS,
} from './mcp-settings.js';

const OperationSchema = z
  .object({
    resource: z.string().min(1).max(120),
    action: z.string().min(1).max(80),
  })
  .optional();

class McpPermissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'McpPermissionError';
  }
}

function defineTool<TInput extends z.ZodTypeAny>(
  def: McpToolDefinition<TInput>,
): McpToolDefinition {
  return def;
}

function normalizeCollectionSet(items: readonly string[]): Set<string> {
  return new Set(items.map((item) => item.trim()).filter(Boolean));
}

function isCollectionBlocked(
  name: string,
  settings: McpSettingsSnapshot,
): boolean {
  const blocked = normalizeCollectionSet([
    ...DEFAULT_BLOCKED_COLLECTIONS,
    ...settings.blockedCollections,
  ]);
  if (blocked.has(name)) return true;
  if (settings.allowedCollections.length > 0) {
    const allowed = normalizeCollectionSet(settings.allowedCollections);
    return !allowed.has(name);
  }
  return false;
}

function normalizeApiPath(rawPath: string): string | null {
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith('/')) return null;
  if (
    trimmed.includes('..') ||
    trimmed.includes('\\') ||
    trimmed.includes('://')
  ) {
    return null;
  }
  const [pathname, query] = trimmed.split('?', 2);
  if (!pathname) return null;
  const normalizedPath = pathname.startsWith('/api/')
    ? pathname
    : pathname === '/api'
      ? '/api/'
      : `/api${pathname}`;
  if (normalizedPath.includes('//')) return null;
  // The denylist compares the text, so the path must be exactly what the router will see: no percent-encoding, and
  // nothing the URL parser would rewrite (`.` segments, tabs, newlines, a fragment).
  if (
    normalizedPath.includes('%') ||
    new URL(normalizedPath, 'http://internal').pathname !== normalizedPath
  ) {
    return null;
  }
  return query ? `${normalizedPath}?${query}` : normalizedPath;
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  const normalizedPrefix = prefix.trim().toLowerCase();
  if (!normalizedPrefix) return false;
  const lowerPath = pathname.toLowerCase();
  return (
    lowerPath === normalizedPrefix ||
    lowerPath.startsWith(`${normalizedPrefix}/`) ||
    lowerPath.startsWith(`${normalizedPrefix}?`)
  );
}

function isApiPathAllowed(
  fullPath: string,
  settings: McpSettingsSnapshot,
): { allowed: boolean; reason?: string } {
  const pathname = fullPath.split('?', 1)[0] ?? fullPath;
  const denylist = [...DEFAULT_API_DENYLIST, ...settings.apiDenylist];
  if (denylist.some((prefix) => matchesPrefix(pathname, prefix))) {
    return {
      allowed: false,
      reason: `Endpoint "${pathname}" is blocked by MCP security denylist.`,
    };
  }
  if (settings.apiAllowlist.length > 0) {
    const ok = settings.apiAllowlist.some((prefix) =>
      matchesPrefix(pathname, prefix),
    );
    if (!ok) {
      return {
        allowed: false,
        reason: `Endpoint "${pathname}" is not included in apiAllowlist.`,
      };
    }
  }
  return { allowed: true };
}

async function resolveCollectionPolicy(
  context: McpToolContext,
  collection: string,
  operation?: { resource: string; action: string },
): Promise<RepositoryPolicy> {
  if (!context.app.container.has(authorizationToken)) {
    return { read: true, create: true, update: true, delete: true };
  }
  const authz = context.app.container.resolve(authorizationToken);
  return authz.database.policyFor(collection, context.authorization, operation);
}

function formatToolError(error: unknown): {
  ok: false;
  code: string;
  message: string;
} {
  if (
    error instanceof McpPermissionError ||
    error instanceof AuthorizationDeniedError
  ) {
    return {
      ok: false,
      code: 'PERMISSION_DENIED',
      message: error.message || 'Permission denied.',
    };
  }
  if (error instanceof RepositoryError) {
    return {
      ok: false,
      code: error.code,
      message: error.message,
    };
  }
  if (isUniqueConstraintViolation(error)) {
    return {
      ok: false,
      code: 'ALREADY_EXISTS',
      message: 'A record with the same unique key already exists.',
    };
  }
  return {
    ok: false,
    code: 'INTERNAL_ERROR',
    message: error instanceof Error ? error.message : String(error),
  };
}

async function runWithOptionalIdempotency<T>(
  context: McpToolContext,
  idempotencyKey: string | undefined,
  operation: string,
  input: unknown,
  authorize: () => void | Promise<void>,
  execute: (connection: DatabaseConnection) => Promise<T>,
): Promise<{ data: T; replayed: boolean }> {
  const rootConnection = context.database.connection();
  if (idempotencyKey && context.idempotencyPrincipal) {
    const result = await executeIdempotentMutation({
      connection: rootConnection,
      key: idempotencyKey,
      principal: context.idempotencyPrincipal,
      operation,
      input,
      authorize,
      authorizeReplay: authorize,
      execute,
    });
    return result;
  }
  await authorize();
  const data = await context.database.transaction(async (tx) => execute(tx));
  return { data, replayed: false };
}

export function createBuiltinMcpTools(
  getSettings: () => Promise<McpSettingsSnapshot>,
): Record<string, McpToolDefinition> {
  const ensureEnabled = async () => {
    const settings = await getSettings();
    if (!settings.enabled) {
      throw new Error('MCP server is currently disabled by administrator.');
    }
    return settings;
  };

  return {
    nb_list_collections: defineTool({
      description:
        'List NocoBase 3 collections that the current API key user is permitted to read.',
      readOnlyHint: true,
      inputSchema: z.object({
        search: z.string().trim().max(100).optional(),
        limit: z.number().int().min(1).max(100).default(50),
      }),
      execute: async (input, context) => {
        const settings = await ensureEnabled();
        const page = await context.database.collections().list({ limit: 500 });
        const searchLower = input.search?.toLowerCase();
        const results: {
          name: string;
          kind: string;
          title: string | null;
          description: string | null;
        }[] = [];

        for (const col of page.items) {
          if (isCollectionBlocked(col.name, settings)) continue;
          if (searchLower) {
            const hay =
              `${col.name} ${col.title ?? ''} ${col.description ?? ''}`.toLowerCase();
            if (!hay.includes(searchLower)) continue;
          }
          const policy = await resolveCollectionPolicy(context, col.name);
          if (policy.read === false) continue;
          results.push({
            name: col.name,
            kind: col.kind,
            title: col.title ?? null,
            description: col.description ?? null,
          });
          if (results.length >= input.limit) break;
        }

        return {
          ok: true,
          total: results.length,
          collections: results,
        };
      },
    }),

    nb_describe_collection: defineTool({
      description:
        'Inspect fields, types, enum values, and relations of a NocoBase 3 collection.',
      readOnlyHint: true,
      inputSchema: z.object({
        collection: z.string().min(1).max(120),
        operation: OperationSchema,
      }),
      execute: async (input, context) => {
        const settings = await ensureEnabled();
        if (isCollectionBlocked(input.collection, settings)) {
          return {
            ok: false,
            code: 'COLLECTION_BLOCKED',
            message: `Collection "${input.collection}" is not exposed over MCP.`,
          };
        }
        const policy = await resolveCollectionPolicy(
          context,
          input.collection,
          input.operation,
        );
        if (policy.read === false) {
          return {
            ok: false,
            code: 'PERMISSION_DENIED',
            message: `No read permission on collection "${input.collection}".`,
          };
        }

        const [definition, physical] = await Promise.all([
          context.database.collections().get(input.collection),
          context.database.collections().getPhysical(input.collection),
        ]);
        if (!definition) {
          return {
            ok: false,
            code: 'NOT_FOUND',
            message: `Collection "${input.collection}" does not exist.`,
          };
        }

        const allowedFields =
          typeof policy.read === 'object' && Array.isArray(policy.read.fields)
            ? new Set(policy.read.fields)
            : null;

        const fields = (definition.fields ?? [])
          .filter((field) => !allowedFields || allowedFields.has(field.name))
          .map((field) => ({
            name: field.name,
            type: field.type,
            title: field.title ?? null,
            nullable: field.nullable ?? true,
            primaryKey: Boolean(field.primaryKey),
            unique: Boolean(field.unique),
            ...('values' in field && Array.isArray(field.values)
              ? { values: field.values }
              : {}),
            ...(field.target ? { target: field.target } : {}),
            ...(field.foreignKey ? { foreignKey: field.foreignKey } : {}),
          }));

        return {
          ok: true,
          collection: {
            name: definition.name ?? input.collection,
            tableName: physical?.tableName ?? null,
            kind: definition.kind ?? 'table',
            title: definition.title ?? null,
            description: definition.description ?? null,
            fields,
          },
        };
      },
    }),

    nb_query_records: defineTool({
      description:
        'Query records from a NocoBase 3 collection with filtering, sorting, field selection, relation includes, and pagination, strictly enforced by user permissions.',
      readOnlyHint: true,
      inputSchema: z.object({
        collection: z.string().min(1).max(120),
        filter: McpFilterInputSchema.optional(),
        sort: McpSortInputSchema.optional(),
        fields: z.array(z.string().min(1).max(120)).max(60).optional(),
        includes: z.array(McpIncludeSchema).max(10).optional(),
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(1).max(100).default(20),
        operation: OperationSchema,
      }),
      execute: async (input, context) => {
        const settings = await ensureEnabled();
        if (isCollectionBlocked(input.collection, settings)) {
          return {
            ok: false,
            code: 'COLLECTION_BLOCKED',
            message: `Collection "${input.collection}" is not exposed over MCP.`,
          };
        }

        try {
          const policy = await resolveCollectionPolicy(
            context,
            input.collection,
            input.operation,
          );
          if (policy.read === false) {
            return {
              ok: false,
              code: 'PERMISSION_DENIED',
              message: `No read permission on collection "${input.collection}".`,
            };
          }

          const pageSize = Math.min(input.pageSize, settings.maxPageSize);
          const offset = (input.page - 1) * pageSize;
          const filter = toFilterAst(input.filter);
          const sort = toSortAst(input.sort);
          const select = toSelectAst(input.fields, input.includes);

          const repo = context.database
            .repository(input.collection)
            .withPolicy(policy);
          const [rows, total] = await Promise.all([
            repo.findMany({
              ...(filter ? { filter } : {}),
              ...(sort ? { sort } : {}),
              ...(select ? { select } : {}),
              limit: pageSize,
              offset,
            }),
            repo.count(filter ? { filter } : undefined),
          ]);

          return {
            ok: true,
            collection: input.collection,
            meta: {
              page: input.page,
              pageSize,
              total: Number(total) || 0,
            },
            items: rows.map((row) => serializeValue(row)),
          };
        } catch (error) {
          return formatToolError(error);
        }
      },
    }),

    nb_get_record: defineTool({
      description:
        'Fetch a single record by its primary key ID from a NocoBase 3 collection.',
      readOnlyHint: true,
      inputSchema: z.object({
        collection: z.string().min(1).max(120),
        id: z.union([z.string().min(1), z.number().int()]),
        fields: z.array(z.string().min(1).max(120)).max(60).optional(),
        includes: z.array(McpIncludeSchema).max(10).optional(),
        operation: OperationSchema,
      }),
      execute: async (input, context) => {
        const settings = await ensureEnabled();
        if (isCollectionBlocked(input.collection, settings)) {
          return {
            ok: false,
            code: 'COLLECTION_BLOCKED',
            message: `Collection "${input.collection}" is not exposed over MCP.`,
          };
        }

        try {
          const policy = await resolveCollectionPolicy(
            context,
            input.collection,
            input.operation,
          );
          if (policy.read === false) {
            return {
              ok: false,
              code: 'PERMISSION_DENIED',
              message: `No read permission on collection "${input.collection}".`,
            };
          }

          const select = toSelectAst(input.fields, input.includes);
          const repo = context.database
            .repository(input.collection)
            .withPolicy(policy);
          const record = await repo.findOne({
            filter: { id: parseRecordId(input.id) },
            ...(select ? { select } : {}),
          });

          return {
            ok: true,
            found: Boolean(record),
            record: record ? serializeValue(record) : null,
          };
        } catch (error) {
          return formatToolError(error);
        }
      },
    }),

    nb_create_record: defineTool({
      description:
        'Create a new record in a NocoBase 3 collection (requires readOnly=false and allowCreate=true). Supports dryRun and idempotencyKey.',
      readOnlyHint: false,
      destructiveHint: false,
      inputSchema: z.object({
        collection: z.string().min(1).max(120),
        values: z.record(z.string(), z.unknown()),
        fields: z.array(z.string().min(1).max(120)).max(60).optional(),
        idempotencyKey: z.string().min(16).max(120).optional(),
        dryRun: z.boolean().default(false),
        operation: OperationSchema,
      }),
      execute: async (input, context) => {
        const settings = await ensureEnabled();
        if (settings.readOnly || !settings.allowCreate) {
          return {
            ok: false,
            code: 'WRITE_DISABLED',
            message:
              'Record creation over MCP is disabled (readOnly or allowCreate=false).',
          };
        }
        if (isCollectionBlocked(input.collection, settings)) {
          return {
            ok: false,
            code: 'COLLECTION_BLOCKED',
            message: `Collection "${input.collection}" is not exposed over MCP.`,
          };
        }

        try {
          const policy = await resolveCollectionPolicy(
            context,
            input.collection,
            input.operation,
          );
          if (policy.create === false) {
            return {
              ok: false,
              code: 'PERMISSION_DENIED',
              message: `No create permission on collection "${input.collection}".`,
            };
          }
          if (input.dryRun) {
            return {
              ok: true,
              dryRun: true,
              collection: input.collection,
              values: input.values,
            };
          }

          const select = toSelectAst(input.fields);
          const result = await runWithOptionalIdempotency(
            context,
            input.idempotencyKey,
            `mcp:${input.collection}:createOne`,
            { collection: input.collection, values: input.values },
            () => {
              if (policy.create === false) {
                throw new McpPermissionError('Create permission denied.');
              }
            },
            async (tx) => {
              const created = await tx
                .repository(input.collection)
                .withPolicy(policy)
                .createOne({
                  values: input.values as Record<string, never>,
                  ...(select ? { select } : {}),
                });
              return serializeValue(created.record);
            },
          );

          return {
            ok: true,
            replayed: result.replayed,
            record: result.data,
          };
        } catch (error) {
          return formatToolError(error);
        }
      },
    }),

    nb_update_record: defineTool({
      description:
        'Update an existing record by ID in a NocoBase 3 collection (requires readOnly=false and allowUpdate=true). Supports dryRun and idempotencyKey.',
      readOnlyHint: false,
      destructiveHint: false,
      inputSchema: z.object({
        collection: z.string().min(1).max(120),
        id: z.union([z.string().min(1), z.number().int()]),
        values: z.record(z.string(), z.unknown()),
        fields: z.array(z.string().min(1).max(120)).max(60).optional(),
        idempotencyKey: z.string().min(16).max(120).optional(),
        dryRun: z.boolean().default(false),
        operation: OperationSchema,
      }),
      execute: async (input, context) => {
        const settings = await ensureEnabled();
        if (settings.readOnly || !settings.allowUpdate) {
          return {
            ok: false,
            code: 'WRITE_DISABLED',
            message:
              'Record updates over MCP is disabled (readOnly or allowUpdate=false).',
          };
        }
        if (isCollectionBlocked(input.collection, settings)) {
          return {
            ok: false,
            code: 'COLLECTION_BLOCKED',
            message: `Collection "${input.collection}" is not exposed over MCP.`,
          };
        }

        try {
          const policy = await resolveCollectionPolicy(
            context,
            input.collection,
            input.operation,
          );
          if (policy.update === false) {
            return {
              ok: false,
              code: 'PERMISSION_DENIED',
              message: `No update permission on collection "${input.collection}".`,
            };
          }
          if (input.dryRun) {
            return {
              ok: true,
              dryRun: true,
              collection: input.collection,
              id: String(input.id),
              values: input.values,
            };
          }

          const recordId = parseRecordId(input.id);
          const select = toSelectAst(input.fields);
          const result = await runWithOptionalIdempotency(
            context,
            input.idempotencyKey,
            `mcp:${input.collection}:updateOne:${String(recordId)}`,
            {
              collection: input.collection,
              id: String(recordId),
              values: input.values,
            },
            () => {
              if (policy.update === false) {
                throw new McpPermissionError('Update permission denied.');
              }
            },
            async (tx) => {
              const updated = await tx
                .repository(input.collection)
                .withPolicy(policy)
                .updateOne({
                  filter: { id: recordId },
                  values: input.values as Record<string, never>,
                  ...(select ? { select } : {}),
                });
              return serializeValue(updated.record);
            },
          );

          return {
            ok: true,
            replayed: result.replayed,
            record: result.data,
          };
        } catch (error) {
          return formatToolError(error);
        }
      },
    }),

    nb_delete_record: defineTool({
      description:
        'Delete a record by ID from a NocoBase 3 collection (requires readOnly=false and allowDelete=true). Supports dryRun and idempotencyKey.',
      readOnlyHint: false,
      destructiveHint: true,
      inputSchema: z.object({
        collection: z.string().min(1).max(120),
        id: z.union([z.string().min(1), z.number().int()]),
        idempotencyKey: z.string().min(16).max(120).optional(),
        dryRun: z.boolean().default(false),
        operation: OperationSchema,
      }),
      execute: async (input, context) => {
        const settings = await ensureEnabled();
        if (settings.readOnly || !settings.allowDelete) {
          return {
            ok: false,
            code: 'DELETE_DISABLED',
            message:
              'Record deletion over MCP is disabled (readOnly or allowDelete=false).',
          };
        }
        if (isCollectionBlocked(input.collection, settings)) {
          return {
            ok: false,
            code: 'COLLECTION_BLOCKED',
            message: `Collection "${input.collection}" is not exposed over MCP.`,
          };
        }

        try {
          const policy = await resolveCollectionPolicy(
            context,
            input.collection,
            input.operation,
          );
          if (policy.delete === false) {
            return {
              ok: false,
              code: 'PERMISSION_DENIED',
              message: `No delete permission on collection "${input.collection}".`,
            };
          }
          if (input.dryRun) {
            return {
              ok: true,
              dryRun: true,
              collection: input.collection,
              id: String(input.id),
            };
          }

          const recordId = parseRecordId(input.id);
          const result = await runWithOptionalIdempotency(
            context,
            input.idempotencyKey,
            `mcp:${input.collection}:deleteOne:${String(recordId)}`,
            { collection: input.collection, id: String(recordId) },
            () => {
              if (policy.delete === false) {
                throw new McpPermissionError('Delete permission denied.');
              }
            },
            async (tx) => {
              const deleted = await tx
                .repository(input.collection)
                .withPolicy(policy)
                .deleteOne({
                  filter: { id: recordId },
                });
              return { deleted: deleted.deleted };
            },
          );

          return {
            ok: true,
            replayed: result.replayed,
            ...result.data,
          };
        } catch (error) {
          return formatToolError(error);
        }
      },
    }),

    nb_list_api_endpoints: defineTool({
      description:
        'Search and paginate NocoBase 3 OpenAPI endpoints without flooding the model context.',
      readOnlyHint: true,
      inputSchema: z.object({
        tag: z.string().trim().max(80).optional(),
        method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).optional(),
        pathPrefix: z.string().trim().max(120).optional(),
        search: z.string().trim().max(100).optional(),
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(1).max(50).default(20),
      }),
      execute: async (input, context) => {
        const settings = await ensureEnabled();
        if (!context.app.container.has(apiDocsToken)) {
          return {
            ok: false,
            code: 'UNAVAILABLE',
            message: 'OpenAPI document service is not registered in this app.',
          };
        }
        const apiDocs = context.app.container.resolve(apiDocsToken);
        const doc = await apiDocs.getDocument();
        const paths = doc.paths ?? {};
        const denylist = [...DEFAULT_API_DENYLIST, ...settings.apiDenylist];
        const items: {
          method: string;
          path: string;
          operationId: string | null;
          summary: string | null;
          tags: readonly string[];
        }[] = [];

        for (const [pathKey, pathItem] of Object.entries(paths)) {
          if (!pathItem || typeof pathItem !== 'object') continue;
          if (denylist.some((prefix) => matchesPrefix(pathKey, prefix))) {
            continue;
          }
          if (
            input.pathPrefix &&
            !pathKey.toLowerCase().startsWith(input.pathPrefix.toLowerCase())
          ) {
            continue;
          }
          for (const methodName of [
            'get',
            'post',
            'put',
            'patch',
            'delete',
          ] as const) {
            const upperMethod = methodName.toUpperCase();
            if (input.method && input.method !== upperMethod) continue;
            const op = pathItem[methodName];
            if (!op || typeof op !== 'object') continue;
            const opTags = Array.isArray(op.tags)
              ? op.tags.filter((t): t is string => typeof t === 'string')
              : [];
            if (
              input.tag &&
              !opTags.some((t) => t.toLowerCase() === input.tag!.toLowerCase())
            ) {
              continue;
            }
            if (input.search) {
              const hay =
                `${upperMethod} ${pathKey} ${op.operationId ?? ''} ${op.summary ?? ''}`.toLowerCase();
              if (!hay.includes(input.search.toLowerCase())) continue;
            }
            items.push({
              method: upperMethod,
              path: pathKey,
              operationId:
                typeof op.operationId === 'string' ? op.operationId : null,
              summary: typeof op.summary === 'string' ? op.summary : null,
              tags: opTags,
            });
          }
        }

        const start = (input.page - 1) * input.pageSize;
        const sliced = items.slice(start, start + input.pageSize);
        return {
          ok: true,
          meta: {
            page: input.page,
            pageSize: input.pageSize,
            total: items.length,
          },
          endpoints: sliced,
        };
      },
    }),

    nb_call_api: defineTool({
      description:
        'Call an internal NocoBase 3 /api/... endpoint as the authenticated API key user. Blocked paths (auth/apiKeys/users/mcp) are always denied.',
      readOnlyHint: false,
      inputSchema: z.object({
        method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
        path: z.string().min(1).max(500),
        body: z.unknown().optional(),
        idempotencyKey: z.string().min(16).max(120).optional(),
      }),
      execute: async (input, context) => {
        const settings = await ensureEnabled();
        if (!settings.allowApiCall) {
          return {
            ok: false,
            code: 'API_CALL_DISABLED',
            message: 'nb_call_api is disabled by administrator.',
          };
        }
        if (settings.readOnly && input.method !== 'GET') {
          return {
            ok: false,
            code: 'READ_ONLY',
            message: `Method ${input.method} is blocked while MCP server is in readOnly mode.`,
          };
        }
        const normalized = normalizeApiPath(input.path);
        if (!normalized) {
          return {
            ok: false,
            code: 'INVALID_PATH',
            message:
              'Path must be a safe relative /api/... path without protocol or traversal.',
          };
        }
        const check = isApiPathAllowed(normalized, settings);
        if (!check.allowed) {
          return {
            ok: false,
            code: 'PATH_DENIED',
            message: check.reason ?? 'Path is denied.',
          };
        }

        const targetRouter = context.app.apiRouter ?? context.app.router;
        if (!targetRouter) {
          return {
            ok: false,
            code: 'UNAVAILABLE',
            message: 'Internal HTTP router is not available.',
          };
        }

        const forwardPath = context.app.apiRouter
          ? normalized.replace(/^\/api(?=\/|$)/, '') || '/'
          : normalized;

        const headers = new Headers();
        const apiKey = context.requestHeaders.get('x-api-key');
        const authorization = context.requestHeaders.get('authorization');
        const cookie = context.requestHeaders.get('cookie');
        if (apiKey) headers.set('x-api-key', apiKey);
        if (authorization) headers.set('authorization', authorization);
        if (cookie) headers.set('cookie', cookie);
        if (input.idempotencyKey) {
          headers.set('Idempotency-Key', input.idempotencyKey);
        }

        let bodyText: string | undefined;
        if (input.method !== 'GET' && input.body !== undefined) {
          headers.set('content-type', 'application/json');
          bodyText = JSON.stringify(input.body);
        }

        const internalReq = new Request(`http://internal${forwardPath}`, {
          method: input.method,
          headers,
          ...(bodyText !== undefined ? { body: bodyText } : {}),
        });
        const response = await targetRouter.fetch(internalReq);
        const text = await response.text();
        let parsed: unknown = text;
        if (text) {
          try {
            parsed = JSON.parse(text) as unknown;
          } catch {
            parsed = text;
          }
        }

        return {
          ok: response.ok,
          status: response.status,
          data: parsed,
        };
      },
    }),
  };
}
