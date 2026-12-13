import type { DatabaseManager } from '@nocobase/db';

import { eduError } from '../routes/edu-support.js';
import { assertPeriodOpen, lockPeriod } from './cham-cong.js';
import { asText } from './names.js';
import { FIRST_PAID_DAY, type RateRole } from './thu-lao-moc.js';

/**
 * Writing the rate of a class and of a session (E-06 PR1 of `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`).
 * The tiers are read by `thu-lao-ba-bac.ts`; this module only writes, under the same rules as the profile milestones
 * of E-05 (`thu-lao-moc-ghi.ts`): nothing dated in a closed month, nothing before the first pay period, and a class rate
 * is only ever added after its latest milestone or removed when it is the latest, so the past is never rewritten.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

const refused = (reason: string, message: string, field?: string) =>
  eduError('FAILED_PRECONDITION', reason, message, field);

const roleOf = (value: unknown): RateRole =>
  value === 'tro_giang' ? 'tro_giang' : 'chinh';

async function assertProfile(q: Query, userId: string): Promise<void> {
  const profile = await q
    .selectFrom('eduHoSoGv')
    .select(['id'])
    .where('userId', '=', userId)
    .executeTakeFirst();
  if (!profile)
    throw eduError(
      'NOT_FOUND',
      'EDU_COACH_PROFILE_NOT_FOUND',
      'The coach has no profile.',
      'userId',
    );
}

/** Takes the lock of the pay period of the day and refuses a closed one, or a day before the first pay period. */
async function assertPayDayOpen(
  q: Query,
  ngay: string,
  field: string,
): Promise<void> {
  if (ngay < FIRST_PAID_DAY)
    throw refused(
      'EDU_WORK_PERIOD_NOT_STARTED',
      'The pay periods start from January 2027.',
      field,
    );
  await lockPeriod(q, ngay.slice(0, 7));
  await assertPeriodOpen(q, ngay);
}

export interface StoredClassRate {
  readonly id: number;
  readonly userId: string;
  readonly lopId: number;
  readonly vaiTro: RateRole;
  readonly ngayApDung: string;
  readonly soTien: number | null;
  readonly nguoiGhiId: string;
  readonly ghiLuc: string;
}

/** Every class milestone of a class, or of one coach in a class, oldest first within a coach and role. */
export async function classRatesOf(
  q: Query,
  lopId: number,
  userId?: string,
): Promise<StoredClassRate[]> {
  const base = q
    .selectFrom('eduThuLaoLop')
    .select([
      'id',
      'userId',
      'lopId',
      'vaiTro',
      'ngayApDung',
      'soTien',
      'nguoiGhiId',
      'ghiLuc',
    ])
    .where('lopId', '=', lopId)
    .orderBy('userId')
    .orderBy('vaiTro')
    .orderBy('ngayApDung');
  const rows = await (
    userId ? base.where('userId', '=', userId) : base
  ).execute();
  return rows.map((row) => ({
    id: Number(row.id),
    userId: asText(row.userId),
    lopId: Number(row.lopId),
    vaiTro: roleOf(row.vaiTro),
    ngayApDung: asText(row.ngayApDung).slice(0, 10),
    soTien: row.soTien == null ? null : Number(row.soTien),
    nguoiGhiId: asText(row.nguoiGhiId),
    ghiLuc: new Date(row.ghiLuc as string | Date).toISOString(),
  }));
}

export interface NewClassRate {
  readonly userId: string;
  readonly lopId: number;
  readonly vaiTro: RateRole;
  readonly ngayApDung: string;
  /** `null` ends the class rate from that day. */
  readonly soTien: number | null;
  readonly nguoiGhiId: string;
}

/**
 * Adds a class milestone, inside the caller's transaction. Refused when the coach has no profile or the class does not
 * exist, when the day is before the first pay period or in a closed month, when it is not after the latest milestone of
 * the coach, class and role, and when it ends a class rate that is not running (an empty amount needs a rate before it).
 */
export async function addClassRate(
  q: Query,
  input: NewClassRate,
): Promise<StoredClassRate> {
  await assertProfile(q, input.userId);
  const lop = await q
    .selectFrom('eduLop')
    .select(['id'])
    .where('id', '=', input.lopId)
    .executeTakeFirst();
  if (!lop)
    throw eduError(
      'NOT_FOUND',
      'EDU_CLASS_NOT_FOUND',
      'Class not found.',
      'lopId',
    );
  await assertPayDayOpen(q, input.ngayApDung, 'ngayApDung');
  const own = (await classRatesOf(q, input.lopId, input.userId)).filter(
    (rate) => rate.vaiTro === input.vaiTro,
  );
  const latest = own.at(-1);
  if (latest && input.ngayApDung <= latest.ngayApDung)
    throw refused(
      'EDU_RATE_NOT_AFTER_LATEST',
      'The day must be after the latest milestone of this role.',
      'ngayApDung',
    );
  if (input.soTien === null && (latest === undefined || latest.soTien === null))
    throw refused(
      'EDU_CLASS_RATE_NOTHING_TO_END',
      'There is no class rate running to end.',
      'soTien',
    );
  await q
    .insertInto('eduThuLaoLop')
    .values({
      userId: input.userId,
      lopId: input.lopId,
      vaiTro: input.vaiTro,
      ngayApDung: input.ngayApDung,
      soTien: input.soTien,
      nguoiGhiId: input.nguoiGhiId,
      ghiLuc: new Date(),
    })
    .execute();
  const added = (await classRatesOf(q, input.lopId, input.userId)).find(
    (rate) =>
      rate.vaiTro === input.vaiTro && rate.ngayApDung === input.ngayApDung,
  );
  if (!added) throw new Error('The class rate was not written.');
  return added;
}

/** Removes a class milestone, inside the caller's transaction: only the latest of its coach, class and role, only when its month is open. */
export async function removeLatestClassRate(
  q: Query,
  id: number,
): Promise<StoredClassRate> {
  const row = await q
    .selectFrom('eduThuLaoLop')
    .select(['userId', 'lopId'])
    .where('id', '=', id)
    .executeTakeFirst();
  const notFound = () =>
    eduError(
      'NOT_FOUND',
      'EDU_CLASS_RATE_NOT_FOUND',
      'Class rate not found.',
      'id',
    );
  if (!row) throw notFound();
  const all = await classRatesOf(q, Number(row.lopId), asText(row.userId));
  const target = all.find((rate) => rate.id === id);
  if (!target) throw notFound();
  const own = all.filter((rate) => rate.vaiTro === target.vaiTro);
  if (own.at(-1)?.id !== id)
    throw refused(
      'EDU_RATE_NOT_LATEST',
      'Only the latest milestone of a role may be removed.',
      'id',
    );
  await lockPeriod(q, target.ngayApDung.slice(0, 7));
  await assertPeriodOpen(q, target.ngayApDung);
  await q.deleteFrom('eduThuLaoLop').where('id', '=', id).execute();
  return target;
}

export interface SessionRateKey {
  readonly userId: string;
  readonly buoiHocId: number;
  readonly vaiTro: RateRole;
}

/**
 * The day of a session the coach is on in the role (the teacher of the session or a second main teacher for `chinh`, an
 * assistant row for `tro_giang`), with the pay period of that day locked and open. Refused otherwise.
 */
async function sessionDayFor(q: Query, key: SessionRateKey): Promise<string> {
  const session = await q
    .selectFrom('eduBuoiHoc')
    .select(['id', 'hlvId', 'ngay'])
    .where('id', '=', key.buoiHocId)
    .executeTakeFirst();
  if (!session)
    throw eduError(
      'NOT_FOUND',
      'EDU_SESSION_NOT_FOUND',
      'Session not found.',
      'buoiHocId',
    );
  const isTeacher =
    key.vaiTro === 'chinh' && asText(session.hlvId) === key.userId;
  const other = isTeacher
    ? undefined
    : await q
        .selectFrom('eduBuoiHocGiaoVien')
        .select(['id'])
        .where('buoiHocId', '=', key.buoiHocId)
        .where('userId', '=', key.userId)
        .where('vaiTro', '=', key.vaiTro)
        .executeTakeFirst();
  if (!isTeacher && !other)
    throw refused(
      'EDU_SESSION_RATE_NOT_ON_SESSION',
      'The coach does not work this session in this role.',
      'userId',
    );
  const ngay = asText(session.ngay).slice(0, 10);
  await assertPayDayOpen(q, ngay, 'buoiHocId');
  return ngay;
}

export interface NewSessionRate extends SessionRateKey {
  readonly soTien: number;
  /** At least five characters; free text, never logged or audited. */
  readonly lyDo: string;
  readonly nguoiGhiId: string;
}

/** Sets (or replaces) the rate of a coach for one session and role, inside the caller's transaction, while its month is open. */
export async function setSessionRate(
  q: Query,
  input: NewSessionRate,
): Promise<{ id: number }> {
  await assertProfile(q, input.userId);
  await sessionDayFor(q, input);
  const existing = await q
    .selectFrom('eduThuLaoBuoi')
    .select(['id'])
    .where('userId', '=', input.userId)
    .where('buoiHocId', '=', input.buoiHocId)
    .where('vaiTro', '=', input.vaiTro)
    .executeTakeFirst();
  const values = {
    soTien: input.soTien,
    lyDo: input.lyDo,
    nguoiGhiId: input.nguoiGhiId,
    ghiLuc: new Date(),
  };
  if (existing) {
    await q
      .updateTable('eduThuLaoBuoi')
      .set(values)
      .where('id', '=', Number(existing.id))
      .execute();
    return { id: Number(existing.id) };
  }
  await q
    .insertInto('eduThuLaoBuoi')
    .values({
      userId: input.userId,
      buoiHocId: input.buoiHocId,
      vaiTro: input.vaiTro,
      ...values,
    })
    .execute();
  const row = await q
    .selectFrom('eduThuLaoBuoi')
    .select(['id'])
    .where('userId', '=', input.userId)
    .where('buoiHocId', '=', input.buoiHocId)
    .where('vaiTro', '=', input.vaiTro)
    .executeTakeFirstOrThrow();
  return { id: Number(row.id) };
}

/** Clears the rate of a coach for one session and role, inside the caller's transaction, while its month is open. */
export async function clearSessionRate(
  q: Query,
  key: SessionRateKey,
): Promise<{ id: number }> {
  const existing = await q
    .selectFrom('eduThuLaoBuoi')
    .select(['id'])
    .where('userId', '=', key.userId)
    .where('buoiHocId', '=', key.buoiHocId)
    .where('vaiTro', '=', key.vaiTro)
    .executeTakeFirst();
  if (!existing)
    throw eduError(
      'NOT_FOUND',
      'EDU_SESSION_RATE_NOT_FOUND',
      'Session rate not found.',
      'buoiHocId',
    );
  const session = await q
    .selectFrom('eduBuoiHoc')
    .select(['ngay'])
    .where('id', '=', key.buoiHocId)
    .executeTakeFirst();
  if (session) {
    const ngay = asText(session.ngay).slice(0, 10);
    await lockPeriod(q, ngay.slice(0, 7));
    await assertPeriodOpen(q, ngay);
  }
  await q
    .deleteFrom('eduThuLaoBuoi')
    .where('id', '=', Number(existing.id))
    .execute();
  return { id: Number(existing.id) };
}

/** Whether a class pays its substitute at the class rate (E-06 PR2); `null` when the class does not exist. */
export async function substituteSwitchOf(
  q: Query,
  lopId: number,
): Promise<{ bat: boolean; hlvId: string | null } | null> {
  const row = await q
    .selectFrom('eduLop')
    .select(['thuLaoDayThayTheoLop', 'hlvId'])
    .where('id', '=', lopId)
    .executeTakeFirst();
  if (!row) return null;
  return {
    bat:
      row.thuLaoDayThayTheoLop === true ||
      Number(row.thuLaoDayThayTheoLop) === 1,
    hlvId: row.hlvId == null ? null : asText(row.hlvId),
  };
}

/**
 * Turns the substitute switch of a class on or off, inside the caller's transaction (E-06 PR2). It is not dated: it
 * moves the pay of every month not closed yet; a closed month reads its frozen lines and never moves.
 */
export async function setSubstituteSwitch(
  q: Query,
  lopId: number,
  bat: boolean,
): Promise<{ lopId: number; bat: boolean }> {
  const found = await q
    .selectFrom('eduLop')
    .select(['id'])
    .where('id', '=', lopId)
    .executeTakeFirst();
  if (!found)
    throw eduError(
      'NOT_FOUND',
      'EDU_CLASS_NOT_FOUND',
      'Class not found.',
      'lopId',
    );
  await q
    .updateTable('eduLop')
    .set({ thuLaoDayThayTheoLop: bat })
    .where('id', '=', lopId)
    .execute();
  return { lopId, bat };
}
