import {
  AuthorizationDeniedError,
  type AuthorizationContext,
} from '@nocobase/authorization/core';
import type { DatabaseManager, RepositoryPolicy } from '@nocobase/db';
import { buildFilter } from '@nocobase/repository-input';

import type { EduReport, ReportInputType } from './bao-cao.js';
import { policiesForAuthz } from './bao-cao.js';
import {
  addDay,
  computeCareKpi,
  KPI_DEFAULT_DAYS,
  KPI_MAX_DAYS,
  WIN_BACK_CREDIT_DAYS,
  type KpiContact,
  type KpiReturn,
  type KpiTalk,
} from './kpi-cham-soc.js';
import { anyOfText } from './filters.js';
import { asText } from './names.js';
import { chunksOf, readAllRows, type Row } from './read-all.js';
import { todayVn } from './so-du.js';
import { eduError } from '../routes/edu-support.js';

/**
 * The care KPI report (D2-13): `kpiChamSoc` of `/baoCao/xem`, so the gate, the CSV export and its log are the ones of
 * every report. It is gated by `edu.chamSoc` `view`; the talks are those the caller's own policy reaches, so a branch
 * manager sees their branches. The prospects need `edu.tuyenSinh` `view` and the win-backs need the status history and
 * the parent links; without them those columns are empty, never zero. No name or phone of a family is in the report,
 * only the staff and the branch.
 */
const READ_MAX = 20_000;
const num = (value: unknown): number => Number(value);

async function optional(
  authz: AuthorizationContext,
  resource: string,
  collection: string,
): Promise<RepositoryPolicy | undefined> {
  try {
    return (await policiesForAuthz(authz, resource, 'view'))[collection];
  } catch (error) {
    if (error instanceof AuthorizationDeniedError) return undefined;
    throw error;
  }
}

/** Every day from `from` to `to` (the date columns are text, which the filter builder can only compare for equality). */
function daysFrom(from: string, to: string): string[] {
  const out: string[] = [];
  for (let day = from; day <= to; day = addDay(day, 1)) out.push(day);
  return out;
}

/** The days a student came back: a status row that leaves `da_nghi`, with the day they had left. */
export function returnsOf(history: readonly Row[]): KpiReturn[] {
  const byStudent = new Map<number, Row[]>();
  for (const row of history) {
    const list = byStudent.get(num(row.hocVienId)) ?? [];
    list.push(row);
    byStudent.set(num(row.hocVienId), list);
  }
  const out: KpiReturn[] = [];
  for (const [hocVienId, rows] of byStudent) {
    rows.sort(
      (a, b) =>
        asText(a.ngay).localeCompare(asText(b.ngay)) || num(a.id) - num(b.id),
    );
    let left: string | null = null;
    for (const row of rows) {
      const day = asText(row.ngay);
      if (asText(row.denTrangThai) === 'da_nghi') {
        left = day;
      } else if (asText(row.tuTrangThai) === 'da_nghi') {
        out.push({
          hocVienId,
          // Left before the history began: only the credit window bounds the talk.
          ngayNghi: left ?? addDay(day, -WIN_BACK_CREDIT_DAYS),
          ngayQuayLai: day,
        });
        left = null;
      }
    }
  }
  return out;
}

export async function careKpiReport(
  database: DatabaseManager,
  authz: AuthorizationContext,
  input: ReportInputType,
  talkPolicy: RepositoryPolicy,
): Promise<EduReport> {
  const today = todayVn();
  const denNgay = input.denNgay ?? today;
  const tuNgay = input.tuNgay ?? addDay(denNgay, -(KPI_DEFAULT_DAYS - 1));
  if (tuNgay > denNgay || addDay(tuNgay, KPI_MAX_DAYS) <= denNgay) {
    throw eduError(
      'INVALID_ARGUMENT',
      'EDU_KPI_RANGE',
      `Ask for at most ${KPI_MAX_DAYS} days, the first before the last.`,
      'tuNgay',
    );
  }
  const inBranch = (value: unknown): boolean =>
    !input.coSoId || num(value) === input.coSoId;

  const [contactPolicy, historyPolicy, linkPolicy] = await Promise.all([
    optional(authz, 'edu.tuyenSinh', 'eduLienHe'),
    optional(authz, 'edu.trangThaiHv', 'eduHocVienTrangThai'),
    optional(authz, 'edu.lienKet', 'eduHocVienPhuHuynh'),
  ]);

  // Talks from before the range still count for a win-back.
  const since = addDay(tuNgay, -WIN_BACK_CREDIT_DAYS);
  // A late first call still counts as that person's call, up to a month after the range.
  const lateEnd = addDay(denNgay, 30);
  const until = lateEnd < today ? lateEnd : today;
  const talkRows = await readAllRows(
    database,
    'eduTuongTac',
    talkPolicy,
    buildFilter((f) => anyOfText(f, 'ngay', daysFrom(since, until))),
    READ_MAX,
  );
  const talks: KpiTalk[] = talkRows
    .filter((row) => inBranch(row.coSoId))
    .map((row) => ({
      id: num(row.id),
      coSoId: num(row.coSoId),
      lienHeId: row.lienHeId == null ? null : num(row.lienHeId),
      phuHuynhId: row.phuHuynhId == null ? null : num(row.phuHuynhId),
      hocVienId: row.hocVienId == null ? null : num(row.hocVienId),
      chieu: asText(row.chieu),
      ketQua: asText(row.ketQua) || null,
      diemHaiLong: row.diemHaiLong == null ? null : num(row.diemHaiLong),
      ngay: asText(row.ngay),
      nguoiGhiId: asText(row.nguoiGhiId),
    }));

  let contacts: KpiContact[] | null = null;
  if (contactPolicy) {
    const rows = await readAllRows(
      database,
      'eduLienHe',
      contactPolicy,
      buildFilter((f) => anyOfText(f, 'ngayTao', daysFrom(tuNgay, denNgay))),
      READ_MAX,
    );
    contacts = rows
      .filter((row) => inBranch(row.coSoId))
      .map((row) => ({
        id: num(row.id),
        coSoId: num(row.coSoId),
        ngayTao: asText(row.ngayTao),
      }));
  }

  let returns: KpiReturn[] | null = null;
  const parentsOf = new Map<number, number[]>();
  if (historyPolicy && linkPolicy) {
    returns = returnsOf(
      await readAllRows(
        database,
        'eduHocVienTrangThai',
        historyPolicy,
        undefined,
        READ_MAX,
      ),
    );
    const wanted = new Set(returns.map((r) => r.hocVienId));
    if (wanted.size > 0) {
      const links = await readAllRows(
        database,
        'eduHocVienPhuHuynh',
        linkPolicy,
        undefined,
        READ_MAX,
      );
      for (const link of links) {
        if (!wanted.has(num(link.hocVienId))) continue;
        const list = parentsOf.get(num(link.hocVienId)) ?? [];
        list.push(num(link.phuHuynhId));
        parentsOf.set(num(link.hocVienId), list);
      }
    }
  }

  const cells = computeCareKpi(
    { tuNgay, denNgay, talks, contacts, returns, parentsOf },
    today,
  );

  const q = database.connection().query;
  const branches = new Map<number, string>();
  for (const part of chunksOf([...new Set(cells.map((c) => c.coSoId))], 200)) {
    for (const row of await q
      .selectFrom('eduCoSo')
      .select(['id', 'ten'])
      .where('id', 'in', part)
      .execute())
      branches.set(num(row.id), asText(row.ten));
  }
  const people = new Map<string, string>();
  for (const part of chunksOf(
    [...new Set(cells.map((c) => c.nguoiId).filter((id) => id !== ''))],
    200,
  )) {
    for (const row of await q
      .selectFrom('user')
      .select(['id', 'name'])
      .where('id', 'in', part)
      .execute())
      people.set(asText(row.id), asText(row.name));
  }

  return {
    columns: [
      { key: 'coSo', label: 'Cơ sở' },
      { key: 'nguoi', label: 'Người làm' },
      { key: 'soDi', label: 'Số tương tác đi' },
      { key: 'tiLeKetNoi', label: 'Tỉ lệ kết nối (%)' },
      { key: 'lienHeTong', label: 'Liên hệ mới đến hạn' },
      { key: 'lienHeDungHan', label: 'Gọi đúng hạn' },
      { key: 'tiLeSla', label: 'Tỉ lệ đúng hạn (%)' },
      { key: 'csat', label: 'Điểm hài lòng (1-5)' },
      { key: 'csatSo', label: 'Số lượt chấm' },
      { key: 'winBack', label: 'Học viên quay lại' },
    ],
    rows: cells.map((cell) => ({
      coSo: branches.get(cell.coSoId) ?? '',
      nguoi:
        cell.nguoiId === ''
          ? 'Chưa ai gọi'
          : (people.get(cell.nguoiId) ?? cell.nguoiId),
      soDi: cell.soDi,
      tiLeKetNoi: cell.tiLeKetNoi,
      lienHeTong: cell.lienHeTong,
      lienHeDungHan: cell.lienHeDungHan,
      tiLeSla: cell.tiLeSla,
      csat: cell.csat,
      csatSo: cell.csatSo,
      winBack: cell.winBack,
    })),
  };
}
