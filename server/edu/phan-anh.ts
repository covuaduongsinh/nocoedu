import {
  PHAN_ANH_MO,
  PHAN_ANH_MUC_DO,
  PHAN_ANH_SLA_GIO,
  type PhanAnhMucDo,
} from '../../shared/edu-phan-anh.js';

/**
 * The rules of a complaint (D2-07), pure so they are tested alone. The deadline is worked out here from the moment it
 * was received and its severity; a client never sends it.
 */
export const isOpen = (status: string): boolean =>
  (PHAN_ANH_MO as readonly string[]).includes(status);

/** The deadline: the moment of receipt plus the hours of the severity. */
export function deadline(received: Date, severity: PhanAnhMucDo): Date {
  return new Date(received.getTime() + PHAN_ANH_SLA_GIO[severity] * 3_600_000);
}

/** Past its deadline: still open and the deadline is behind us, or resolved after it. */
export function isOverdue(
  row: { trangThai: string; hanXuLy: Date; giaiQuyetLuc: Date | null },
  now: Date,
): boolean {
  if (isOpen(row.trangThai)) return row.hanXuLy.getTime() < now.getTime();
  return (
    row.giaiQuyetLuc != null &&
    row.giaiQuyetLuc.getTime() > row.hanXuLy.getTime()
  );
}

/** Lowering the severity is a decision of a person who may; raising it is not. */
export const isDowngrade = (from: string, to: string): boolean =>
  (PHAN_ANH_MUC_DO as readonly string[]).indexOf(to) <
  (PHAN_ANH_MUC_DO as readonly string[]).indexOf(from);

export interface ComplaintRow {
  readonly trangThai: string;
  readonly nguyenNhan: string | null;
  readonly hanXuLy: Date;
  readonly giaiQuyetLuc: Date | null;
  readonly diemHaiLong: number | null;
}

/** Counts by cause, the share resolved on time and the average satisfaction. */
export function complaintStats(rows: readonly ComplaintRow[]): {
  tong: number;
  theoNguyenNhan: Record<string, number>;
  daGiaiQuyet: number;
  dungHan: number;
  tiLeDungHan: number | null;
  csat: number | null;
  soKhaoSat: number;
} {
  const theoNguyenNhan: Record<string, number> = {};
  let daGiaiQuyet = 0;
  let dungHan = 0;
  let scoreSum = 0;
  let scores = 0;
  for (const row of rows) {
    const cause = row.nguyenNhan ?? 'chua_ro';
    theoNguyenNhan[cause] = (theoNguyenNhan[cause] ?? 0) + 1;
    if (!isOpen(row.trangThai) && row.giaiQuyetLuc) {
      daGiaiQuyet += 1;
      if (row.giaiQuyetLuc.getTime() <= row.hanXuLy.getTime()) dungHan += 1;
    }
    if (row.diemHaiLong != null) {
      scoreSum += row.diemHaiLong;
      scores += 1;
    }
  }
  return {
    tong: rows.length,
    theoNguyenNhan,
    daGiaiQuyet,
    dungHan,
    tiLeDungHan: daGiaiQuyet
      ? Math.round((dungHan / daGiaiQuyet) * 1000) / 10
      : null,
    csat: scores ? Math.round((scoreSum / scores) * 100) / 100 : null,
    soKhaoSat: scores,
  };
}
