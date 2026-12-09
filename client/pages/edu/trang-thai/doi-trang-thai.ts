import type { ApiClient } from '@nocobase/app-client';

import { post } from '../kit.js';

export interface StatusReason {
  readonly lyDo: string;
  readonly ghiChu: string;
}

export const NO_REASON: StatusReason = { lyDo: '', ghiChu: '' };

/** The one route that changes the status of a student; a pause or a stop carries its reason. */
export function changeStatus(
  api: ApiClient,
  id: unknown,
  trangThai: string,
  reason: StatusReason = NO_REASON,
): Promise<unknown> {
  return post(api, 'hocVien/doiTrangThai', {
    id,
    trangThai,
    ...(reason.lyDo ? { lyDo: reason.lyDo } : {}),
    ...(reason.ghiChu.trim() ? { ghiChu: reason.ghiChu.trim() } : {}),
  });
}
