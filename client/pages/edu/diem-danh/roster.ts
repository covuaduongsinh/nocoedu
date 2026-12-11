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
export type Status = (typeof STATUSES)[number];
/** `''` = nobody has marked this student: the line is not sent when the register is saved. */
export type MarkStatus = Status | '';
/** A child who only comes to try: marked "trial" or absent, never anything that takes a lesson off him (D2-02a). */
export const TRIAL_STATUSES = [
  'hoc_thu',
  'vang_co_phep',
  'vang_khong_phep',
] as const satisfies readonly Status[];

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
}

export interface SessionRoster {
  readonly hocVien: readonly RosterStudent[];
  readonly diemDanh: readonly Row[];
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
