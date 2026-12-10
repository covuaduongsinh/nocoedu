import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useEffect, useState } from 'react';

import { post } from '../kit.js';

/**
 * Whether the caller may use the parent portal links (D4-01b): they hold `edu.congPhuHuynh` `view` and the server has
 * the portal open (a probe of `/congPhuHuynh/danhSach`; while `EDU_PARENT_PORTAL` is off, or production names no
 * trusted proxy, that path does not exist and answers 404, so no button shows).
 */
export function usePortal(): { on: boolean; canManage: boolean } {
  const api = useApiClient();
  const { can: canView } = useCan({
    resource: { type: 'composite', id: 'edu.congPhuHuynh' },
    action: 'view',
  });
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.congPhuHuynh' },
    action: 'manage',
  });
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!canView) return undefined;
    let live = true;
    // One parent id keeps the probe's answer small.
    post(api, '/congPhuHuynh/danhSach', { phuHuynhIds: [1] })
      .then(() => {
        if (live) setOn(true);
      })
      .catch(() => {
        if (live) setOn(false);
      });
    return () => {
      live = false;
    };
  }, [api, canView]);
  return { on: canView && on, canManage: canView && on && canManage };
}
