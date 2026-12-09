import type { DatabaseManager } from '@nocobase/db';

import { asText } from './names.js';

/**
 * The work of the coaches for a month (L5-1 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * The work is not typed in by the coach: it is the sessions taught. A session counts once it was taken (its attendance
 * is `da_diem_danh`), so a postponed or cancelled session counts for nothing, and a make-up session is a session like any
 * other. The main teacher of a session is `eduBuoiHoc.hlvId` (or a second main teacher of `eduBuoiHocGiaoVien`); an
 * assistant is a `tro_giang` row there, paid at their own rate per session (`eduHoSoGv.thuLaoTroGiang`). Manual rows of
 * `eduChamCong` add or take sessions at the rate they were written with. Money is whole dong. Nothing here is a bonus:
 * the headcount bonus of the main teacher is the pay period (L5-2).
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

/** The first month the pay periods run from; the work of December is worked out as before, from the Lark data. */
export const WORK_START_MONTH = '2027-01';

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/u;

/** The reasons a manual row may have (decision of the plan: chosen from a list, never free text alone). */
export const MANUAL_REASONS = [
  'quen_cham',
  'giao_vien_nuoc_ngoai',
  'doi_soat',
  'khac',
] as const;
export type ManualReason = (typeof MANUAL_REASONS)[number];

export const ROLES = ['chinh', 'tro_giang'] as const;
export type WorkRole = (typeof ROLES)[number];

/** The most sessions a manual row may add or take at once. */
export const MAX_MANUAL_SESSIONS = 31;

export interface CoachWork {
  readonly userId: string;
  readonly ten: string;
  readonly soBuoiChinh: number;
  readonly soBuoiTroGiang: number;
  readonly chinhTayChinh: number;
  readonly chinhTayTroGiang: number;
  readonly donGiaChinh: number;
  /** `null` when no rate was set for the assistant: the sessions are counted and not priced. */
  readonly donGiaTroGiang: number | null;
  readonly tienChinh: number;
  readonly tienTroGiang: number;
  /** Money of the manual rows, at the rate of each row (it may be negative). */
  readonly tienChinhTay: number;
  readonly tong: number;
}

export interface ManualRow {
  readonly id: number;
  readonly userId: string;
  readonly soBuoi: number;
  readonly vaiTro: string;
  readonly donGia: number;
  readonly lyDo: string;
  /** On a reversing row: the id of the row it reverses. */
  readonly daoNguocId: number | null;
  readonly ghiChu: string | null;
  readonly nguoiGhiId: string;
  readonly createdAt: string;
}

export interface MonthWork {
  readonly thang: string;
  /** True for a month before the pay periods start: shown for reference, worked out from Lark data elsewhere. */
  readonly truocKyLuong: boolean;
  readonly rows: readonly CoachWork[];
  readonly chinhTay: readonly ManualRow[];
  readonly tong: number;
}

const bump = (map: Map<string, number>, key: string, by = 1): void => {
  map.set(key, (map.get(key) ?? 0) + by);
};

const isoDate = (value: unknown): string =>
  value instanceof Date ? value.toISOString() : asText(value);

/** The work of a month for every coach with a profile, or for one coach (`onlyUserId`). */
export async function workOfMonth(
  q: Query,
  thang: string,
  onlyUserId?: string,
): Promise<MonthWork> {
  const profileQuery = q
    .selectFrom('eduHoSoGv')
    .select(['userId', 'tenVietTat', 'thuLaoMotBuoi', 'thuLaoTroGiang'])
    .orderBy('id');
  const profiles = await (
    onlyUserId ? profileQuery.where('userId', '=', onlyUserId) : profileQuery
  ).execute();
  const sessions = await q
    .selectFrom('eduBuoiHoc')
    .select(['id', 'hlvId'])
    .where('ngay', 'like', `${thang}-%`)
    .where('trangThai', '=', 'da_diem_danh')
    .execute();
  const taught = new Map<string, number>();
  const hlvOf = new Map<number, string>();
  for (const row of sessions) {
    if (row.hlvId == null) continue;
    hlvOf.set(Number(row.id), asText(row.hlvId));
    bump(taught, asText(row.hlvId));
  }
  const takenIds = new Set(sessions.map((row) => Number(row.id)));
  const assisting = new Map<string, number>();
  const others = await q
    .selectFrom('eduBuoiHocGiaoVien')
    .select(['buoiHocId', 'userId', 'vaiTro'])
    .where('ngay', 'like', `${thang}-%`)
    .execute();
  for (const row of others) {
    const buoiId = Number(row.buoiHocId);
    if (!takenIds.has(buoiId)) continue;
    const userId = asText(row.userId);
    if (row.vaiTro === 'tro_giang') bump(assisting, userId);
    // A second main teacher of the same session is paid as a main teacher (once, never the teacher of the session twice).
    else if (row.vaiTro === 'chinh' && hlvOf.get(buoiId) !== userId)
      bump(taught, userId);
  }
  const manualQuery = q
    .selectFrom('eduChamCong')
    .select([
      'id',
      'userId',
      'soBuoi',
      'vaiTro',
      'donGia',
      'lyDo',
      'daoNguocId',
      'ghiChu',
      'nguoiGhiId',
      'createdAt',
    ])
    .where('thang', '=', thang)
    .where('nguon', '=', 'chinh_tay')
    .orderBy('id');
  const manual = await (
    onlyUserId ? manualQuery.where('userId', '=', onlyUserId) : manualQuery
  ).execute();
  const manualSessions = new Map<string, number>();
  const manualAssistant = new Map<string, number>();
  const manualMoney = new Map<string, number>();
  for (const row of manual) {
    const userId = asText(row.userId);
    const soBuoi = Number(row.soBuoi);
    bump(
      row.vaiTro === 'tro_giang' ? manualAssistant : manualSessions,
      userId,
      soBuoi,
    );
    bump(manualMoney, userId, soBuoi * Number(row.donGia));
  }
  const ids = profiles.map((p) => asText(p.userId));
  const users = ids.length
    ? await q
        .selectFrom('user')
        .select(['id', 'name'])
        .where('id', 'in', ids)
        .execute()
    : [];
  const names = new Map(users.map((u) => [asText(u.id), asText(u.name)]));
  const rows: CoachWork[] = profiles.map((p) => {
    const userId = asText(p.userId);
    const donGiaChinh = Number(p.thuLaoMotBuoi);
    const donGiaTroGiang =
      p.thuLaoTroGiang == null ? null : Number(p.thuLaoTroGiang);
    const soBuoiChinh = taught.get(userId) ?? 0;
    const soBuoiTroGiang = assisting.get(userId) ?? 0;
    const tienChinh = soBuoiChinh * donGiaChinh;
    const tienTroGiang = soBuoiTroGiang * (donGiaTroGiang ?? 0);
    const tienChinhTay = manualMoney.get(userId) ?? 0;
    return {
      userId,
      ten: asText(p.tenVietTat) || (names.get(userId) ?? ''),
      soBuoiChinh,
      soBuoiTroGiang,
      chinhTayChinh: manualSessions.get(userId) ?? 0,
      chinhTayTroGiang: manualAssistant.get(userId) ?? 0,
      donGiaChinh,
      donGiaTroGiang,
      tienChinh,
      tienTroGiang,
      tienChinhTay,
      tong: tienChinh + tienTroGiang + tienChinhTay,
    };
  });
  return {
    thang,
    truocKyLuong: thang < WORK_START_MONTH,
    rows,
    chinhTay: manual.map((row) => ({
      id: Number(row.id),
      userId: asText(row.userId),
      soBuoi: Number(row.soBuoi),
      vaiTro: asText(row.vaiTro),
      donGia: Number(row.donGia),
      lyDo: asText(row.lyDo),
      daoNguocId: row.daoNguocId == null ? null : Number(row.daoNguocId),
      ghiChu: row.ghiChu == null ? null : asText(row.ghiChu),
      nguoiGhiId: asText(row.nguoiGhiId),
      createdAt: isoDate(row.createdAt),
    })),
    tong: rows.reduce((sum, row) => sum + row.tong, 0),
  };
}
