import type { ApiKeySummary } from '@nocobase/app-plugin-api-keys/client';
import { isExpired } from '@nocobase/app-plugin-api-keys/client';

/**
 * The key fields the page shows. `lastRequest` is when Better Auth last accepted the key (null until it is used); the
 * hash Better Auth stores as `key` never reaches the client, and neither does the secret after creation.
 */
export type KeyRow = Pick<
  ApiKeySummary,
  'id' | 'name' | 'prefix' | 'start' | 'enabled'
> & {
  readonly createdAt: Date | string;
  readonly expiresAt: Date | string | null;
  readonly lastRequest: Date | string | null;
};

export type KeyStatus = 'active' | 'expired' | 'disabled';

export function keyStatus(row: KeyRow, now = new Date()): KeyStatus {
  if (!row.enabled) return 'disabled';
  return isExpired(row.expiresAt, now) ? 'expired' : 'active';
}

/** The longest name `apiKey()` accepts (`maximumNameLength`, NocoBase default). */
export const MAX_NAME_LENGTH = 100;
/** Better Auth's `keyExpiration` window for a lifetime a client chooses, in days (its defaults). */
export const MIN_DAYS = 1;
export const MAX_DAYS = 365;
export const DEFAULT_DAYS = 365;
const SECONDS_PER_DAY = 24 * 60 * 60;

/** A whole number of days in the allowed window, or null. */
export function parseDays(text: string): number | null {
  if (!/^\d+$/u.test(text.trim())) return null;
  const days = Number(text);
  return days >= MIN_DAYS && days <= MAX_DAYS ? days : null;
}

export function daysToSeconds(days: number): number {
  return days * SECONDS_PER_DAY;
}

/**
 * The list endpoint answers `{ apiKeys, total }` (Better Auth 1.7); older releases answered a bare array. Only the
 * fields of `KeyRow` are kept, so nothing else the response might carry is held by the page.
 */
export function keyRows(data: unknown): KeyRow[] {
  const list = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && 'apiKeys' in data
      ? data.apiKeys
      : [];
  if (!Array.isArray(list)) return [];
  return (list as Record<string, unknown>[])
    .map((item) => ({
      id: String(item.id),
      name: typeof item.name === 'string' ? item.name : null,
      prefix: typeof item.prefix === 'string' ? item.prefix : null,
      start: typeof item.start === 'string' ? item.start : null,
      enabled: item.enabled !== false,
      createdAt: item.createdAt as Date | string,
      expiresAt: (item.expiresAt ?? null) as Date | string | null,
      lastRequest: (item.lastRequest ?? null) as Date | string | null,
    }))
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
}

/** The `code` of a Better Auth client error, which the page maps to its own wording; never its message. */
export function errorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}
