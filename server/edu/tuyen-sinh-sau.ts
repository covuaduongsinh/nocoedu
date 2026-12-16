import { isOpenLienHe } from '../../shared/edu-lien-he-status.js';

/**
 * Three deeper admissions reports (G4, M08 and M11 of `docs/plans/2026-12-16-ke-hoach-dua-nococrm-b2c-vao-nocoedu.md`),
 * all derived from data the application already keeps: no table, no money, no probability. This file is pure (no
 * database, no clock): the reading is in `tuyen-sinh-sau-bao-cao.ts`, so every rule below is tested on its own.
 *
 * The "stage" of an open contact is derived, never stored: new (nobody has answered), called (a logged talk or the
 * contact is in care), booked (a trial lesson is booked), came (it came to try).
 */
export const STAGES = ['moi', 'daGoi', 'daHen', 'daDen'] as const;
export type Stage = (typeof STAGES)[number];

/** The age buckets of an open contact in days since it arrived; the last one has no upper limit. */
export const AGE_BUCKETS = [
  { key: 'd0_7', from: 0, to: 7 },
  { key: 'd8_30', from: 8, to: 30 },
  { key: 'd31_90', from: 31, to: 90 },
  { key: 'd91', from: 91, to: Number.POSITIVE_INFINITY },
] as const;
export type AgeBucket = (typeof AGE_BUCKETS)[number]['key'];

/** The Vietnam calendar day (`YYYY-MM-DD`) of an instant; `null` for a missing or unreadable one. */
export function vnDayOf(value: unknown): string | null {
  if (value == null || value === '') return null;
  // The database gives a Date (PostgreSQL) or text (SQLite); anything else is not an instant.
  const date =
    value instanceof Date
      ? value
      : typeof value === 'string' || typeof value === 'number'
        ? new Date(value)
        : null;
  if (date == null) return null;
  if (Number.isNaN(date.getTime())) return null;
  return new Date(date.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (both `YYYY-MM-DD`); `null` when either is not a day or `to` is before `from`. */
export function daysBetween(from: string, to: string): number | null {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  return Math.round((end - start) / 86_400_000);
}

export interface ConversionContact {
  readonly thang: string;
  readonly coSoId: number;
  readonly ngayTao: string;
  readonly trangThai: string;
  /** When the first student was made for the contact (`eduLienHe.chuyenDoiLuc`), or null. */
  readonly chuyenDoiLuc: unknown;
}

export interface ConversionRow {
  thang: string;
  coSoId: number;
  lienHe: number;
  daChuyenDoi: number;
  /** Average days from the day it arrived to the day it converted; `null` when none has a known day. */
  trungBinhNgay: number | null;
  /** Enrolled contacts whose conversion day is not known (old contacts imported before the field existed). */
  khongRo: number;
}

/**
 * Days from "contact arrived" to "converted", by month of arrival and branch. A contact has a conversion day only
 * through `chuyenDoiLuc`; one that is enrolled without it is counted under `khongRo` and left out of the average
 * instead of being guessed. A conversion before the arrival day (bad data) is left out too, and counted as unknown.
 */
export function computeConversion(
  contacts: readonly ConversionContact[],
): ConversionRow[] {
  const groups = new Map<string, ConversionContact[]>();
  for (const contact of contacts) {
    const key = JSON.stringify([contact.thang, contact.coSoId]);
    groups.set(key, [...(groups.get(key) ?? []), contact]);
  }
  return [...groups.values()].map((list) => {
    const first = list[0];
    const days: number[] = [];
    let unknown = 0;
    let converted = 0;
    for (const item of list) {
      const day = vnDayOf(item.chuyenDoiLuc);
      if (day != null) {
        converted += 1;
        const gap = daysBetween(item.ngayTao, day);
        if (gap == null) unknown += 1;
        else days.push(gap);
      } else if (item.trangThai === 'da_chot') {
        unknown += 1;
      }
    }
    return {
      thang: first.thang,
      coSoId: first.coSoId,
      lienHe: list.length,
      daChuyenDoi: converted,
      trungBinhNgay: days.length
        ? Math.round((days.reduce((sum, n) => sum + n, 0) * 10) / days.length) /
          10
        : null,
      khongRo: unknown,
    };
  });
}

export interface BacklogContact {
  readonly coSoId: number;
  readonly ngayTao: string;
  readonly trangThai: string;
  readonly daGoi: boolean;
  readonly daHen: boolean;
  readonly daDen: boolean;
}

export interface BacklogRow {
  coSoId: number;
  giaiDoan: Stage;
  d0_7: number;
  d8_30: number;
  d31_90: number;
  d91: number;
  tong: number;
}

/** The derived stage of an open contact: the furthest step it reached. */
export function stageOf(contact: BacklogContact): Stage {
  if (contact.daDen) return 'daDen';
  if (contact.daHen || contact.trangThai === 'hen_hoc_thu') return 'daHen';
  if (contact.daGoi || contact.trangThai !== 'moi') return 'daGoi';
  return 'moi';
}

/** The age bucket of a contact that arrived on `ngayTao`, seen on `today`; a day in the future counts as new. */
export function bucketOf(ngayTao: string, today: string): AgeBucket | null {
  const age = daysBetween(ngayTao, today) ?? (ngayTao > today ? 0 : null);
  if (age == null) return null;
  return (
    AGE_BUCKETS.find((bucket) => age >= bucket.from && age <= bucket.to)?.key ??
    null
  );
}

/**
 * Open contacts by branch, stage and age (the closed ones are not backlog). A contact whose arrival day is unreadable is
 * left out of every bucket rather than put in a wrong one.
 */
export function computeBacklog(
  contacts: readonly BacklogContact[],
  today: string,
): BacklogRow[] {
  const rows = new Map<string, BacklogRow>();
  for (const contact of contacts) {
    if (!isOpenLienHe(contact.trangThai)) continue;
    const bucket = bucketOf(contact.ngayTao, today);
    if (bucket == null) continue;
    const stage = stageOf(contact);
    const key = `${contact.coSoId}|${stage}`;
    const row = rows.get(key) ?? {
      coSoId: contact.coSoId,
      giaiDoan: stage,
      d0_7: 0,
      d8_30: 0,
      d31_90: 0,
      d91: 0,
      tong: 0,
    };
    row[bucket] += 1;
    row.tong += 1;
    rows.set(key, row);
  }
  return [...rows.values()].sort(
    (a, b) =>
      a.coSoId - b.coSoId ||
      STAGES.indexOf(a.giaiDoan) - STAGES.indexOf(b.giaiDoan),
  );
}

export interface WorkloadTask {
  readonly nguoiDuocGiaoId: string | null;
  readonly trangThai: string;
  readonly hanXuLy: string | null;
}

export interface WorkloadRow {
  nguoiId: string | null;
  lienHeDangPhuTrach: number;
  viecMo: number;
  viecQuaHan: number;
}

/**
 * The load of each person on admissions: the open contacts they are in charge of (`nguoiPhuTrachId`) and their open
 * tasks about those contacts, of which the late ones (a deadline day before `today`). A task or contact with nobody in
 * charge is one row with `nguoiId` null, so work nobody owns is visible. Closed contacts and done tasks do not count.
 */
export function computeWorkload(
  contacts: readonly { nguoiPhuTrachId: string | null; trangThai: string }[],
  tasks: readonly WorkloadTask[],
  today: string,
): WorkloadRow[] {
  const rows = new Map<string, WorkloadRow>();
  const rowOf = (id: string | null): WorkloadRow => {
    const key = id ?? '';
    const row = rows.get(key) ?? {
      nguoiId: id,
      lienHeDangPhuTrach: 0,
      viecMo: 0,
      viecQuaHan: 0,
    };
    rows.set(key, row);
    return row;
  };
  for (const contact of contacts) {
    if (isOpenLienHe(contact.trangThai))
      rowOf(contact.nguoiPhuTrachId).lienHeDangPhuTrach += 1;
  }
  for (const task of tasks) {
    if (task.trangThai !== 'mo') continue;
    const row = rowOf(task.nguoiDuocGiaoId);
    row.viecMo += 1;
    if (task.hanXuLy != null && today > task.hanXuLy) row.viecQuaHan += 1;
  }
  return [...rows.values()].sort(
    (a, b) =>
      b.viecQuaHan - a.viecQuaHan ||
      b.viecMo + b.lienHeDangPhuTrach - (a.viecMo + a.lienHeDangPhuTrach) ||
      // Ties: named people first (by id), the row of work nobody owns last, so the order never depends on the input.
      Number(a.nguoiId === null) - Number(b.nguoiId === null) ||
      (a.nguoiId ?? '').localeCompare(b.nguoiId ?? ''),
  );
}
