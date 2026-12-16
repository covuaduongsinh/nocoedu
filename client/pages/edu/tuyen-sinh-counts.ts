import { useApiClient } from '@nocobase/app-client';
import { useEffect, useState } from 'react';

import {
  LIEN_HE_STATUSES,
  isOpenLienHe,
  type LienHeStatus,
} from '../../../shared/edu-lien-he-status.js';
import { pageFilter } from './kit.js';

export type LienHeCounts = Readonly<Record<LienHeStatus, number>>;

/**
 * How many contacts are in each state, counted by the server for the whole list that matches the search, not from the
 * page on the screen (the board and its figures used to count one page of 25). One `count` per state; `version` asks
 * again after a change.
 */
export function useLienHeCounts(
  search: string,
  version: number,
  poolOnly = false,
): LienHeCounts | null {
  const api = useApiClient();
  const [done, setDone] = useState<{ key: string; counts: LienHeCounts }>();
  const key = `${search.trim()}:${version}:${poolOnly}`;
  useEffect(() => {
    const controller = new AbortController();
    const term = search;
    void Promise.all(
      LIEN_HE_STATUSES.map(async (status) => {
        // A closed contact is never in the pool: nothing to count, nothing to ask.
        if (poolOnly && !isOpenLienHe(status)) return [status, 0] as const;
        const filter = pageFilter({
          page: 1,
          search: term,
          searchFields: ['hoTen', 'soDienThoai'],
          where: { trangThai: status },
          ...(poolOnly ? { whereEmptyText: ['nguoiPhuTrachId'] } : {}),
        });
        const response = await api.request<{ data: number }>({
          path: 'lienHe/count',
          method: 'POST',
          json: { filter },
        });
        return [status, Number(response.data) || 0] as const;
      }),
    )
      .then((entries) => {
        if (!controller.signal.aborted)
          setDone({
            key,
            counts: Object.fromEntries(entries) as LienHeCounts,
          });
      })
      .catch(() => {
        // The figures stay as they were; the list itself reports its own error.
      });
    return () => controller.abort();
  }, [api, key, search, poolOnly]);
  return done?.key === key ? done.counts : null;
}
