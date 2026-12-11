import type { DatabaseManager } from '@nocobase/db';

import { asText } from './names.js';
import { chunksOf } from './read-all.js';
import { addDays } from './so-du.js';

/**
 * The calls of a freeze that is about to end (V-13): the family is called before the sessions are lost, and the system
 * knows whether they were told. Nothing here moves a session or a deadline.
 *
 * - The call is due from 14 days before the deadline, and once more from 7 days before it.
 * - The family is "told" only by a talk that reached them: `lien_lac_duoc` or `tu_choi`. A message sent (`da_nhan`)
 *   counts only after somebody answered and a staff member wrote that down. A satisfaction survey is not about this.
 * - Without that, the latest talk only puts the call off: nobody answered → until tomorrow; a message sent → 3 days;
 *   "call me later" → until that day, but never past the day before the deadline.
 */
export const FREEZE_CALL_DAYS = 14;
export const FREEZE_RECALL_DAYS = 7;
/** This close to the deadline with nobody told, the administrator is reminded. */
export const FREEZE_ESCALATE_DAYS = 3;
export const SENT_SNOOZE_DAYS = 3;
/** The results that mean the family heard it. */
export const REACHED_RESULTS: readonly string[] = ['lien_lac_duoc', 'tu_choi'];

export interface FreezeTalk {
  readonly id: number;
  readonly ngay: string;
  readonly ketQua: string;
  readonly loai: string;
  readonly henLai: string | null;
}

const about = (talks: readonly FreezeTalk[], since: string): FreezeTalk[] =>
  talks.filter((t) => t.loai !== 'khao_sat' && t.ngay >= since);

const reachedSince = (
  talks: readonly FreezeTalk[],
  since: string,
): string | null => {
  let day: string | null = null;
  for (const t of about(talks, since))
    if (REACHED_RESULTS.includes(t.ketQua) && (day === null || t.ngay > day))
      day = t.ngay;
  return day;
};

/** Whether the latest talk since `since` puts the call off beyond `today`. */
function putOff(
  talks: readonly FreezeTalk[],
  since: string,
  today: string,
  lastDay: string | null,
): boolean {
  let latest: FreezeTalk | undefined;
  for (const t of about(talks, since))
    if (
      !latest ||
      t.ngay > latest.ngay ||
      (t.ngay === latest.ngay && t.id > latest.id)
    )
      latest = t;
  if (!latest) return false;
  if (latest.ketQua === 'da_nhan')
    return today < addDays(latest.ngay, SENT_SNOOZE_DAYS);
  if (latest.ketQua === 'hen_lai' && latest.henLai) {
    const until =
      lastDay !== null && latest.henLai > lastDay ? lastDay : latest.henLai;
    return today < until;
  }
  return latest.ngay >= today;
}

/** The day the family was last told that this freeze ends, or `null` when nobody has. */
export function freezeToldDay(
  hanCuoi: string,
  talks: readonly FreezeTalk[],
): string | null {
  return reachedSince(talks, addDays(hanCuoi, -FREEZE_CALL_DAYS));
}

/** Whether the call about the deadline is due today. A freeze past its deadline is not a call of this kind. */
export function freezeCallDue(
  hanCuoi: string,
  talks: readonly FreezeTalk[],
  today: string,
): boolean {
  const first = addDays(hanCuoi, -FREEZE_CALL_DAYS);
  if (today < first || today > hanCuoi) return false;
  const second = addDays(hanCuoi, -FREEZE_RECALL_DAYS);
  if (reachedSince(talks, today >= second ? second : first)) return false;
  return !putOff(talks, first, today, addDays(hanCuoi, -1));
}

/** Whether the day the student was expected back has passed and nobody has reached the family since. */
export function returnCallDue(
  ngayHenQuayLai: string,
  talks: readonly FreezeTalk[],
  today: string,
): boolean {
  if (today <= ngayHenQuayLai) return false;
  const since = addDays(ngayHenQuayLai, 1);
  if (reachedSince(talks, since)) return false;
  return !putOff(talks, since, today, null);
}

type Query = ReturnType<DatabaseManager['connection']>['query'];

/**
 * The talks about each student since `since`: those that name the student, and those with a parent that name no child.
 * Read with the structural query for students the caller already sees.
 */
export async function readFreezeTalks(
  connection: { readonly query: Query },
  hocVienIds: readonly number[],
  since: string,
): Promise<Map<number, FreezeTalk[]>> {
  const out = new Map<number, FreezeTalk[]>();
  const columns = [
    'id',
    'hocVienId',
    'phuHuynhId',
    'ngay',
    'ketQua',
    'loai',
    'henLai',
  ] as const;
  const toTalk = (row: Record<string, unknown>): FreezeTalk => ({
    id: Number(row.id),
    ngay: asText(row.ngay),
    ketQua: asText(row.ketQua),
    loai: asText(row.loai),
    henLai: asText(row.henLai) || null,
  });
  const add = (student: number, talk: FreezeTalk): void => {
    const list = out.get(student);
    if (list) list.push(talk);
    else out.set(student, [talk]);
  };
  for (const part of chunksOf([...new Set(hocVienIds)], 400)) {
    const own = await connection.query
      .selectFrom('eduTuongTac')
      .select([...columns])
      .where('hocVienId', 'in', part)
      .where('ngay', '>=', since)
      .execute();
    for (const row of own) add(Number(row.hocVienId), toTalk(row));
    const links = await connection.query
      .selectFrom('eduHocVienPhuHuynh')
      .select(['hocVienId', 'phuHuynhId'])
      .where('hocVienId', 'in', part)
      .execute();
    if (links.length === 0) continue;
    const family = await connection.query
      .selectFrom('eduTuongTac')
      .select([...columns])
      .where(
        'phuHuynhId',
        'in',
        links.map((link) => Number(link.phuHuynhId)),
      )
      .where('hocVienId', 'is', null)
      .where('ngay', '>=', since)
      .execute();
    for (const link of links)
      for (const row of family)
        if (Number(row.phuHuynhId) === Number(link.phuHuynhId))
          add(Number(link.hocVienId), toTalk(row));
  }
  return out;
}
