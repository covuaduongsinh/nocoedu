import { useApiClient } from '@nocobase/app-client';
import { useCallback, useEffect, useState } from 'react';

import type { Row } from '../kit.js';

/** What the two screens that take a register share: the statuses and the students of a session. */
export const STATUSES = [
  'co_mat',
  'vang_co_phep',
  'vang_khong_phep',
  'hoc_bu',
  // Present, nothing deducted (`server/edu/so-du.ts`).
  'hoc_thu',
  'tang',
] as const;
/** Excused, no make-up (E-03): offered only where the branch has turned it on for the day of the lesson. */
export const NO_MAKEUP = 'vang_co_phep_khong_bu';
export type Status = (typeof STATUSES)[number] | typeof NO_MAKEUP;
/** `''` = nobody has marked this student: the line is not sent when the register is saved. */
export type MarkStatus = Status | '';
/** A child who only comes to try: marked "trial" or absent, never anything that takes a lesson off him (D2-02a). */
export const TRIAL_STATUSES = [
  'hoc_thu',
  'vang_co_phep',
  'vang_khong_phep',
] as const satisfies readonly Status[];

/**
 * The statuses offered on one line: a trial child's own short list; otherwise every status, with "excused, no make-up"
 * only when the lesson takes it (`vangKhongBu`) or the line is already marked so.
 */
export function statusChoices(
  isTrial: boolean,
  noMakeup: boolean,
  current: MarkStatus,
): readonly Status[] {
  if (isTrial) return TRIAL_STATUSES;
  return noMakeup || current === NO_MAKEUP
    ? [...STATUSES, NO_MAKEUP]
    : STATUSES;
}

export const QUICK_TAGS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export type Loading<T> =
  | { readonly state: 'loading' }
  | { readonly state: 'error' }
  | { readonly state: 'ready'; readonly value: T };

/** One student on the register of a lesson, as `/buoiHoc/danhSachDiemDanh` lists them. */
export interface RosterStudent extends Row {
  /** `null` for a student the caller may mark but not read (a make-up student, one who moved class). */
  readonly soBuoiConLai: number | null;
  /** A child who booked a trial lesson that day. */
  readonly hocThu?: boolean;
  /** A student of another class added to this lesson. */
  readonly hocBu?: boolean;
  /** On hold with a saved line: shown, never changed. */
  readonly chiDoc?: boolean;
  /** The family said the child will not come (V-09). */
  readonly baoNghi?: 'dung_han' | 'muon' | null;
}

export interface SessionRoster {
  readonly hocVien: readonly RosterStudent[];
  readonly diemDanh: readonly Row[];
  /** Whether this lesson may be marked "excused, no make-up" (the branch turned it on for its day). */
  readonly vangKhongBu?: boolean;
}

/**
 * The students and the saved marks of one lesson: the one list both screens and the server use (V-05). `reload` keeps
 * the old list on screen until the new one arrives, so nothing typed in the register is lost.
 */
export function useSessionRoster(buoiHocId: number): {
  readonly result: Loading<SessionRoster>;
  readonly reload: () => void;
} {
  const api = useApiClient();
  const [version, setVersion] = useState(0);
  const [done, setDone] = useState<{
    id: number;
    value: Loading<SessionRoster>;
  }>();
  useEffect(() => {
    if (!buoiHocId) return;
    let live = true;
    api
      .request<{ data: SessionRoster }>({
        path: '/buoiHoc/danhSachDiemDanh',
        method: 'POST',
        json: { buoiHocId },
      })
      .then((response) => {
        if (live)
          setDone({
            id: buoiHocId,
            value: { state: 'ready', value: response.data },
          });
      })
      .catch(() => {
        if (live) setDone({ id: buoiHocId, value: { state: 'error' } });
      });
    return () => {
      live = false;
    };
  }, [api, buoiHocId, version]);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return {
    result:
      buoiHocId && done?.id === buoiHocId ? done.value : { state: 'loading' },
    reload,
  };
}

/** What "present" means for this student: a trial child and a make-up student have their own status. */
export const presentStatus = (student: RosterStudent | undefined): Status =>
  student?.hocThu ? 'hoc_thu' : student?.hocBu ? 'hoc_bu' : 'co_mat';

/**
 * What an unmarked line comes filled in with. A notice in time is leave. A late one decides nothing: the line stays
 * unmarked until the coach chooses. Otherwise "present", and only for a lesson of today.
 */
export function suggestedStatus(
  student: RosterStudent | undefined,
  isToday: boolean,
): MarkStatus {
  if (student?.baoNghi === 'muon') return '';
  if (student?.baoNghi === 'dung_han') return 'vang_co_phep';
  return isToday ? presentStatus(student) : '';
}
