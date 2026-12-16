import type { DatabaseManager, RepositoryPolicy } from '@nocobase/db';

import type { EduReport, ReportInputType } from './bao-cao.js';
import { asText } from './names.js';
import { readContactSteps } from './pheu-tuyen-sinh.js';
import { chunksOf, readAllRows } from './read-all.js';
import { addDays, todayVn } from './so-du.js';
import {
  AGE_BUCKETS,
  computeBacklog,
  computeConversion,
  computeWorkload,
  STAGES,
} from './tuyen-sinh-sau.js';

/**
 * The three deeper admissions reports of `/baoCao/xem` (G4): `tuyenSinhThoiGianChot`, `tuyenSinhTonDong` and
 * `tuyenSinhTaiViec`. Every one reads the contacts through the `edu.tuyenSinh` `view` policy of the caller, so a branch
 * manager counts only their own branches; the rules are in `tuyen-sinh-sau.ts`. No name, phone or task text is in any of
 * them: a person is a staff name, never a family.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

const STAGE_LABEL: Record<(typeof STAGES)[number], string> = {
  moi: '1. Mới, chưa ai trả lời',
  daGoi: '2. Đã liên hệ',
  daHen: '3. Đã hẹn học thử',
  daDen: '4. Đã đến học thử',
};

async function branchNames(
  query: Query,
  ids: readonly number[],
): Promise<Map<number, string>> {
  const names = new Map<number, string>();
  for (const part of chunksOf([...new Set(ids)], 200)) {
    const rows = await query
      .selectFrom('eduCoSo')
      .select(['id', 'ten'])
      .where('id', 'in', part)
      .execute();
    for (const row of rows) names.set(Number(row.id), asText(row.ten));
  }
  return names;
}

async function staffNames(
  query: Query,
  ids: readonly string[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  for (const part of chunksOf([...new Set(ids)], 200)) {
    const rows = await query
      .selectFrom('user')
      .select(['id', 'name'])
      .where('id', 'in', part)
      .execute();
    for (const row of rows) names.set(asText(row.id), asText(row.name));
  }
  return names;
}

/** Days from the contact arriving to a student being made for it, by month of arrival and branch. */
export async function conversionTimeReport(
  database: DatabaseManager,
  input: ReportInputType,
  contactPolicy: RepositoryPolicy,
): Promise<EduReport> {
  const today = todayVn();
  const to = input.denThang ?? today.slice(0, 7);
  const from = input.tuThang ?? addDays(today, -150).slice(0, 7);
  const query = database.connection().query;

  const all = await readAllRows(database, 'eduLienHe', contactPolicy);
  const contacts = all.filter((row) => {
    const month = asText(row.ngayTao).slice(0, 7);
    if (month < from || month > to) return false;
    return !input.coSoId || Number(row.coSoId) === input.coSoId;
  });
  const rows = computeConversion(
    contacts.map((row) => ({
      thang: asText(row.ngayTao).slice(0, 7),
      coSoId: Number(row.coSoId),
      ngayTao: asText(row.ngayTao),
      trangThai: asText(row.trangThai),
      chuyenDoiLuc: row.chuyenDoiLuc,
    })),
  );
  const names = await branchNames(
    query,
    rows.map((row) => row.coSoId),
  );
  return {
    columns: [
      { key: 'thang', label: 'Tháng' },
      { key: 'coSo', label: 'Cơ sở' },
      { key: 'lienHe', label: 'Liên hệ mới' },
      { key: 'daChuyenDoi', label: 'Đã có học viên' },
      { key: 'trungBinhNgay', label: 'Số ngày trung bình' },
      { key: 'khongRo', label: 'Không rõ ngày' },
    ],
    rows: rows
      .map(({ coSoId, ...row }) => ({
        ...row,
        coSo: names.get(coSoId) ?? '',
      }))
      .sort((a, b) =>
        `${b.thang}|${a.coSo}`.localeCompare(`${a.thang}|${b.coSo}`, 'vi'),
      ),
  };
}

/** Open contacts by branch, stage and age, as of today. */
export async function backlogReport(
  database: DatabaseManager,
  input: ReportInputType,
  contactPolicy: RepositoryPolicy,
): Promise<EduReport> {
  const today = todayVn();
  const query = database.connection().query;
  const all = await readAllRows(database, 'eduLienHe', contactPolicy);
  const open = all.filter(
    (row) =>
      asText(row.trangThai) !== 'da_chot' &&
      asText(row.trangThai) !== 'khong_chot' &&
      (!input.coSoId || Number(row.coSoId) === input.coSoId),
  );
  const { talked, booked, came } = await readContactSteps(
    query,
    open.map((row) => Number(row.id)),
  );
  const rows = computeBacklog(
    open.map((row) => {
      const id = Number(row.id);
      return {
        coSoId: Number(row.coSoId),
        ngayTao: asText(row.ngayTao),
        trangThai: asText(row.trangThai),
        daGoi: talked.has(id),
        daHen: booked.has(id),
        daDen: came.has(id),
      };
    }),
    today,
  );
  const names = await branchNames(
    query,
    rows.map((row) => row.coSoId),
  );
  return {
    columns: [
      { key: 'coSo', label: 'Cơ sở' },
      { key: 'giaiDoan', label: 'Giai đoạn' },
      ...AGE_BUCKETS.map((bucket) => ({
        key: bucket.key,
        label:
          bucket.to === Number.POSITIVE_INFINITY
            ? `Từ ${bucket.from} ngày`
            : `${bucket.from}–${bucket.to} ngày`,
      })),
      { key: 'tongLienHe', label: 'Tổng' },
    ],
    rows: rows.map(({ coSoId, giaiDoan, tong, ...row }) => ({
      coSo: names.get(coSoId) ?? '',
      giaiDoan: STAGE_LABEL[giaiDoan],
      ...row,
      tongLienHe: tong,
    })),
  };
}

/** The open contacts and the open tasks about contacts of each person in charge. */
export async function workloadReport(
  database: DatabaseManager,
  input: ReportInputType,
  contactPolicy: RepositoryPolicy,
): Promise<EduReport> {
  const today = todayVn();
  const query = database.connection().query;
  const all = await readAllRows(database, 'eduLienHe', contactPolicy);
  const visible = all.filter(
    (row) => !input.coSoId || Number(row.coSoId) === input.coSoId,
  );
  const ids = visible.map((row) => Number(row.id));

  // The person in charge is not a field the record API shows: read it by the ids the policy let through.
  const owners = new Map<number, string | null>();
  const tasks: {
    nguoiDuocGiaoId: string | null;
    trangThai: string;
    hanXuLy: string | null;
  }[] = [];
  for (const part of chunksOf(ids, 400)) {
    const rows = await query
      .selectFrom('eduLienHe')
      .select(['id', 'nguoiPhuTrachId'])
      .where('id', 'in', part)
      .execute();
    for (const row of rows)
      owners.set(
        Number(row.id),
        row.nguoiPhuTrachId ? asText(row.nguoiPhuTrachId) : null,
      );
    const found = await query
      .selectFrom('eduViec')
      .select(['nguoiDuocGiaoId', 'trangThai', 'hanXuLy'])
      .where('lienHeId', 'in', part)
      .where('trangThai', '=', 'mo')
      .execute();
    for (const row of found)
      tasks.push({
        nguoiDuocGiaoId: row.nguoiDuocGiaoId
          ? asText(row.nguoiDuocGiaoId)
          : null,
        trangThai: asText(row.trangThai),
        hanXuLy: row.hanXuLy ? asText(row.hanXuLy) : null,
      });
  }
  const rows = computeWorkload(
    visible.map((row) => ({
      nguoiPhuTrachId: owners.get(Number(row.id)) ?? null,
      trangThai: asText(row.trangThai),
    })),
    tasks,
    today,
  );
  const names = await staffNames(
    query,
    rows.flatMap((row) => (row.nguoiId ? [row.nguoiId] : [])),
  );
  return {
    columns: [
      { key: 'nguoiPhuTrach', label: 'Người phụ trách' },
      { key: 'lienHeDangPhuTrach', label: 'Liên hệ đang phụ trách' },
      { key: 'viecMo', label: 'Việc đang mở' },
      { key: 'viecQuaHan', label: 'Việc quá hạn' },
    ],
    rows: rows.map(({ nguoiId, ...row }) => ({
      nguoiPhuTrach: nguoiId ? (names.get(nguoiId) ?? '') : 'Chưa ai phụ trách',
      ...row,
    })),
  };
}
