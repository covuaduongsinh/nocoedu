import type { DatabaseManager } from '@nocobase/db';

import { HOC_VIEN_STATUSES } from '../../shared/edu-hoc-vien-status.js';
import {
  needsReason,
  type TrangThaiNguon,
} from '../../shared/edu-ly-do-nghi.js';
import { todayVn } from './so-du.js';

type Query = ReturnType<DatabaseManager['connection']>['query'];

export interface StatusChange {
  readonly hocVienId: number;
  readonly coSoId: number;
  readonly tuTrangThai: string | null;
  readonly denTrangThai: string;
  readonly lyDo?: string | null;
  readonly ghiChu?: string | null;
  readonly nguon: TrangThaiNguon;
  readonly nguoiThucHienId: string | null;
  readonly ngay?: string;
}

/** Why a change of status is refused before anything is written: an unknown status, or a leave without a reason. */
export function statusChangeProblem(
  to: string,
  reason: string | null | undefined,
): { reason: string; field: string } | null {
  if (!(HOC_VIEN_STATUSES as readonly string[]).includes(to))
    return { reason: 'EDU_INVALID_STATUS', field: 'trangThai' };
  if (needsReason(to) && !reason)
    return { reason: 'EDU_REASON_REQUIRED', field: 'lyDo' };
  return null;
}

/**
 * The one place a student's status is written down. Every route that changes `eduHocVien.trangThai` calls this in the
 * same transaction as the change, so the history and the status never disagree. It writes the history row only; the
 * caller writes the status. A change to the status the student already has leaves no row.
 */
export async function recordStatusChange(
  query: Query,
  change: StatusChange,
): Promise<boolean> {
  if (change.tuTrangThai === change.denTrangThai) return false;
  await query
    .insertInto('eduHocVienTrangThai')
    .values({
      hocVienId: change.hocVienId,
      coSoId: change.coSoId,
      tuTrangThai: change.tuTrangThai,
      denTrangThai: change.denTrangThai,
      lyDo: change.lyDo ?? null,
      ghiChu: change.ghiChu ? change.ghiChu : null,
      ngay: change.ngay ?? todayVn(),
      nguon: change.nguon,
      nguoiThucHienId: change.nguoiThucHienId,
      createdAt: new Date(),
    })
    .execute();
  return true;
}
