import type { DatabaseManager } from '@nocobase/db';

import type { McpSettingsPatch, McpSettingsSnapshot } from '../tokens.js';

export const MCP_SETTINGS_COLLECTION = 'mcpServerSettings';
const DEFAULT_SETTINGS_KEY = 'default';

export const DEFAULT_BLOCKED_COLLECTIONS: readonly string[] = [
  'apikey',
  'session',
  'account',
  'verification',
  'mcpServerSettings',
  'mutationReceipts',
];

export const DEFAULT_API_DENYLIST: readonly string[] = [
  '/api/auth',
  '/api/apiKeys',
  '/api/systemApiKeys',
  '/api/users',
  '/api/mcp',
  '/api/mcpServer',
];

export const DEFAULT_MCP_SETTINGS: McpSettingsSnapshot = {
  enabled: true,
  readOnly: true,
  allowCreate: false,
  allowUpdate: false,
  allowDelete: false,
  allowApiCall: true,
  maxPageSize: 50,
  allowedCollections: [],
  blockedCollections: [...DEFAULT_BLOCKED_COLLECTIONS],
  apiAllowlist: [],
  apiDenylist: [...DEFAULT_API_DENYLIST],
  updatedAt: null,
};

function parseStringArray(
  value: unknown,
  fallback: readonly string[],
): string[] {
  let raw = value;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw) as unknown;
    } catch {
      return [...fallback];
    }
  }
  if (!Array.isArray(raw)) return [...fallback];
  return raw
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
}

function toSnapshot(
  row: Record<string, unknown> | undefined,
): McpSettingsSnapshot {
  if (!row) return { ...DEFAULT_MCP_SETTINGS };
  const updatedAtRaw = row.updatedAt;
  const updatedAt =
    updatedAtRaw instanceof Date
      ? updatedAtRaw.toISOString()
      : typeof updatedAtRaw === 'string'
        ? updatedAtRaw
        : null;
  const maxPageSize = Number(row.maxPageSize);
  return {
    enabled: row.enabled === undefined ? true : Boolean(row.enabled),
    readOnly: row.readOnly === undefined ? true : Boolean(row.readOnly),
    allowCreate: Boolean(row.allowCreate),
    allowUpdate: Boolean(row.allowUpdate),
    allowDelete: Boolean(row.allowDelete),
    allowApiCall:
      row.allowApiCall === undefined ? true : Boolean(row.allowApiCall),
    maxPageSize:
      Number.isFinite(maxPageSize) && maxPageSize >= 1 && maxPageSize <= 100
        ? Math.trunc(maxPageSize)
        : DEFAULT_MCP_SETTINGS.maxPageSize,
    allowedCollections: parseStringArray(row.allowedCollections, []),
    blockedCollections: parseStringArray(
      row.blockedCollections,
      DEFAULT_BLOCKED_COLLECTIONS,
    ),
    apiAllowlist: parseStringArray(row.apiAllowlist, []),
    apiDenylist: parseStringArray(row.apiDenylist, DEFAULT_API_DENYLIST),
    updatedAt,
  };
}

export class McpSettingsStore {
  private cached: McpSettingsSnapshot | undefined;

  constructor(
    private readonly getDatabase: () => DatabaseManager | undefined,
  ) {}

  invalidate(): void {
    this.cached = undefined;
  }

  async read(): Promise<McpSettingsSnapshot> {
    if (this.cached) return this.cached;
    const database = this.getDatabase();
    if (!database) {
      return { ...DEFAULT_MCP_SETTINGS };
    }
    try {
      const connection = database.connection();
      const row = await connection.query
        .selectFrom(MCP_SETTINGS_COLLECTION)
        .selectAll()
        .where('key', '=', DEFAULT_SETTINGS_KEY)
        .executeTakeFirst();
      const snapshot = toSnapshot(row);
      this.cached = snapshot;
      return snapshot;
    } catch {
      // Table may not be migrated yet in early startup or isolated tests.
      return { ...DEFAULT_MCP_SETTINGS };
    }
  }

  async save(patch: McpSettingsPatch): Promise<McpSettingsSnapshot> {
    const current = await this.read();
    const next: McpSettingsSnapshot = {
      enabled: patch.enabled ?? current.enabled,
      readOnly: patch.readOnly ?? current.readOnly,
      allowCreate: patch.allowCreate ?? current.allowCreate,
      allowUpdate: patch.allowUpdate ?? current.allowUpdate,
      allowDelete: patch.allowDelete ?? current.allowDelete,
      allowApiCall: patch.allowApiCall ?? current.allowApiCall,
      maxPageSize: patch.maxPageSize ?? current.maxPageSize,
      allowedCollections:
        patch.allowedCollections !== undefined
          ? [...patch.allowedCollections]
          : [...current.allowedCollections],
      blockedCollections:
        patch.blockedCollections !== undefined
          ? [...patch.blockedCollections]
          : [...current.blockedCollections],
      apiAllowlist:
        patch.apiAllowlist !== undefined
          ? [...patch.apiAllowlist]
          : [...current.apiAllowlist],
      apiDenylist:
        patch.apiDenylist !== undefined
          ? [...patch.apiDenylist]
          : [...current.apiDenylist],
      updatedAt: new Date().toISOString(),
    };

    const database = this.getDatabase();
    if (!database) {
      this.cached = next;
      return next;
    }

    const connection = database.connection();
    const now = new Date();
    const values = {
      key: DEFAULT_SETTINGS_KEY,
      enabled: next.enabled,
      readOnly: next.readOnly,
      allowCreate: next.allowCreate,
      allowUpdate: next.allowUpdate,
      allowDelete: next.allowDelete,
      allowApiCall: next.allowApiCall,
      maxPageSize: next.maxPageSize,
      allowedCollections: JSON.stringify(next.allowedCollections),
      blockedCollections: JSON.stringify(next.blockedCollections),
      apiAllowlist: JSON.stringify(next.apiAllowlist),
      apiDenylist: JSON.stringify(next.apiDenylist),
      updatedAt: now,
    };

    const existing = await connection.query
      .selectFrom(MCP_SETTINGS_COLLECTION)
      .select('id')
      .where('key', '=', DEFAULT_SETTINGS_KEY)
      .executeTakeFirst();

    if (existing) {
      await connection.query
        .updateTable(MCP_SETTINGS_COLLECTION)
        .set(values)
        .where('key', '=', DEFAULT_SETTINGS_KEY)
        .execute();
    } else {
      await connection.query
        .insertInto(MCP_SETTINGS_COLLECTION)
        .values(values)
        .execute();
    }

    this.cached = next;
    return next;
  }
}
