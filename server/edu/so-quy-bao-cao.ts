import type { DatabaseManager } from '@nocobase/db';

import { effectOn, type Fund, type Movement } from './so-quy.js';

/**
 * The monthly income and expense report of the cash book (L2-3). Pure rules plus one read of the entries, so the report
 * can be tested without the routes.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

const num = (value: unknown): number => Number(value);
const text = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'bigint'
      ? String(value)
      : '';

/** An entry as the report reads it. */
export interface ReportEntry extends Movement {
  readonly id: number;
  readonly danhMuc: string;
  readonly ngay: string;
}

export interface FundSummary {
  readonly quyId: number;
  readonly ten: string;
  readonly loai: string;
  readonly dauKy: number;
  readonly thu: number;
  readonly chi: number;
  readonly chuyenDen: number;
  readonly chuyenDi: number;
  readonly cuoiKy: number;
}

export interface CategoryTotal {
  readonly loai: 'thu' | 'chi';
  readonly danhMuc: string;
  readonly tong: number;
}

export interface MonthReport {
  readonly thang: string;
  readonly quy: readonly FundSummary[];
  readonly danhMuc: readonly CategoryTotal[];
  readonly tongThu: number;
  readonly tongChi: number;
  readonly chenhLech: number;
}

/**
 * The income and expense of one month over the given funds, from entries that were not cancelled. A transfer moves money
 * between funds and is neither income nor expense, so it is in the fund lines only. A fund's opening balance of the
 * month is its opening balance plus every entry dated before the month; the closing balance adds the month's entries, so
 * it equals the balance of the fund on the last day of the month.
 */
export function summarizeMonth(
  funds: readonly Fund[],
  entries: readonly ReportEntry[],
  thang: string,
): MonthReport {
  const first = `${thang}-01`;
  const last = `${thang}-31`;
  const lines: FundSummary[] = [];
  for (const fund of funds) {
    // A fund that starts after the month has nothing to report in it.
    if (fund.ngayBatDau > last) continue;
    let dauKy = fund.soDuDau;
    let thu = 0;
    let chi = 0;
    let chuyenDen = 0;
    let chuyenDi = 0;
    for (const entry of entries) {
      if (entry.ngay < fund.ngayBatDau || entry.ngay > last) continue;
      const delta = effectOn(entry, fund.id);
      if (delta === 0) continue;
      if (entry.ngay < first) dauKy += delta;
      else if (entry.loai === 'thu') thu += delta;
      else if (entry.loai === 'chi') chi += -delta;
      else if (delta > 0) chuyenDen += delta;
      else chuyenDi += -delta;
    }
    lines.push({
      quyId: fund.id,
      ten: fund.ten,
      loai: fund.loai,
      dauKy,
      thu,
      chi,
      chuyenDen,
      chuyenDi,
      cuoiKy: dauKy + thu - chi + chuyenDen - chuyenDi,
    });
  }
  const reported = new Set(lines.map((line) => line.quyId));
  const categories = new Map<string, CategoryTotal>();
  for (const entry of entries) {
    if (entry.ngay < first || entry.ngay > last) continue;
    if (entry.loai !== 'thu' && entry.loai !== 'chi') continue;
    if (!reported.has(entry.quyId)) continue;
    const key = `${entry.loai}:${entry.danhMuc}`;
    const current = categories.get(key);
    categories.set(key, {
      loai: entry.loai,
      danhMuc: entry.danhMuc,
      tong: (current?.tong ?? 0) + entry.soTien,
    });
  }
  const tongThu = lines.reduce((sum, line) => sum + line.thu, 0);
  const tongChi = lines.reduce((sum, line) => sum + line.chi, 0);
  return {
    thang,
    quy: lines,
    danhMuc: [...categories.values()].sort(
      (a, b) => a.loai.localeCompare(b.loai) || b.tong - a.tong,
    ),
    tongThu,
    tongChi,
    chenhLech: tongThu - tongChi,
  };
}

/** The entries (not cancelled, dated up to the end of the month) of the given funds, each once. */
export async function reportEntriesOf(
  query: Query,
  fundIds: readonly number[],
  thang: string,
): Promise<ReportEntry[]> {
  if (!fundIds.length) return [];
  const out = new Map<number, ReportEntry>();
  for (const side of ['quyId', 'quyDenId'] as const) {
    const rows = await query
      .selectFrom('eduSoQuy')
      .select(['id', 'loai', 'quyId', 'quyDenId', 'soTien', 'danhMuc', 'ngay'])
      .where('trangThai', '=', 'da_ghi')
      .where(side, 'in', [...fundIds])
      .where('ngay', '<=', `${thang}-31`)
      .execute();
    for (const row of rows)
      out.set(num(row.id), {
        id: num(row.id),
        loai: text(row.loai),
        quyId: num(row.quyId),
        quyDenId:
          row.quyDenId === null || row.quyDenId === undefined
            ? null
            : num(row.quyDenId),
        soTien: num(row.soTien),
        danhMuc: text(row.danhMuc),
        ngay: text(row.ngay),
      });
  }
  return [...out.values()];
}
