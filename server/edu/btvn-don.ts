import type { DatabaseManager } from '@nocobase/db';

import { asText } from './names.js';
import { chunksOf } from './read-all.js';
import { addDays } from './so-du.js';

/**
 * The clean-up of homework by link (D3-06): what a child left behind is not kept for ever.
 *
 * - A link that was revoked or ran out more than `LINK_KEEP_DAYS` ago is deleted. It opens nothing any more; the days
 *   in between let a coach still see "expired" or "revoked" next to the name.
 * - The work of a homework (every move a child tried) is deleted `WORK_KEEP_DAYS` after the homework was last used:
 *   the latest of the day it was given, closed or due and the last move of any student, and only when no link of it
 *   still works. The homework itself stays; it names no child.
 */
export const LINK_KEEP_DAYS = 30;
export const WORK_KEEP_DAYS = 180;

const DAY_MS = 86_400_000;

const timeOf = (value: unknown): number =>
  value == null ? 0 : new Date(value as string).getTime();

export async function purgeOldHomework(
  database: DatabaseManager,
  now: Date = new Date(),
): Promise<{ soLink: number; soBtvn: number; soLuotLam: number }> {
  const nowMs = now.getTime();
  const linkCutoff = nowMs - LINK_KEEP_DAYS * DAY_MS;
  const workCutoff = nowMs - WORK_KEEP_DAYS * DAY_MS;
  return database.transaction(async (connection) => {
    const q = connection.query;
    const links = await q
      .selectFrom('eduBtvnLink')
      .select(['id', 'btvnId', 'hetHan', 'thuHoiLuc'])
      .execute();
    const live = new Set<number>();
    const dead: number[] = [];
    /** The last moment any link of a homework could still be used. */
    const linkUsed = new Map<number, number>();
    for (const link of links) {
      const expires = timeOf(link.hetHan);
      const revoked = link.thuHoiLuc == null ? null : timeOf(link.thuHoiLuc);
      const ended = revoked === null ? expires : Math.min(revoked, expires);
      const homework = Number(link.btvnId);
      if (revoked === null && expires > nowMs) live.add(homework);
      else if (ended < linkCutoff) dead.push(Number(link.id));
      linkUsed.set(homework, Math.max(linkUsed.get(homework) ?? 0, ended));
    }

    const works = await q
      .selectFrom('eduBtvnLuotLam')
      .select(['btvnId', 'capNhatLuc'])
      .execute();
    const moved = new Map<number, number>();
    for (const work of works) {
      const homework = Number(work.btvnId);
      moved.set(
        homework,
        Math.max(moved.get(homework) ?? 0, timeOf(work.capNhatLuc)),
      );
    }
    const old: number[] = [];
    for (const part of chunksOf([...moved.keys()], 400)) {
      const rows = await q
        .selectFrom('eduBtvn')
        .select(['id', 'createdAt', 'updatedAt', 'hanNop'])
        .where('id', 'in', part)
        .execute();
      const found = new Map(rows.map((row) => [Number(row.id), row]));
      for (const id of part) {
        if (live.has(id)) continue;
        const row = found.get(id);
        const due = asText(row?.hanNop);
        const lastUsed = Math.max(
          moved.get(id) ?? 0,
          linkUsed.get(id) ?? 0,
          timeOf(row?.createdAt),
          timeOf(row?.updatedAt),
          // The whole of the due day, in Vietnam time.
          due ? Date.parse(`${addDays(due, 1)}T00:00:00+07:00`) : 0,
        );
        if (lastUsed < workCutoff) old.push(id);
      }
    }

    let soLuotLam = 0;
    for (const part of chunksOf(old, 400)) {
      const done = await q
        .deleteFrom('eduBtvnLuotLam')
        .where('btvnId', 'in', part)
        .execute();
      soLuotLam += Number(done.deletedCount);
    }
    for (const part of chunksOf(dead, 400))
      await q.deleteFrom('eduBtvnLink').where('id', 'in', part).execute();
    return { soLink: dead.length, soBtvn: old.length, soLuotLam };
  });
}
