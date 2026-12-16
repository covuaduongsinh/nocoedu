import type { DatabaseManager } from '@nocobase/db';

import { todayVn } from './so-du.js';

type Query = ReturnType<DatabaseManager['connection']>['query'];

/** Where a change of the status of a contact came from (`eduLienHeLichSu.nguon`). */
export const CONTACT_STATUS_SOURCES = [
  'giao_dien',
  'cham_soc',
  'hen_hoc_thu',
  'huy_hoc_thu',
  'ket_qua_hoc_thu',
  'dang_ky',
] as const;
export type ContactStatusSource = (typeof CONTACT_STATUS_SOURCES)[number];

export interface ContactStatusChange {
  readonly lienHeId: number;
  readonly coSoId: number;
  readonly tuTrangThai: string | null;
  readonly denTrangThai: string;
  readonly lyDoKhongChot?: string | null;
  readonly nguon: ContactStatusSource;
  readonly nguoiThucHienId: string | null;
  readonly ngay?: string;
}

/**
 * The one place the status of an admissions contact is written down. Every route that changes `eduLienHe.trangThai`
 * calls this in the same transaction as the change, so the history and the status never disagree. It writes the history
 * row only; the caller writes the status. A change to the status the contact already has leaves no row.
 */
export async function recordContactStatus(
  query: Query,
  change: ContactStatusChange,
): Promise<boolean> {
  if (change.tuTrangThai === change.denTrangThai) return false;
  await query
    .insertInto('eduLienHeLichSu')
    .values({
      lienHeId: change.lienHeId,
      coSoId: change.coSoId,
      tuTrangThai: change.tuTrangThai,
      denTrangThai: change.denTrangThai,
      lyDoKhongChot: change.lyDoKhongChot ?? null,
      nguon: change.nguon,
      nguoiThucHienId: change.nguoiThucHienId,
      ngay: change.ngay ?? todayVn(),
      createdAt: new Date(),
    })
    .execute();
  return true;
}
