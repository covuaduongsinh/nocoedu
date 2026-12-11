import type { DatabaseConnection } from '@nocobase/db';

import { asText } from './names.js';
import { isCalendarDay } from './so-du.js';

/**
 * Reward points (V-26). The ledger `eduSoDiem` is only ever added to; the points of a student are the sum of their
 * rows. Points are never money, tuition or sessions: nothing here touches a balance or the cash book.
 */

/** The points written by the register itself. */
export const AUTOMATIC_KINDS = ['co_mat', 'bai_tap'] as const;
/** The numbers an administrator may change; a praise is the coach's choice. */
export const LEVEL_KINDS = ['co_mat', 'bai_tap', 'su_kien'] as const;
export type LevelKind = (typeof LEVEL_KINDS)[number];
export const DEFAULT_LEVELS: Readonly<Record<LevelKind, number>> = {
  co_mat: 1,
  bai_tap: 1,
  su_kien: 5,
};
export const PRAISE_REASONS = ['tien_bo', 'tinh_than', 'giup_ban'] as const;
/** The most a student is praised with in one lesson. */
export const PRAISE_MAX_PER_SESSION = 3;

/** The statuses that earn points. A trial, a gifted lesson and an absence earn nothing. */
const EARNING_STATUSES: readonly string[] = ['co_mat', 'hoc_bu'];

/** Whether the branch has points on for a lesson held on `day`. Nothing is added for the days before. */
export const pointsOnFor = (day: string, branchFromDay: unknown): boolean =>
  isCalendarDay(branchFromDay) && day >= branchFromDay;

export async function readLevels(
  connection: DatabaseConnection,
): Promise<Record<LevelKind, number>> {
  const levels = { ...DEFAULT_LEVELS };
  const rows = await connection.query
    .selectFrom('eduMucDiem')
    .select(['loai', 'diem'])
    .execute();
  for (const row of rows) {
    const kind = asText(row.loai) as LevelKind;
    if (LEVEL_KINDS.includes(kind)) levels[kind] = Number(row.diem);
  }
  return levels;
}

export interface NewPoints {
  readonly hocVienId: number;
  readonly coSoId: number;
  readonly diem: number;
  readonly loai: string;
  readonly lyDo?: string | null;
  readonly ghiChu?: string | null;
  readonly buoiHocId?: number | null;
  readonly daoCuaId?: number | null;
  readonly nguoiTaoId: string;
}

/** The points a student has: the sum of their rows. */
export async function pointsOf(
  connection: DatabaseConnection,
  hocVienId: number,
): Promise<number> {
  const rows = await connection.query
    .selectFrom('eduSoDiem')
    .select('diem')
    .where('hocVienId', '=', hocVienId)
    .execute();
  return rows.reduce((sum, row) => sum + Number(row.diem), 0);
}

/**
 * Holds the student until the transaction ends: two people giving or spending points at once are taken one after the
 * other.
 */
export async function holdStudent(
  connection: DatabaseConnection,
  hocVienId: number,
): Promise<{ coSoId: number; trial: boolean }> {
  const row = await connection.query
    .selectFrom('eduHocVien')
    .select(['coSoId', 'trangThai'])
    .where('id', '=', hocVienId)
    .executeTakeFirstOrThrow();
  await connection.query
    .updateTable('eduHocVien')
    .set({ coSoId: Number(row.coSoId) })
    .where('id', '=', hocVienId)
    .execute();
  return { coSoId: Number(row.coSoId), trial: row.trangThai === 'hoc_thu' };
}

/** Adds one row and gives back its id. The caller holds the student when it needs the id. */
export async function addPoints(
  connection: DatabaseConnection,
  row: NewPoints,
): Promise<number> {
  await connection.query
    .insertInto('eduSoDiem')
    .values({
      hocVienId: row.hocVienId,
      coSoId: row.coSoId,
      diem: row.diem,
      loai: row.loai,
      lyDo: row.lyDo ?? null,
      ghiChu: row.ghiChu ?? null,
      buoiHocId: row.buoiHocId ?? null,
      daoCuaId: row.daoCuaId ?? null,
      nguoiTaoId: row.nguoiTaoId,
      createdAt: new Date().toISOString(),
    })
    .execute();
  const added = await connection.query
    .selectFrom('eduSoDiem')
    .select('id')
    .where('hocVienId', '=', row.hocVienId)
    .orderBy('id', 'desc')
    .limit(1)
    .executeTakeFirstOrThrow();
  return Number(added.id);
}

/**
 * Brings the automatic points of one line of a register in step with the line, in the transaction that saved it: saving
 * the same line again adds nothing, a correction to absent adds the opposite row. The caller has already written (and so
 * holds) the attendance row, which keeps two saves of the same line apart.
 *
 * Switching a branch off stops new points; a correction still takes back what the old line gave.
 */
export async function syncAttendancePoints(
  connection: DatabaseConnection,
  line: {
    readonly buoiHocId: number;
    readonly hocVienId: number;
    readonly trangThai: string;
    readonly daLamBtvn: boolean;
    readonly userId: string;
  },
): Promise<void> {
  const lesson = await connection.query
    .selectFrom('eduBuoiHoc as buoi')
    .innerJoin('eduLop as lop', 'lop.id', 'buoi.lopId')
    .innerJoin('eduCoSo as coSo', 'coSo.id', 'lop.coSoId')
    .select([
      'buoi.ngay as ngay',
      'coSo.id as coSoId',
      'coSo.diemThuongTuNgay as tuNgay',
    ])
    .where('buoi.id', '=', line.buoiHocId)
    .executeTakeFirstOrThrow();
  const given = await connection.query
    .selectFrom('eduSoDiem')
    .select(['id', 'coSoId', 'diem', 'loai', 'daoCuaId'])
    .where('hocVienId', '=', line.hocVienId)
    .where('buoiHocId', '=', line.buoiHocId)
    .where('loai', 'in', [...AUTOMATIC_KINDS])
    .execute();
  const on = pointsOnFor(asText(lesson.ngay), lesson.tuNgay);
  if (!on && given.length === 0) return;

  const student = await connection.query
    .selectFrom('eduHocVien')
    .select('trangThai')
    .where('id', '=', line.hocVienId)
    .executeTakeFirstOrThrow();
  const earns =
    EARNING_STATUSES.includes(line.trangThai) &&
    student.trangThai !== 'hoc_thu';
  const reversed = new Set(
    given.flatMap((row) =>
      row.daoCuaId == null ? [] : [Number(row.daoCuaId)],
    ),
  );
  const levels = await readLevels(connection);

  for (const kind of AUTOMATIC_KINDS) {
    const wanted = earns && (kind === 'co_mat' || line.daLamBtvn);
    const standing = given.filter(
      (row) =>
        row.loai === kind &&
        row.daoCuaId == null &&
        !reversed.has(Number(row.id)),
    );
    if (wanted && standing.length === 0 && on && levels[kind] > 0) {
      await addPoints(connection, {
        hocVienId: line.hocVienId,
        coSoId: Number(lesson.coSoId),
        diem: levels[kind],
        loai: kind,
        buoiHocId: line.buoiHocId,
        nguoiTaoId: line.userId,
      });
    }
    if (wanted) continue;
    for (const row of standing) {
      await addPoints(connection, {
        hocVienId: line.hocVienId,
        coSoId: Number(row.coSoId),
        diem: -Number(row.diem),
        loai: kind,
        buoiHocId: line.buoiHocId,
        daoCuaId: Number(row.id),
        nguoiTaoId: line.userId,
      });
    }
  }
}
