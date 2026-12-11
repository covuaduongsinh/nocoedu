import { useApiClient } from '@nocobase/app-client';
import { useEffect, useState } from 'react';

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

/** The students of one class who are still studying: one request for the class, not for every student of the club. */
export function useRoster(lopId: number): Loading<Row[]> {
  const api = useApiClient();
  const [result, setResult] = useState<{
    lopId: number;
    value: Loading<Row[]>;
  }>();
  useEffect(() => {
    if (!lopId) return;
    let live = true;
    api
      .request<{ data: Row[] }>({
        path: 'hocVien/findMany',
        method: 'POST',
        json: { filter: { lopId, trangThai: 'dang_hoc' }, limit: 100 },
      })
      .then((response) => {
        if (live)
          setResult({
            lopId,
            value: { state: 'ready', value: response.data },
          });
      })
      .catch(() => {
        if (live) setResult({ lopId, value: { state: 'error' } });
      });
    return () => {
      live = false;
    };
  }, [api, lopId]);
  return lopId && result?.lopId === lopId ? result.value : { state: 'loading' };
}

/**
 * The children who booked a trial lesson on the day of this session. They are in no class, so the class list does not
 * hold them. `undefined` while loading; an account that may not read them keeps the plain class list.
 */
export function useTrialStudents(buoiHocId: number): Row[] | undefined {
  const api = useApiClient();
  const [result, setResult] = useState<{ id: number; rows: Row[] }>();
  useEffect(() => {
    if (!buoiHocId) return;
    let live = true;
    api
      .request<{ data?: { hocVien?: Row[] } }>({
        path: '/hocThu/theoBuoi',
        method: 'POST',
        json: { buoiHocId },
      })
      .then((response) => {
        if (live)
          setResult({ id: buoiHocId, rows: response.data?.hocVien ?? [] });
      })
      .catch(() => {
        if (live) setResult({ id: buoiHocId, rows: [] });
      });
    return () => {
      live = false;
    };
  }, [api, buoiHocId]);
  return result?.id === buoiHocId ? result.rows : undefined;
}
