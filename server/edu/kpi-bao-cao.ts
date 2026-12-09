import type { AuthorizationContext } from '@nocobase/authorization/core';
import type { DatabaseManager } from '@nocobase/db';

import type { EduReport, ReportInputType } from './bao-cao.js';
import { policiesForAuthz } from './bao-cao.js';
import {
  COUNTED_STATUSES,
  computeKpi,
  MAX_KPI_MONTHS,
  monthsFrom,
  type KpiMonth,
  type MonthlyPresence,
} from './kpi.js';
import { asText } from './names.js';
import { todayVn } from './so-du.js';
import { eduError } from '../routes/edu-support.js';

/**
 * The retention report (D1-03a): `kpiGiuChan` of `/baoCao/xem`, so the gate, the CSV export and its log are the ones
 * of every report. Rows are split by the branch and class of the SESSION (not the branch the student belongs to today),
 * and counted over the sessions the caller's own `edu.buoiHoc` policy reaches; attendance is read through
 * `edu.diemDanh` `view`, which a caller without it cannot pass. The definitions are in `./kpi.ts`.
 */
const num = (value: unknown): number => Number(value);

interface Reader {
  groupBy(input: unknown): Promise<Record<string, unknown>[]>;
}

const monthOf = (today: string, back: number): string => {
  let [year, month] = today.slice(0, 7).split('-').map(Number) as [
    number,
    number,
  ];
  month -= back;
  while (month < 1) {
    month += 12;
    year -= 1;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
};

export async function kpiReport(
  database: DatabaseManager,
  authz: AuthorizationContext,
  input: ReportInputType,
): Promise<EduReport> {
  const today = todayVn();
  const to = input.denThang ?? today.slice(0, 7);
  const from = input.tuThang ?? monthOf(to + '-01', 11);
  if (from > to || monthsFrom(from, to).length > MAX_KPI_MONTHS) {
    throw eduError(
      'INVALID_ARGUMENT',
      'EDU_KPI_RANGE',
      `Ask for at most ${MAX_KPI_MONTHS} months, the first before the last.`,
      'tuThang',
    );
  }
  const q = database.connection().query;
  const sessionPolicy = (await policiesForAuthz(authz, 'edu.buoiHoc', 'view'))
    .eduBuoiHoc;
  const attendancePolicy = (
    await policiesForAuthz(authz, 'edu.diemDanh', 'view')
  ).eduDiemDanh;
  if (!sessionPolicy || !attendancePolicy) {
    throw eduError(
      'PERMISSION_DENIED',
      'EDU_PERMISSION_DENIED',
      'This report is not allowed.',
    );
  }

  const classes = await q
    .selectFrom('eduLop')
    .select(['id', 'coSoId'])
    .execute();
  const branchOfClass = new Map(classes.map((c) => [num(c.id), num(c.coSoId)]));
  const reach = (await (
    database
      .repository('eduBuoiHoc')
      .withPolicy(sessionPolicy) as unknown as Reader
  ).groupBy({
    by: ['lopId'],
    aggregate: (a: { count: () => unknown }) => ({ n: a.count() }),
  })) as { lopId: unknown }[];
  const lopIds = reach
    .map((row) => num(row.lopId))
    .filter(
      (id) =>
        branchOfClass.has(id) &&
        (!input.coSoId || branchOfClass.get(id) === input.coSoId),
    );
  const empty: EduReport = { columns: COLUMNS, rows: [] };
  if (lopIds.length === 0) return empty;

  const earliest = await q
    .selectFrom('eduBuoiHoc')
    .select((eb) => [eb.fn.min('ngay').as('ngay')])
    .where('lopId', 'in', lopIds)
    .executeTakeFirst();
  if (!earliest?.ngay) return empty;
  const presence: (MonthlyPresence & { coSoId: number })[] = [];
  for (const month of monthsFrom(
    asText(earliest.ngay).slice(0, 7),
    today.slice(0, 7),
  )) {
    const rows = await q
      .selectFrom('eduDiemDanh')
      .innerJoin('eduBuoiHoc', 'eduBuoiHoc.id', 'eduDiemDanh.buoiHocId')
      .select([
        'eduDiemDanh.hocVienId as hocVienId',
        'eduBuoiHoc.lopId as lopId',
      ])
      .select((eb) => [
        eb.fn.min('eduBuoiHoc.ngay').as('dau'),
        eb.fn.max('eduBuoiHoc.ngay').as('cuoi'),
      ])
      .where('eduBuoiHoc.ngay', '>=', `${month}-01`)
      .where('eduBuoiHoc.ngay', '<=', `${month}-31`)
      .where('eduBuoiHoc.lopId', 'in', lopIds)
      .where('eduDiemDanh.trangThai', 'in', [...COUNTED_STATUSES])
      .groupBy(['eduDiemDanh.hocVienId', 'eduBuoiHoc.lopId'])
      .execute();
    for (const row of rows) {
      presence.push({
        hocVienId: num(row.hocVienId),
        thang: month,
        dau: asText(row.dau),
        cuoi: asText(row.cuoi),
        coSoId: branchOfClass.get(num(row.lopId)) ?? 0,
      });
    }
  }

  const names = new Map<number, string>();
  const branchRows = await q
    .selectFrom('eduCoSo')
    .select(['id', 'ten'])
    .execute();
  for (const row of branchRows) names.set(num(row.id), asText(row.ten));

  const groups: [string, readonly MonthlyPresence[]][] = [
    ['Tất cả cơ sở', presence],
    ...[...new Set(presence.map((p) => p.coSoId))]
      .sort((a, b) =>
        (names.get(a) ?? '').localeCompare(names.get(b) ?? '', 'vi'),
      )
      .map((id): [string, MonthlyPresence[]] => [
        names.get(id) ?? '',
        presence.filter((p) => p.coSoId === id),
      ]),
  ];
  const rows: Record<string, string | number | null>[] = [];
  const wanted = (month: KpiMonth) => month.thang >= from && month.thang <= to;
  for (const [label, items] of groups) {
    for (const month of computeKpi(items, today).filter(wanted)) {
      rows.push({
        thang: month.thang,
        coSo: label,
        dangHoc: month.dangHoc,
        moi: month.moi,
        roi: month.roi,
        chuaChot: month.chuaChot,
        giuChan: month.giuChan,
      });
    }
  }
  rows.sort(
    (a, b) =>
      String(a.thang).localeCompare(String(b.thang)) ||
      (a.coSo === 'Tất cả cơ sở' ? -1 : b.coSo === 'Tất cả cơ sở' ? 1 : 0) ||
      String(a.coSo).localeCompare(String(b.coSo), 'vi'),
  );
  return { columns: COLUMNS, rows };
}

const COLUMNS = [
  { key: 'thang', label: 'Tháng' },
  { key: 'coSo', label: 'Cơ sở' },
  { key: 'dangHoc', label: 'Đang học' },
  { key: 'moi', label: 'Mới' },
  { key: 'roi', label: 'Rời' },
  { key: 'chuaChot', label: 'Chưa chốt' },
  { key: 'giuChan', label: 'Giữ chân (%)' },
];
