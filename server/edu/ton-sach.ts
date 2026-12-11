import type { DatabaseConnection } from '@nocobase/db';

import { asText } from './names.js';

/**
 * Books on the shelf of a branch (V-23). Nothing is stored as a total. A book that was never written down for a branch
 * has no figure there. Otherwise the figure starts at the last count (or at nothing, from the first entry), adds what
 * came in or moved since, and takes away the handouts of that branch since that moment which were not cancelled.
 * "Since" is a later day, or the same day written afterwards.
 */
export interface Stock {
  readonly sachId: number;
  readonly coSoId: number;
  readonly ton: number;
}

interface Moment {
  readonly ngay: string;
  readonly at: number;
}

const timeOf = (value: unknown): number =>
  value instanceof Date
    ? value.getTime()
    : typeof value === 'number'
      ? value
      : Date.parse(String(value));

const since = (moment: Moment, start: Moment): boolean =>
  moment.ngay > start.ngay ||
  (moment.ngay === start.ngay && moment.at >= start.at);

export async function stockOf(
  q: DatabaseConnection['query'],
  branches: readonly number[],
): Promise<Stock[]> {
  if (branches.length === 0) return [];
  const rows = await q
    .selectFrom('eduTonSach')
    .select(['id', 'sachId', 'coSoId', 'loai', 'soLuong', 'ngay', 'createdAt'])
    .where('coSoId', 'in', [...branches])
    .orderBy('id')
    .execute();
  const shelves = new Map<string, typeof rows>();
  for (const row of rows) {
    const key = `${Number(row.coSoId)}|${Number(row.sachId)}`;
    shelves.set(key, [...(shelves.get(key) ?? []), row]);
  }
  if (shelves.size === 0) return [];
  const handouts = await q
    .selectFrom('eduPhatSach')
    .select(['sachId', 'coSoId', 'ngay', 'createdAt', 'trangThai'])
    .where('coSoId', 'in', [...branches])
    .execute();
  const out: Stock[] = [];
  for (const [key, entries] of shelves) {
    const [coSoId = 0, sachId = 0] = key.split('|').map(Number);
    const counted = entries.map((row) => row.loai).lastIndexOf('kiem_ke');
    const from = Math.max(counted, 0);
    const first = entries[from];
    if (!first) continue;
    const start = { ngay: asText(first.ngay), at: timeOf(first.createdAt) };
    const entered = entries
      .slice(from)
      .reduce((total, row) => total + Number(row.soLuong), 0);
    const given = handouts.filter(
      (row) =>
        Number(row.coSoId) === coSoId &&
        Number(row.sachId) === sachId &&
        row.trangThai !== 'da_huy' &&
        since({ ngay: asText(row.ngay), at: timeOf(row.createdAt) }, start),
    ).length;
    out.push({ sachId, coSoId, ton: entered - given });
  }
  return out;
}
