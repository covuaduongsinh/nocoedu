import type { AuthorizationContext } from '@nocobase/authorization/core';
import type { DatabaseManager, RepositoryPolicy } from '@nocobase/db';

import { LY_DO_NGHI_TEN, type LyDoNghi } from '../../shared/edu-ly-do-nghi.js';
import type { EduReport, ReportInputType } from './bao-cao.js';
import { policiesForAuthz } from './bao-cao.js';
import { asText } from './names.js';
import { chunksOf, readAllRows } from './read-all.js';
import {
  computeChurn,
  daysBetween,
  leavesOf,
  winBackGroup,
  type Leave,
  type WinBackGroup,
} from './roi-bo.js';
import { addDays, todayVn } from './so-du.js';
import { eduError } from '../routes/edu-support.js';

/**
 * The two leaving reports of `/baoCao/xem` (D2-06), both gated by `edu.trangThaiHv` `view`, so a branch manager sees
 * their own branches and a coach sees nothing. `roiBo` counts and holds no name. `quayLai` lists the students who
 * stopped, the ones still away first, so somebody can call them: code and name only, no phone. A student imported as
 * already stopped has no history row and is in neither report.
 */
const READ_MAX = 20_000;
/** `quayLai` looks this far back when no first day is asked for. */
const WIN_BACK_DEFAULT_DAYS = 90;
const num = (value: unknown): number => Number(value);

const GROUP_NAMES: Record<WinBackGroup, string> = {
  moi_nghi: 'Mới nghỉ (30 ngày)',
  dang_cho: 'Nghỉ 31–60 ngày',
  lau: 'Nghỉ trên 60 ngày',
  da_quay_lai: 'Đã quay lại',
};

const reasonName = (code: string | null): string =>
  code ? (LY_DO_NGHI_TEN[code as LyDoNghi] ?? code) : 'Không rõ';

async function readLeaves(
  database: DatabaseManager,
  historyPolicy: RepositoryPolicy,
): Promise<Leave[]> {
  const rows = await readAllRows(
    database,
    'eduHocVienTrangThai',
    historyPolicy,
    undefined,
    READ_MAX,
  );
  return leavesOf(
    rows.map((row) => ({
      id: num(row.id),
      hocVienId: num(row.hocVienId),
      coSoId: num(row.coSoId),
      tuTrangThai: asText(row.tuTrangThai) || null,
      denTrangThai: asText(row.denTrangThai),
      lyDo: asText(row.lyDo) || null,
      ngay: asText(row.ngay),
    })),
  );
}

async function branchNames(
  database: DatabaseManager,
  ids: readonly number[],
): Promise<Map<number, string>> {
  const names = new Map<number, string>();
  for (const part of chunksOf([...new Set(ids)], 200)) {
    for (const row of await database
      .connection()
      .query.selectFrom('eduCoSo')
      .select(['id', 'ten'])
      .where('id', 'in', part)
      .execute())
      names.set(num(row.id), asText(row.ten));
  }
  return names;
}

export async function churnReport(
  database: DatabaseManager,
  input: ReportInputType,
  historyPolicy: RepositoryPolicy,
): Promise<EduReport> {
  const today = todayVn();
  const to = input.denThang ?? today.slice(0, 7);
  const from = input.tuThang ?? addDays(today, -150).slice(0, 7);
  const leaves = (await readLeaves(database, historyPolicy)).filter((leave) => {
    const month = leave.ngay.slice(0, 7);
    if (month < from || month > to) return false;
    return !input.coSoId || leave.coSoId === input.coSoId;
  });
  const rows = computeChurn(leaves);
  const names = await branchNames(
    database,
    rows.map((row) => row.coSoId),
  );
  return {
    columns: [
      { key: 'thang', label: 'Tháng' },
      { key: 'coSo', label: 'Cơ sở' },
      { key: 'lyDo', label: 'Lý do' },
      { key: 'nghiHan', label: 'Nghỉ hẳn' },
      { key: 'tamNghi', label: 'Tạm nghỉ' },
      { key: 'daQuayLai', label: 'Đã quay lại' },
    ],
    rows: rows
      .map((row) => ({
        thang: row.thang,
        coSo: names.get(row.coSoId) ?? '',
        lyDo: reasonName(row.lyDo),
        nghiHan: row.nghiHan,
        tamNghi: row.tamNghi,
        daQuayLai: row.daQuayLai,
      }))
      .sort(
        (a, b) =>
          b.thang.localeCompare(a.thang) ||
          a.coSo.localeCompare(b.coSo, 'vi') ||
          a.lyDo.localeCompare(b.lyDo, 'vi'),
      ),
  };
}

export async function winBackReport(
  database: DatabaseManager,
  authz: AuthorizationContext,
  input: ReportInputType,
  historyPolicy: RepositoryPolicy,
): Promise<EduReport> {
  const studentPolicy = (await policiesForAuthz(authz, 'edu.hocVien', 'view'))
    .eduHocVien;
  if (!studentPolicy)
    throw eduError(
      'PERMISSION_DENIED',
      'EDU_PERMISSION_DENIED',
      'This report is not allowed.',
    );
  const today = todayVn();
  const to = input.denNgay ?? today;
  const from = input.tuNgay ?? addDays(to, -(WIN_BACK_DEFAULT_DAYS - 1));
  const leaves = (await readLeaves(database, historyPolicy)).filter(
    (leave) =>
      leave.loai === 'da_nghi' &&
      leave.ngay >= from &&
      leave.ngay <= to &&
      (!input.coSoId || leave.coSoId === input.coSoId),
  );
  const students = new Map(
    (leaves.length
      ? await readAllRows(
          database,
          'eduHocVien',
          studentPolicy,
          undefined,
          READ_MAX,
        )
      : []
    ).map((row) => [num(row.id), row]),
  );
  const names = await branchNames(
    database,
    leaves.map((leave) => leave.coSoId),
  );
  const listed = leaves
    .filter((leave) => {
      const student = students.get(leave.hocVienId);
      if (!student) return false;
      return !input.lopId || num(student.lopId) === input.lopId;
    })
    // Still away first, the latest to stop at the top; then those who came back.
    .sort(
      (a, b) =>
        Number(Boolean(a.ngayQuayLai)) - Number(Boolean(b.ngayQuayLai)) ||
        b.ngay.localeCompare(a.ngay) ||
        a.hocVienId - b.hocVienId,
    );
  return {
    columns: [
      { key: 'ma', label: 'Mã' },
      { key: 'hoTen', label: 'Họ và tên' },
      { key: 'coSo', label: 'Cơ sở' },
      { key: 'ngayNghi', label: 'Ngày nghỉ' },
      { key: 'lyDo', label: 'Lý do' },
      { key: 'soNgayNghi', label: 'Số ngày nghỉ' },
      { key: 'nhom', label: 'Nhóm' },
      { key: 'ngayQuayLai', label: 'Ngày quay lại' },
    ],
    rows: listed.map((leave) => {
      const student = students.get(leave.hocVienId);
      return {
        ma: asText(student?.ma),
        hoTen: asText(student?.hoTen),
        coSo: names.get(leave.coSoId) ?? '',
        ngayNghi: leave.ngay,
        lyDo: reasonName(leave.lyDo),
        soNgayNghi: daysBetween(leave.ngay, leave.ngayQuayLai ?? today),
        nhom: GROUP_NAMES[winBackGroup(leave, today)],
        ngayQuayLai: leave.ngayQuayLai ?? '',
      };
    }),
  };
}
