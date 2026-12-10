import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useEffect, useState } from 'react';

import { post } from '../kit.js';

/**
 * Whether the caller may use homework by link (D3-06): they hold `edu.btvn` `view` and the server has the feature on (a
 * probe of `/btvn/danhSach`; while `EDU_BTVN_PUBLIC_PAGE` is off that path does not exist and answers 404).
 */
export function useHomework(): { on: boolean; canManage: boolean } {
  const api = useApiClient();
  const { can: canView } = useCan({
    resource: { type: 'composite', id: 'edu.btvn' },
    action: 'view',
  });
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.btvn' },
    action: 'manage',
  });
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!canView) return undefined;
    let live = true;
    post(api, '/btvn/danhSach', { limit: 1 })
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
