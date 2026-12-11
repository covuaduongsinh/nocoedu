import type { DatabaseManager } from '@nocobase/db';

import {
  NHAC_LOAI,
  parseMoc,
  type NhacLoai,
} from '../../shared/edu-luat-nhac.js';
import { asText } from './names.js';

/**
 * The reminder rules (D2-08). A kind with no row in `eduLuatNhac` keeps the default below, which is what the reminders
 * did before the table existed, so a database that never opens the settings page behaves as it always did.
 */
export interface NhacRule {
  readonly loai: NhacLoai;
  readonly batDat: boolean;
  /** Days before the due day to remind on, the largest first; `[0]` is "the day itself and every day after". */
  readonly moc: readonly number[];
  /** Permission sets whose holders are told, besides the managers of each branch (`root` is always added). */
  readonly nguoiNhan: readonly string[];
  /** True when no row exists and the default applies. */
  readonly macDinh: boolean;
}

interface NhacKind {
  /** Whether a list of days before the due day makes sense: tuition has no due day of its own. */
  readonly coMoc: boolean;
  readonly nguoiNhan: readonly string[];
  /** The message goes to the coach it is about, so there are no recipients to choose. */
  readonly chiHlv?: boolean;
  /** Off until the administrator turns it on. */
  readonly macDinhTat?: boolean;
}

/** What each kind is: the code of the kind and who is told when nobody changed it. */
export const NHAC_REGISTRY: Readonly<Record<NhacLoai, NhacKind>> = {
  tuyen_sinh: { coMoc: true, nguoiNhan: ['edu_quan_tri'] },
  hoc_phi: { coMoc: false, nguoiNhan: ['edu_quan_tri', 'edu_ke_toan'] },
  // Days before the birthday (D2-11); 0 is the day itself only.
  sinh_nhat: { coMoc: true, nguoiNhan: ['edu_quan_tri'] },
  // Complaints still open past their deadline (D2-07): the deadline is on each complaint, so no list of days.
  phan_anh: { coMoc: false, nguoiNhan: ['edu_quan_tri'] },
  // The 21:00 message about sessions nobody took (V-08).
  // The Monday morning message of counts (V-20).
  tin_thu_hai: {
    coMoc: false,
    nguoiNhan: ['edu_quan_tri'],
    macDinhTat: true,
  },
  diem_danh_quen: {
    coMoc: false,
    nguoiNhan: [],
    chiHlv: true,
    macDinhTat: true,
  },
};

export function defaultRule(loai: NhacLoai): NhacRule {
  return {
    loai,
    batDat: !NHAC_REGISTRY[loai].macDinhTat,
    moc: [0],
    nguoiNhan: NHAC_REGISTRY[loai].nguoiNhan,
    macDinh: true,
  };
}

function ruleOf(
  loai: NhacLoai,
  row: Record<string, unknown> | undefined,
): NhacRule {
  if (!row) return defaultRule(loai);
  const moc = NHAC_REGISTRY[loai].coMoc ? parseMoc(asText(row.mocNgay)) : [0];
  const people = asText(row.nguoiNhan)
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  return {
    loai,
    batDat: row.batDat === true || row.batDat === 1,
    moc: moc.length > 0 ? moc : [0],
    nguoiNhan: people.length > 0 ? people : NHAC_REGISTRY[loai].nguoiNhan,
    macDinh: false,
  };
}

export async function loadRules(
  database: DatabaseManager,
): Promise<readonly NhacRule[]> {
  const rows = await database
    .connection()
    .query.selectFrom('eduLuatNhac')
    .selectAll()
    .execute();
  const byKind = new Map(
    rows.map((row) => [asText(row.loai), row as Record<string, unknown>]),
  );
  return NHAC_LOAI.map((loai) => ruleOf(loai, byKind.get(loai)));
}

export async function loadRule(
  database: DatabaseManager,
  loai: NhacLoai,
): Promise<NhacRule> {
  const row = await database
    .connection()
    .query.selectFrom('eduLuatNhac')
    .selectAll()
    .where('loai', '=', loai)
    .executeTakeFirst();
  return ruleOf(loai, row);
}

/** `today` plus a number of days, both as `YYYY-MM-DD` (the club's calendar day, no time zone arithmetic). */
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
