import type { DatabaseManager } from '@nocobase/db';

import type { EduReport } from './bao-cao.js';
import { COUNTED_STATUSES, LEAVE_AFTER_DAYS } from './kpi.js';
import { asText } from './names.js';
import { addDays } from './so-du.js';

/**
 * One definition of "studying" (V-20). In scope are the students whose status is studying or paused; each is in
 * exactly one group, tried in this order:
 *
 * - `baoLuu`: paused, or with a reservation still open;
 * - `chuaHoc`: never sat a session that counts (a trial or a gifted one does not);
 * - `ngungDen`: the last such session was {@link LEAVE_AFTER_DAYS} days ago or more (the "left" of the retention
 *   report);
 * - `hocThat`: everyone else.
 */
export type StudentGroup = 'hocThat' | 'ngungDen' | 'chuaHoc' | 'baoLuu';

export function groupOf(
  student: { readonly paused: boolean; readonly lastSession?: string },
  today: string,
): StudentGroup {
  if (student.paused) return 'baoLuu';
  if (!student.lastSession) return 'chuaHoc';
  return student.lastSession <= addDays(today, -LEAVE_AFTER_DAYS)
    ? 'ngungDen'
    : 'hocThat';
}

type Row = Record<string, unknown>;
const num = (value: unknown): number => Number(value);
const inScope = (student: Row): boolean =>
  student.trangThai === 'dang_hoc' || student.trangThai === 'tam_nghi';

const chunks = <T>(items: readonly T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
};

/** The last day of a counted session of each of these students. */
async function lastSessions(
  database: DatabaseManager,
  ids: readonly number[],
): Promise<Map<number, string>> {
  const q = database.connection().query;
  const last = new Map<number, string>();
  for (const part of chunks(ids, 400)) {
    const rows = await q
      .selectFrom('eduDiemDanh')
      .innerJoin('eduBuoiHoc', 'eduBuoiHoc.id', 'eduDiemDanh.buoiHocId')
      .select(['eduDiemDanh.hocVienId as hocVienId'])
      .select((eb) => [eb.fn.max('eduBuoiHoc.ngay').as('ngay')])
      .where('eduDiemDanh.hocVienId', 'in', part)
      .where('eduDiemDanh.trangThai', 'in', [...COUNTED_STATUSES])
      .groupBy(['eduDiemDanh.hocVienId'])
      .execute();
    for (const row of rows) last.set(num(row.hocVienId), asText(row.ngay));
  }
  return last;
}

const emptyCounts = () => ({
  hocThat: 0,
  ngungDen: 0,
  chuaHoc: 0,
  baoLuu: 0,
  tongHocVien: 0,
});

/** How many of these students are in each group, altogether and by branch. */
export async function countStudentGroups(
  database: DatabaseManager,
  students: readonly Row[],
  today: string,
) {
  const q = database.connection().query;
  const counted = students.filter(inScope);
  const ids = counted.map((s) => num(s.id));
  const last = await lastSessions(database, ids);
  const reserved = new Set<number>();
  for (const part of chunks(ids, 400)) {
    const rows = await q
      .selectFrom('eduBaoLuu')
      .select('hocVienId')
      .where('hocVienId', 'in', part)
      .where('trangThai', '=', 'dang_bao_luu')
      .execute();
    for (const row of rows) reserved.add(num(row.hocVienId));
  }
  const total = emptyCounts();
  const byBranch = new Map<number, ReturnType<typeof emptyCounts>>();
  for (const student of counted) {
    const id = num(student.id);
    const group = groupOf(
      {
        paused: student.trangThai === 'tam_nghi' || reserved.has(id),
        lastSession: last.get(id),
      },
      today,
    );
    const branch = byBranch.get(num(student.coSoId)) ?? emptyCounts();
    byBranch.set(num(student.coSoId), branch);
    for (const figures of [branch, total]) {
      figures[group] += 1;
      figures.tongHocVien += 1;
    }
  }
  return { total, byBranch };
}

/** Counts by branch, with a total row when there is more than one. `students` are already within the caller's scope. */
export async function studentGroupReport(
  database: DatabaseManager,
  students: readonly Row[],
  branches: ReadonlyMap<number, string>,
  today: string,
): Promise<EduReport> {
  const { total, byBranch } = await countStudentGroups(
    database,
    students,
    today,
  );
  const rows = [...byBranch.entries()]
    .map(([id, figures]) => ({ coSo: branches.get(id) ?? '', ...figures }))
    .sort((a, b) => a.coSo.localeCompare(b.coSo, 'vi'));
  return {
    columns: [
      { key: 'coSo', label: 'Cơ sở' },
      { key: 'hocThat', label: 'Học thật' },
      { key: 'ngungDen', label: 'Ngừng đến' },
      { key: 'chuaHoc', label: 'Chưa học buổi nào' },
      { key: 'baoLuu', label: 'Bảo lưu / tạm nghỉ' },
      { key: 'tongHocVien', label: 'Tổng' },
    ],
    rows:
      rows.length > 1 ? [{ coSo: 'Tất cả cơ sở', ...total }, ...rows] : rows,
  };
}

/** Studying students in no class: no class of their own and no extra shift (V-06) that is still running. */
export async function noClassReport(
  database: DatabaseManager,
  students: readonly Row[],
  branches: ReadonlyMap<number, string>,
  today: string,
): Promise<EduReport> {
  const q = database.connection().query;
  const loose = students.filter(
    (s) => s.trangThai === 'dang_hoc' && s.lopId == null,
  );
  const ids = loose.map((s) => num(s.id));
  const extra = new Set<number>();
  for (const part of chunks(ids, 400)) {
    const rows = await q
      .selectFrom('eduCaThem')
      .select(['hocVienId', 'denNgay'])
      .where('hocVienId', 'in', part)
      .execute();
    for (const row of rows)
      if (row.denNgay == null || asText(row.denNgay) >= today)
        extra.add(num(row.hocVienId));
  }
  const last = await lastSessions(database, ids);
  return {
    columns: [
      { key: 'ma', label: 'Mã' },
      { key: 'hoTen', label: 'Họ tên' },
      { key: 'coSo', label: 'Cơ sở' },
      { key: 'lanCuoiDiHoc', label: 'Lần cuối đi học' },
    ],
    rows: loose
      .filter((s) => !extra.has(num(s.id)))
      .map((s) => ({
        ma: asText(s.ma),
        hoTen: asText(s.hoTen),
        coSo: branches.get(num(s.coSoId)) ?? '',
        lanCuoiDiHoc: last.get(num(s.id)) ?? '',
      }))
      .sort((a, b) => a.ma.localeCompare(b.ma)),
  };
}
