import type { DatabaseManager } from '@nocobase/db';

import {
  LIEN_HE_OPEN_STATUSES,
  LIEN_HE_RECALL_STATUSES,
  isOpenLienHe,
} from '../../shared/edu-lien-he-status.js';
import { asText } from './names.js';
import { chunksOf } from './read-all.js';

/**
 * The lead pool of a branch (G5, M04 of `docs/plans/2026-12-16-ke-hoach-dua-nococrm-b2c-vao-nocoedu.md`). A lead is an
 * open admissions contact; it is "in the pool" while `eduLienHe.nguoiPhuTrachId` is empty. This file holds the rules (pure
 * where it can be) and the one atomic write; the routes are in `routes/edu-kho-lead.ts`, the nightly recall in
 * `providers/edu-kho-lead-job.ts`.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

/** Most leads one night of the automatic recall puts back, so a wrongly set switch cannot empty a branch at once. */
export const RECALL_LIMIT = 200;
export const LEAD_REASON_MAX = 200;
/** The reason written on a lead the nightly job put back. */
export const AUTO_RECALL_REASON = 'thu_hoi_tu_dong';

/** The Vietnam calendar day (`YYYY-MM-DD`) of an instant given as a Date or text; `null` when it is not one. */
function vnDayOf(value: unknown): string | null {
  const date =
    value instanceof Date
      ? value
      : typeof value === 'string' || typeof value === 'number'
        ? new Date(value)
        : null;
  if (date == null || Number.isNaN(date.getTime())) return null;
  return new Date(date.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (both `YYYY-MM-DD`); `null` when either is unreadable or `to` is earlier. */
function daysBetween(from: string, to: string): number | null {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  return Math.round((end - start) / 86_400_000);
}

/** A lead nobody has taken: open, with no person in charge. */
export const isInPool = (contact: {
  trangThai: unknown;
  nguoiPhuTrachId: unknown;
}): boolean => isOpenLienHe(contact.trangThai) && !contact.nguoiPhuTrachId;

/**
 * Takes a lead for `userId` only if nobody has it and it is still open: one conditional `UPDATE`, so two people taking
 * the same lead at once cannot both win (the second one's `WHERE` matches nothing). The caller reads the owner afterwards
 * to know who won; taking one's own lead again changes nothing.
 */
export async function claimLead(
  query: Query,
  id: number,
  userId: string,
  now: Date,
): Promise<void> {
  await query
    .updateTable('eduLienHe')
    .set({
      nguoiPhuTrachId: userId,
      phuTrachLuc: now,
      daThaLuc: null,
      lyDoTha: null,
    })
    .where('id', '=', id)
    .where('nguoiPhuTrachId', 'is', null)
    .where('trangThai', 'in', [...LIEN_HE_OPEN_STATUSES])
    .execute();
}

/** The person in charge of a contact now, or `null` (in the pool), or `undefined` when the contact does not exist. */
export async function leadOwner(
  query: Query,
  id: number,
): Promise<string | null | undefined> {
  const row = await query
    .selectFrom('eduLienHe')
    .select('nguoiPhuTrachId')
    .where('id', '=', id)
    .executeTakeFirst();
  if (!row) return undefined;
  return row.nguoiPhuTrachId ? asText(row.nguoiPhuTrachId) : null;
}

/**
 * Puts a lead back in the pool, but only while `from` is still its person in charge, so a lead somebody else has taken in
 * the meantime is not taken away. Returns whether it changed.
 */
export async function releaseLead(
  query: Query,
  id: number,
  from: string,
  reason: string,
  now: Date,
): Promise<boolean> {
  await query
    .updateTable('eduLienHe')
    .set({
      nguoiPhuTrachId: null,
      phuTrachLuc: null,
      daThaLuc: now,
      lyDoTha: reason,
    })
    .where('id', '=', id)
    .where('nguoiPhuTrachId', '=', from)
    .execute();
  return (await leadOwner(query, id)) === null;
}

/**
 * The accounts that may be given a lead of a branch: every administrator, and the managers listed for that branch.
 * Disabled accounts are left out. A lead is never given to a coach or an accountant.
 */
export async function leadTakers(
  database: DatabaseManager,
  coSoId: number,
): Promise<string[]> {
  const q = database.connection().query;
  const admins = await q
    .selectFrom('authorizationPermissionSetAssignments')
    .select('subjectId')
    .where('subjectType', '=', 'user')
    .where('permissionSetKey', '=', 'edu_quan_tri')
    .execute();
  const managerSet = await q
    .selectFrom('authorizationPermissionSetAssignments')
    .select('subjectId')
    .where('subjectType', '=', 'user')
    .where('permissionSetKey', '=', 'edu_quan_ly_co_so')
    .execute();
  const listed = await q
    .selectFrom('eduCoSoQuanLy')
    .select('userId')
    .where('coSoId', '=', coSoId)
    .execute();
  const ofBranch = new Set(listed.map((row) => asText(row.userId)));
  const candidates = [
    ...new Set([
      ...admins.map((row) => asText(row.subjectId)),
      ...managerSet
        .map((row) => asText(row.subjectId))
        .filter((id) => ofBranch.has(id)),
    ]),
  ];
  if (candidates.length === 0) return [];
  const active = await q
    .selectFrom('user')
    .select('id')
    .where('id', 'in', candidates)
    .where('disabledAt', 'is', null)
    .execute();
  return active.map((row) => asText(row.id));
}

export interface RecallCandidate {
  readonly id: number;
  readonly trangThai: string;
  readonly nguoiPhuTrachId: string | null;
  /** When the person in charge took the lead; empty for one taken before the pool existed (never recalled). */
  readonly phuTrachLuc: unknown;
}

/**
 * The leads a branch's recall puts back: still `moi` or `dang_cham_soc` (one with a trial booked is being worked), with a
 * person in charge who took it on a known day, and with no logged talk and no taking for MORE than `days` days. Idle days
 * run from the later of the day it was taken and its latest logged talk (Vietnam days). A lead with no known day is never
 * recalled: it cannot be dated, so it is left alone. At most `limit`, the longest idle first (then the lower id), so the
 * result does not depend on the order of the input.
 */
export function leadsToRecall(
  contacts: readonly RecallCandidate[],
  lastTalk: ReadonlyMap<number, string>,
  today: string,
  days: number,
  limit: number = RECALL_LIMIT,
): number[] {
  if (!Number.isInteger(days) || days < 1) return [];
  const due: { id: number; idleSince: string }[] = [];
  for (const contact of contacts) {
    if (
      !(LIEN_HE_RECALL_STATUSES as readonly string[]).includes(
        contact.trangThai,
      )
    )
      continue;
    if (!contact.nguoiPhuTrachId) continue;
    const taken = vnDayOf(contact.phuTrachLuc);
    if (taken == null) continue;
    const talk = lastTalk.get(contact.id);
    const idleSince = talk != null && talk > taken ? talk : taken;
    const idle = daysBetween(idleSince, today);
    if (idle != null && idle > days) due.push({ id: contact.id, idleSince });
  }
  return due
    .sort((a, b) => a.idleSince.localeCompare(b.idleSince) || a.id - b.id)
    .slice(0, Math.max(0, limit))
    .map((item) => item.id);
}

/**
 * The nightly recall: for each branch whose `thuHoiLeadSauNgay` is set, the idle leads go back in the pool. A branch
 * without the switch is not touched. Returns how many leads were put back.
 */
export async function recallIdleLeads(
  database: DatabaseManager,
  today: string,
  now: Date,
): Promise<number> {
  const q = database.connection().query;
  const branches = await q
    .selectFrom('eduCoSo')
    .select(['id', 'thuHoiLeadSauNgay'])
    .where('thuHoiLeadSauNgay', 'is not', null)
    .execute();
  let left = RECALL_LIMIT;
  let recalled = 0;
  for (const branch of branches) {
    if (left <= 0) break;
    const days = Number(branch.thuHoiLeadSauNgay);
    const open = await q
      .selectFrom('eduLienHe')
      .select(['id', 'trangThai', 'nguoiPhuTrachId', 'phuTrachLuc'])
      .where('coSoId', '=', Number(branch.id))
      .where('trangThai', 'in', [...LIEN_HE_RECALL_STATUSES])
      .where('nguoiPhuTrachId', 'is not', null)
      .execute();
    const lastTalk = new Map<number, string>();
    for (const part of chunksOf(
      open.map((row) => Number(row.id)),
      400,
    )) {
      const talks = await q
        .selectFrom('eduTuongTac')
        .select((eb) => ['lienHeId', eb.fn.max('ngay').as('ngay')])
        .where('lienHeId', 'in', part)
        .groupBy('lienHeId')
        .execute();
      for (const talk of talks)
        lastTalk.set(Number(talk.lienHeId), asText(talk.ngay));
    }
    const ids = leadsToRecall(
      open.map((row) => ({
        id: Number(row.id),
        trangThai: asText(row.trangThai),
        nguoiPhuTrachId: asText(row.nguoiPhuTrachId) || null,
        phuTrachLuc: row.phuTrachLuc,
      })),
      lastTalk,
      today,
      days,
      left,
    );
    for (const id of ids) {
      const owner = open.find((row) => Number(row.id) === id)?.nguoiPhuTrachId;
      if (
        owner &&
        (await releaseLead(q, id, asText(owner), AUTO_RECALL_REASON, now))
      )
        recalled += 1;
    }
    left -= ids.length;
  }
  return recalled;
}
