import { useApiClient } from '@nocobase/app-client';
import { useEffect, useState } from 'react';

interface Coach {
  readonly id: string;
  readonly ten: string;
}

/**
 * The coaches who may be put on a session: only those free at its time (E-02 PR2), and how many others are busy. The
 * server never names the busy ones.
 */
export function useFreeCoaches(sessionId: number): {
  readonly coaches: readonly Coach[];
  readonly busy: number;
} {
  const api = useApiClient();
  const [found, setFound] = useState<{ coaches: Coach[]; busy: number }>({
    coaches: [],
    busy: 0,
  });
  useEffect(() => {
    let live = true;
    void api
      .request<{ data: Coach[]; meta?: { soBan?: number } }>({
        path: `/diemDanh/giaoVien?ungVien=1&buoiHocId=${sessionId}`,
        method: 'POST',
        json: {},
      })
      .then((response) => {
        if (live)
          setFound({
            coaches: response.data,
            busy: response.meta?.soBan ?? 0,
          });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [api, sessionId]);
  return found;
}
