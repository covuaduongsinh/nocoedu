import { useApiClient } from '@nocobase/app-client';
import { useEffect, useState } from 'react';

import { text, type Row } from '../kit.js';

export interface Holiday {
  readonly tuNgay: string;
  readonly denNgay: string;
  readonly coSoId: number | null;
  readonly lyDo: string;
  readonly trangThai: string;
}

/** Why a register cannot be written. The server refuses these too; the screen only says so first. */
export type SessionLock =
  | { readonly kind: 'future' }
  | { readonly kind: 'hoan' | 'huy' | 'nghi_le'; readonly reason: string };

export function useHolidays(): readonly Holiday[] {
  const api = useApiClient();
  const [holidays, setHolidays] = useState<readonly Holiday[]>([]);
  useEffect(() => {
    let live = true;
    api
      .request<{ data: Holiday[] }>({
        path: '/lichNghi/danhSach',
        method: 'POST',
        json: {},
      })
      .then((response) => {
        if (live && Array.isArray(response.data)) setHolidays(response.data);
      })
      .catch(() => {
        if (live) setHolidays([]);
      });
    return () => {
      live = false;
    };
  }, [api]);
  return holidays;
}

export function sessionLock(
  session: Row,
  coSoId: unknown,
  holidays: readonly Holiday[],
  today: string,
): SessionLock | null {
  const status = session.trangThai;
  if (status === 'hoan' || status === 'huy')
    return { kind: status, reason: text(session.lyDoNghi) };
  const day = text(session.ngay);
  const holiday = holidays.find(
    (item) =>
      item.trangThai === 'hieu_luc' &&
      item.tuNgay <= day &&
      day <= item.denNgay &&
      (item.coSoId === null || item.coSoId === coSoId),
  );
  if (holiday) return { kind: 'nghi_le', reason: holiday.lyDo };
  return day > today ? { kind: 'future' } : null;
}
