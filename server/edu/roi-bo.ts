/**
 * Leaving and coming back, worked out from the status history (D2-06). Pure: the reports of `roi-bo-bao-cao.ts` read the
 * rows, this file only counts them.
 *
 * - A **leave** is a change to `da_nghi` (stopped) or `tam_nghi` (paused). A student who goes from stopped to paused is
 *   still away: that is not a second leave.
 * - A **return** is the next change to any other status. A pause that turns into a stop ends without a return.
 */
export interface StatusRow {
  readonly id: number;
  readonly hocVienId: number;
  readonly coSoId: number;
  readonly tuTrangThai: string | null;
  readonly denTrangThai: string;
  readonly lyDo: string | null;
  readonly ngay: string;
}

export interface Leave {
  readonly hocVienId: number;
  /** The branch the student left, from the history row. */
  readonly coSoId: number;
  readonly loai: 'da_nghi' | 'tam_nghi';
  readonly ngay: string;
  readonly lyDo: string | null;
  readonly ngayQuayLai: string | null;
}

export interface ChurnRow {
  thang: string;
  coSoId: number;
  lyDo: string | null;
  nghiHan: number;
  tamNghi: number;
  /** How many of these leaves have ended with the student coming back. */
  daQuayLai: number;
}

/** A student who stopped this recently is the first to call. */
export const RECENT_LEAVE_DAYS = 30;
/** After this many days the care queue no longer raises `win_back`. */
export const WIN_BACK_LAST_DAYS = 60;

export type WinBackGroup = 'moi_nghi' | 'dang_cho' | 'lau' | 'da_quay_lai';

type Open = { -readonly [K in keyof Leave]: Leave[K] };

export function leavesOf(history: readonly StatusRow[]): Leave[] {
  const byStudent = new Map<number, StatusRow[]>();
  for (const row of history) {
    const list = byStudent.get(row.hocVienId) ?? [];
    list.push(row);
    byStudent.set(row.hocVienId, list);
  }
  const out: Leave[] = [];
  for (const rows of byStudent.values()) {
    rows.sort((a, b) => a.ngay.localeCompare(b.ngay) || a.id - b.id);
    let open: Open | null = null;
    for (const row of rows) {
      const to = row.denTrangThai;
      if (to === 'da_nghi' || to === 'tam_nghi') {
        // Already away: stopped, or the same kind of leave again.
        if (open && ['da_nghi', to].includes(open.loai)) continue;
        open = {
          hocVienId: row.hocVienId,
          coSoId: row.coSoId,
          loai: to,
          ngay: row.ngay,
          lyDo: row.lyDo,
          ngayQuayLai: null,
        };
        out.push(open);
      } else if (open) {
        open.ngayQuayLai = row.ngay;
        open = null;
      }
    }
  }
  return out;
}

/** Leaves by the month they happened, the branch and the reason. */
export function computeChurn(leaves: readonly Leave[]): ChurnRow[] {
  const rows = new Map<string, ChurnRow>();
  for (const leave of leaves) {
    const thang = leave.ngay.slice(0, 7);
    const key = JSON.stringify([thang, leave.coSoId, leave.lyDo]);
    const row = rows.get(key) ?? {
      thang,
      coSoId: leave.coSoId,
      lyDo: leave.lyDo,
      nghiHan: 0,
      tamNghi: 0,
      daQuayLai: 0,
    };
    if (leave.loai === 'da_nghi') row.nghiHan += 1;
    else row.tamNghi += 1;
    if (leave.ngayQuayLai) row.daQuayLai += 1;
    rows.set(key, row);
  }
  return [...rows.values()];
}

export function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );
}

export function winBackGroup(leave: Leave, today: string): WinBackGroup {
  if (leave.ngayQuayLai) return 'da_quay_lai';
  const away = daysBetween(leave.ngay, today);
  if (away <= RECENT_LEAVE_DAYS) return 'moi_nghi';
  return away <= WIN_BACK_LAST_DAYS ? 'dang_cho' : 'lau';
}
