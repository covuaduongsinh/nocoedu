import type { AuthorizationContext } from '@nocobase/authorization/core';
import type { DatabaseManager } from '@nocobase/db';

import type { EduReport, ReportInputType } from './bao-cao.js';
import { policiesForAuthz } from './bao-cao.js';
import { MAX_KPI_MONTHS, monthsFrom } from './kpi.js';
import { asText } from './names.js';
import {
  loadAllocations,
  MAX_ALLOCATION_BATCH,
  type SessionInfo,
} from './phan-bo-doc.js';
import { chunksOf, readAllRows, type Row } from './read-all.js';
import { todayVn } from './so-du.js';
import {
  renewalCounts,
  usedUpPackages,
  type PackageFact,
  type UsedUp,
} from './tai-tuc.js';
import { eduError } from '../routes/edu-support.js';

/**
 * The renewal report (D1-03b): `taiTuc` of `/baoCao/xem`, so the gate, the CSV export and its log are the ones of every
 * report. It needs the package and the balance ledger permissions (`edu.goiHoc` and `edu.soDu`, view), which a coach
 * does not hold. The packages come through the policy of the caller, and the allocation of the sessions to them is the
 * one of `phan-bo-doc.ts` for all the students those packages belong to. A package is put in the branch of the class of
 * its last session. The definitions are in `./tai-tuc.ts`.
 */
const MAX_PACKAGES = 100_000;

export async function renewalReport(
  database: DatabaseManager,
  authz: AuthorizationContext,
  input: ReportInputType,
): Promise<EduReport> {
  const today = todayVn();
  const to = input.denThang ?? today.slice(0, 7);
  const from = input.tuThang ?? monthsBack(to, 11);
  if (from > to || monthsFrom(from, to).length > MAX_KPI_MONTHS) {
    throw eduError(
      'INVALID_ARGUMENT',
      'EDU_KPI_RANGE',
      `Ask for at most ${MAX_KPI_MONTHS} months, the first before the last.`,
      'tuThang',
    );
  }
  const packagePolicy = (await policiesForAuthz(authz, 'edu.goiHoc', 'view'))
    .eduGoiHoc;
  const ledgerPolicy = (await policiesForAuthz(authz, 'edu.soDu', 'view'))
    .eduSoDuNhatKy;
  if (!packagePolicy || !ledgerPolicy) {
    throw eduError(
      'PERMISSION_DENIED',
      'EDU_PERMISSION_DENIED',
      'This report is not allowed.',
    );
  }
  const packages = await readAllRows(
    database,
    'eduGoiHoc',
    packagePolicy,
    undefined,
    MAX_PACKAGES,
  );
  const byId = new Map<number, Row>(packages.map((p) => [Number(p.id), p]));
  const studentIds = [...new Set(packages.map((p) => Number(p.hocVienId)))];

  const q = database.connection().query;
  const classRows = await q
    .selectFrom('eduLop')
    .select(['id', 'coSoId'])
    .execute();
  const branchOfClass = new Map(
    classRows.map((row) => [Number(row.id), Number(row.coSoId)]),
  );

  const facts: PackageFact[] = [];
  for (const part of chunksOf(studentIds, MAX_ALLOCATION_BATCH)) {
    const all = await loadAllocations(database, part, { kind: 'checked' });
    for (const [hocVienId, mine] of all) {
      for (const entry of mine.result.cacGoi) {
        if (entry.goiHocId === null) continue;
        const row = byId.get(entry.goiHocId);
        if (!row) continue;
        // The last session deducted from the package, in the order the allocation took them.
        let last: SessionInfo | null = null;
        for (const take of entry.cacLanTru) {
          const info =
            take.diemDanhId === null
              ? undefined
              : mine.sessions.get(take.diemDanhId);
          if (info) last = info;
        }
        facts.push({
          goiHocId: entry.goiHocId,
          hocVienId,
          ngayMua: entry.ngayMua,
          thuTu: entry.goiHocId,
          loai: entry.loai,
          hieuLuc: asText(row.trangThai) === 'hieu_luc',
          conLai: entry.conLai,
          ngayHet: last?.ngay || null,
          coSoId: last ? (branchOfClass.get(last.lopId) ?? 0) : 0,
        });
      }
    }
  }

  const used = usedUpPackages(facts, today).filter(
    (row) =>
      row.thang >= from &&
      row.thang <= to &&
      (!input.coSoId || row.coSoId === input.coSoId),
  );
  const branchIds = [...new Set(used.map((row) => row.coSoId))].filter(
    (id) => id > 0,
  );
  const names = new Map<number, string>();
  if (branchIds.length > 0)
    for (const row of await q
      .selectFrom('eduCoSo')
      .select(['id', 'ten'])
      .where('id', 'in', branchIds)
      .execute())
      names.set(Number(row.id), asText(row.ten));

  const rows: Record<string, string | number | null>[] = [];
  const emit = (thang: string, label: string, group: readonly UsedUp[]) => {
    const figures = renewalCounts(group);
    rows.push({
      thang,
      coSo: label,
      dungHet: figures.dungHet,
      taiTuc: figures.taiTuc,
      chuaChot: figures.chuaChot,
      tiLe: figures.tiLe,
    });
  };
  for (const month of monthsFrom(from, to)) {
    const ofMonth = used.filter((row) => row.thang === month);
    emit(month, 'Tất cả cơ sở', ofMonth);
    for (const id of branchIds
      .filter((candidate) => ofMonth.some((row) => row.coSoId === candidate))
      .sort((a, b) =>
        (names.get(a) ?? '').localeCompare(names.get(b) ?? '', 'vi'),
      ))
      emit(
        month,
        names.get(id) ?? '',
        ofMonth.filter((row) => row.coSoId === id),
      );
  }
  return { columns: COLUMNS, rows };
}

function monthsBack(month: string, back: number): string {
  let [year, number] = month.split('-').map(Number) as [number, number];
  number -= back;
  while (number < 1) {
    number += 12;
    year -= 1;
  }
  return `${year}-${String(number).padStart(2, '0')}`;
}

const COLUMNS = [
  { key: 'thang', label: 'Tháng' },
  { key: 'coSo', label: 'Cơ sở' },
  { key: 'dungHet', label: 'Gói dùng hết' },
  { key: 'taiTuc', label: 'Tái tục' },
  { key: 'chuaChot', label: 'Chưa chốt' },
  { key: 'tiLe', label: 'Tái tục (%)' },
];
