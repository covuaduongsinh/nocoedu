import { useApiClient } from '@nocobase/app-client';
import { useEffect, useState } from 'react';

export interface LeadOwner {
  readonly lienHeId: number;
  readonly nguoiId: string;
  readonly ten: string;
  readonly laToi: boolean;
}

/**
 * Who has each contact on the page (G5): one request for the ids on the screen, only those someone has. A failure leaves
 * the cards without a name rather than blocking the board.
 */
export function useLeadOwners(
  ids: readonly number[],
  version: number,
): ReadonlyMap<number, LeadOwner> {
  const api = useApiClient();
  const wanted = JSON.stringify([...new Set(ids)].sort((a, b) => a - b));
  const key = `${wanted}:${version}`;
  const [done, setDone] = useState<{
    key: string;
    owners: ReadonlyMap<number, LeadOwner>;
  }>();
  useEffect(() => {
    const list = JSON.parse(wanted) as number[];
    if (list.length === 0) return undefined;
    let live = true;
    api
      .request<{ data: { nguoi: LeadOwner[] } }>({
        path: '/khoLead/nguoiPhuTrach',
        method: 'POST',
        json: { lienHeIds: list.slice(0, 100) },
      })
      .then((response) => {
        if (live)
          setDone({
            key,
            owners: new Map(
              response.data.nguoi.map((owner) => [owner.lienHeId, owner]),
            ),
          });
      })
      .catch(() => {
        if (live) setDone({ key, owners: new Map() });
      });
    return () => {
      live = false;
    };
  }, [api, wanted, key]);
  return done?.key === key ? done.owners : new Map();
}
