import { useApiClient } from '@nocobase/app-client';
import { useEffect, useState } from 'react';

export interface FamilyRisk {
  readonly phuHuynhId: number;
  readonly ma: string;
  readonly hoTen: string;
  readonly diem: number;
  readonly muc: 'thap' | 'trung_binh' | 'cao';
  readonly lyDo: readonly string[];
}
export interface FamilyRisks {
  readonly rows: readonly FamilyRisk[];
  readonly tong: number;
  readonly thieu: readonly string[];
}

/**
 * `/phuHuynh/ruiRo`, asked only when `body` is given (a caller who may not read the care log asks nothing).
 * `null` until the answer of this very request is in.
 */
export function useFamilyRisks(body: { phuHuynhIds?: number[] } | null): {
  data: FamilyRisks | null;
  failed: boolean;
  reload: () => void;
} {
  const api = useApiClient();
  const [version, setVersion] = useState(0);
  const json = body ? JSON.stringify(body) : null;
  const key = json === null ? null : `${version}:${json}`;
  const [done, setDone] = useState<{
    key: string;
    data: FamilyRisks | null;
  }>();
  useEffect(() => {
    if (key === null || json === null) return;
    let live = true;
    api
      .request<{ data: FamilyRisks }>({
        path: '/phuHuynh/ruiRo',
        method: 'POST',
        json: JSON.parse(json) as unknown,
      })
      .then((response) => {
        if (live) setDone({ key, data: response.data });
      })
      .catch(() => {
        if (live) setDone({ key, data: null });
      });
    return () => {
      live = false;
    };
  }, [api, key, json]);
  const current = done && done.key === key ? done : undefined;
  return {
    data: current?.data ?? null,
    failed: current !== undefined && current.data === null,
    reload: () => setVersion((v) => v + 1),
  };
}
