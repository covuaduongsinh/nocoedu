import type { AuthorizationContext } from '@nocobase/authorization/core';
import type { DatabaseManager } from '@nocobase/db';

import {
  generateEduReport,
  type EduReport,
  type ReportInputType,
} from './bao-cao.js';
import { todayVn } from './so-du.js';

/**
 * The branches side by side (V-20): one month next to the month before it. No figure is worked out here — each is read
 * from the report that owns it, so it always matches what that report shows; `nguon` names it for the link back.
 * Without a month asked for, the last whole month is taken. No target and no profit or loss.
 */
const FIGURES = [
  { ma: 'dangHoc', nguon: 'kpiGiuChan' },
  { ma: 'moi', nguon: 'kpiGiuChan' },
  { ma: 'roi', nguon: 'kpiGiuChan' },
  { ma: 'giuChan', nguon: 'kpiGiuChan' },
  { ma: 'doanhThu', nguon: 'doanhThu' },
] as const;

const NAMES: Record<(typeof FIGURES)[number]['ma'], string> = {
  dangHoc: 'Đang học',
  moi: 'Mới',
  roi: 'Rời',
  giuChan: 'Giữ chân (%)',
  doanhThu: 'Doanh thu (đồng)',
};

export function monthBefore(month: string): string {
  const [year, number] = month.split('-').map(Number) as [number, number];
  return number === 1
    ? `${year - 1}-12`
    : `${year}-${String(number - 1).padStart(2, '0')}`;
}

export async function branchComparisonReport(
  database: DatabaseManager,
  authz: AuthorizationContext,
  input: ReportInputType,
): Promise<EduReport> {
  const month = input.denThang ?? monthBefore(todayVn().slice(0, 7));
  const before = monthBefore(month);
  const range = {
    tuThang: before,
    denThang: month,
    ...(input.coSoId ? { coSoId: input.coSoId } : {}),
  };
  const sources = {
    kpiGiuChan: await generateEduReport(database, authz, {
      loai: 'kpiGiuChan',
      ...range,
    }),
    doanhThu: await generateEduReport(database, authz, {
      loai: 'doanhThu',
      ...range,
    }),
  };
  const rows = FIGURES.flatMap((figure) => {
    const source = sources[figure.nguon].rows;
    const branches = [...new Set(source.map((row) => String(row.coSo)))];
    // A branch with no payment in a month took nothing; a missing retention figure stays unknown.
    const at = (coSo: string, thang: string) => {
      const row = source.find((r) => r.coSo === coSo && r.thang === thang);
      return row?.[figure.ma] ?? (figure.ma === 'doanhThu' ? 0 : null);
    };
    return branches.map((coSo) => ({
      ma: figure.ma,
      nguon: figure.nguon,
      chiSo: NAMES[figure.ma],
      coSo,
      kyNay: at(coSo, month),
      kyTruoc: at(coSo, before),
      thang: month,
    }));
  });
  return {
    columns: [
      { key: 'chiSo', label: 'Chỉ số' },
      { key: 'coSo', label: 'Cơ sở' },
      { key: 'kyNay', label: `Tháng ${month}` },
      { key: 'kyTruoc', label: `Tháng ${before}` },
    ],
    rows,
  };
}
