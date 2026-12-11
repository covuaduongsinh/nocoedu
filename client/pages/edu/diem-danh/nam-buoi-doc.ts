import { useApiClient } from '@nocobase/app-client';
import { useEffect, useState } from 'react';

import { post } from '../kit.js';

export interface RecentLesson {
  readonly ngay: string;
  readonly loai: 'co_mat' | 'vang' | 'khong_ro';
}

const NONE: ReadonlyMap<number, readonly RecentLesson[]> = new Map();

/** The last days of class of these students (V-11). Nothing is shown when the answer cannot be read. */
export function useRecentLessons(
  ids: readonly number[],
): ReadonlyMap<number, readonly RecentLesson[]> {
  const api = useApiClient();
  const key = JSON.stringify(ids);
  const [done, setDone] = useState<{
    key: string;
    value: ReadonlyMap<number, readonly RecentLesson[]>;
  }>();
  useEffect(() => {
    const hocVienIds = JSON.parse(key) as number[];
    if (hocVienIds.length === 0) return;
    let live = true;
    void (
      post(api, '/diemDanh/ganDay', { hocVienIds }) as Promise<{
        data?: { hocVienId: number; buoi: RecentLesson[] }[];
      }>
    )
      .then((response) => {
        if (live)
          setDone({
            key,
            value: new Map(
              (response.data ?? []).map((row) => [row.hocVienId, row.buoi]),
            ),
          });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [api, key]);
  return done?.key === key ? done.value : NONE;
}
