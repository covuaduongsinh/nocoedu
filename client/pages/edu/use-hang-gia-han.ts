import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useEffect, useState } from 'react';

import { post } from './kit.js';

interface RenewalRow {
  readonly id: number;
  readonly hocVienId: number;
  readonly ma: string;
  readonly hoTen: string;
  readonly soBuoiConLai: number;
  readonly ngayGui: string;
}
export interface RenewalList {
  readonly tong: number;
  readonly yeuCau: readonly RenewalRow[];
}

/**
 * Whether the caller has a queue of renewal requests (D4-05), and how many wait. They hold `edu.giaHan` `view` and the
 * server has the parent portal open: while it is off the path does not exist, so nothing shows.
 */
export function useRenewalQueue(reloadKey: number): {
  on: boolean;
  open: number;
  canProcess: boolean;
} {
  const api = useApiClient();
  const { can: canView } = useCan({
    resource: { type: 'composite', id: 'edu.giaHan' },
    action: 'view',
  });
  const { can: canProcess } = useCan({
    resource: { type: 'composite', id: 'edu.giaHan' },
    action: 'process',
  });
  const [open, setOpen] = useState<number>();
  useEffect(() => {
    if (!canView) return undefined;
    let live = true;
    (
      post(api, '/giaHan/danhSach', { limit: 1 }) as Promise<{
        data: RenewalList;
      }>
    )
      .then((body) => {
        if (live) setOpen(body.data.tong);
      })
      .catch(() => {
        if (live) setOpen(undefined);
      });
    return () => {
      live = false;
    };
  }, [api, canView, reloadKey]);
  const on = canView && open !== undefined;
  return { on, open: on ? open : 0, canProcess: on && canProcess };
}
