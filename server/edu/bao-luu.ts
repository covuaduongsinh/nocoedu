import type { DatabaseManager } from '@nocobase/db';

import { eduError } from '../routes/edu-support.js';
import {
  balanceOf,
  conflict,
  freezeFirstDay,
  lockBalance,
  moveBalance,
  type BalanceReason,
} from './balance.js';
import { cleanText } from './kien-thuc.js';
import { asText } from './names.js';
import { addDays, asBoolean, PRESENT_STATUSES } from './so-du.js';
import { ACTIVE_PAYMENT } from './thanh-toan.js';
import { recordStatusChange } from './trang-thai-hv.js';
import {
  INSTALMENT_LOST,
  INSTALMENT_WAITING,
  instalmentTotals,
  totalDueOf,
  waitingSessions,
} from './thu-dot.js';

/**
 * The freeze of the sessions a student has left (L4-1). The rules live here so the preview, the confirmation and the
 * reports read one answer:
 *
 * - the total time a family may freeze is 6 months counted from the latest payment (cumulative over several freezes;
 *   a new payment starts the count again). A student with no payment at all is counted from the start of the freeze;
 * - the frozen number is the balance plus the sessions of instalments still waiting (`chờ cộng`);
 * - a debt is not a reason to refuse: it stays as it is and the screen says "pay it up if you can";
 * - nothing is deducted while a freeze is open; the sessions the student attended all the same are deducted when it is
 *   closed, however it is closed;
 * - the deadline passing without the student coming back loses the sessions once (no refund, no extension).
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];
type Queryable = { readonly query: Query };

const refused = (reason: string, message: string, field?: string) =>
  eduError('FAILED_PRECONDITION', reason, message, field);

export const FREEZE_ACTIVE = 'dang_bao_luu';
export const FREEZE_RETURNED = 'da_hoc_lai';
export const FREEZE_EXPIRED = 'het_han';
export const FREEZE_STATUSES = [
  FREEZE_ACTIVE,
  FREEZE_RETURNED,
  FREEZE_EXPIRED,
] as const;

/** The branch manager is warned this many days before a freeze ends. */
export const FREEZE_WARNING_DAYS = 14;
/** The longest total freeze, in calendar months from the latest payment. */
export const FREEZE_MAX_MONTHS = 6;

/** `day` plus `months` calendar months; a day that does not exist in the target month falls on its last day. */
export function addMonths(day: string, months: number): string {
  const [year, month, date] = day.split('-').map(Number) as [
    number,
    number,
    number,
  ];
  const index = month - 1 + months;
  const targetYear = year + Math.floor(index / 12);
  const targetMonth = ((index % 12) + 12) % 12;
  const last = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const result = new Date(
    Date.UTC(targetYear, targetMonth, Math.min(date, last)),
  );
  return result.toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (negative when `to` is before `from`). */
export function daysBetween(from: string, to: string): number {
  return Math.round(
    (new Date(`${to}T00:00:00Z`).getTime() -
      new Date(`${from}T00:00:00Z`).getTime()) /
      86_400_000,
  );
}

/** The day of the latest payment that counts on a package of the student; `null` when the student never paid. */
export async function latestPaymentDay(
  connection: Queryable,
  hocVienId: number,
): Promise<string | null> {
  const packages = await connection.query
    .selectFrom('eduGoiHoc')
    .select('id')
    .where('hocVienId', '=', hocVienId)
    .execute();
  if (packages.length === 0) return null;
  const rows = await connection.query
    .selectFrom('eduThanhToan')
    .select('ngay')
    .where(
      'goiHocId',
      'in',
      packages.map((row) => Number(row.id)),
    )
    .where('trangThai', '=', ACTIVE_PAYMENT)
    .execute();
  let latest: string | null = null;
  for (const row of rows) {
    const day = asText(row.ngay).slice(0, 10);
    if (day !== '' && (latest === null || day > latest)) latest = day;
  }
  return latest;
}

/** The days an earlier freeze held from `since` on: to the day the student came back, or the whole of it. */
export async function usedFreezeDays(
  connection: Queryable,
  hocVienId: number,
  since: string,
): Promise<number> {
  const rows = await connection.query
    .selectFrom('eduBaoLuu')
    .select(['ngayBatDau', 'hanCuoi', 'ngayHocLai', 'trangThai'])
    .where('hocVienId', '=', hocVienId)
    .where('ngayBatDau', '>=', since)
    .execute();
  return rows.reduce((sum, row) => {
    const start = asText(row.ngayBatDau);
    const deadline = asText(row.hanCuoi);
    const back = asText(row.ngayHocLai);
    // A freeze closed after its deadline used no more than up to the deadline.
    const end =
      asText(row.trangThai) === FREEZE_RETURNED && back && back < deadline
        ? back
        : deadline;
    return sum + Math.max(0, daysBetween(start, end));
  }, 0);
}

/** What the student still owes on packages paid in instalments (tuition and book money not yet paid). */
export async function outstandingDebt(
  connection: Queryable,
  hocVienId: number,
): Promise<number> {
  const packages = await connection.query
    .selectFrom('eduGoiHoc')
    .select(['id', 'soBuoi', 'donGia', 'thanhTien', 'tienSach'])
    .where('hocVienId', '=', hocVienId)
    .where('chiaDot', '=', true)
    .where('huyLuc', 'is', null)
    .execute();
  let debt = 0;
  for (const pack of packages) {
    const totals = await instalmentTotals(connection, Number(pack.id));
    debt += Math.max(
      0,
      totalDueOf({
        soBuoi: Number(pack.soBuoi),
        donGia: Number(pack.donGia),
        thanhTien: Number(pack.thanhTien),
        tienSach: pack.tienSach == null ? 0 : Number(pack.tienSach),
      }) - totals.paid,
    );
  }
  return debt;
}

export interface FreezePreview {
  readonly ngayBatDau: string;
  readonly hanCuoi: string;
  readonly soNgay: number;
  readonly soBuoiConLai: number;
  readonly soBuoiCho: number;
  readonly soBuoiDongBang: number;
  readonly ngayThuGanNhat: string | null;
  /** The longest the freezes since the latest payment may add up to, in days. */
  readonly toiDaNgay: number;
  readonly daDungNgay: number;
  readonly conLaiNgay: number;
  readonly conNo: number;
  /** Why it is refused (`null` when it can be made). */
  readonly vanDe: 'EDU_FREEZE_ENDS_BEFORE_START' | 'EDU_FREEZE_TOO_LONG' | null;
}

/** Works the freeze of a student out, without writing anything. */
export async function previewFreeze(
  connection: Queryable,
  hocVienId: number,
  ngayBatDau: string,
  hanCuoi: string,
): Promise<FreezePreview> {
  const [balance, waiting, lastPay, conNo] = await Promise.all([
    balanceOf(connection, hocVienId),
    waitingSessions(connection, hocVienId),
    latestPaymentDay(connection, hocVienId),
    outstandingDebt(connection, hocVienId),
  ]);
  const since = lastPay ?? ngayBatDau;
  const toiDaNgay = daysBetween(since, addMonths(since, FREEZE_MAX_MONTHS));
  const daDungNgay = await usedFreezeDays(connection, hocVienId, since);
  const soNgay = daysBetween(ngayBatDau, hanCuoi);
  const conLaiNgay = Math.max(0, toiDaNgay - daDungNgay);
  return {
    ngayBatDau,
    hanCuoi,
    soNgay,
    soBuoiConLai: balance,
    soBuoiCho: waiting,
    soBuoiDongBang: Math.max(0, balance) + waiting,
    ngayThuGanNhat: lastPay,
    toiDaNgay,
    daDungNgay,
    conLaiNgay,
    conNo,
    vanDe:
      soNgay <= 0
        ? 'EDU_FREEZE_ENDS_BEFORE_START'
        : soNgay > conLaiNgay
          ? 'EDU_FREEZE_TOO_LONG'
          : null,
  };
}

/**
 * Whether stopping this student for good would have to decide what happens to sessions: some are left or waiting to be
 * credited, or a freeze is running. Such a stop only goes through `/nghiHan/xacNhan` (L4-2), which shows what is lost
 * and offers the two choices. Locks the student for the caller's transaction, so a package sold at the same moment is
 * seen.
 */
export async function stopNeedsDecision(
  connection: Queryable,
  hocVienId: number,
): Promise<boolean> {
  const balance = await lockBalance(connection, hocVienId);
  if (balance > 0) return true;
  if ((await waitingSessions(connection, hocVienId)) > 0) return true;
  const running = await connection.query
    .selectFrom('eduBaoLuu')
    .select('id')
    .where('hocVienId', '=', hocVienId)
    .where('trangThai', '=', FREEZE_ACTIVE)
    .executeTakeFirst();
  return Boolean(running);
}

interface UnsettledSession {
  readonly diemDanhId: number;
  /** The status the row had when it was read. */
  readonly trangThai: string;
  readonly attended: boolean;
  /** What the row says it deducts, and what the ledger really took for it (less). */
  readonly recorded: number;
  readonly taken: number;
}

/**
 * The attendance rows of the sessions a freeze covers (from `freezeFirstDay` on) that say more was deducted than the
 * ledger took, in the order of the sessions. A row deducted as usual (before the freeze was made, or written by the Lark
 * update, which writes its own ledger row) is not among them, nor is history inside an opening balance
 * (`tinhVaoSoDu = false`).
 */
async function unsettledSessions(
  connection: Queryable,
  hocVienId: number,
  firstDay: string,
): Promise<UnsettledSession[]> {
  const rows = await connection.query
    .selectFrom('eduDiemDanh')
    .innerJoin('eduBuoiHoc', 'eduBuoiHoc.id', 'eduDiemDanh.buoiHocId')
    .select([
      'eduDiemDanh.id as id',
      'eduDiemDanh.trangThai as trangThai',
      'eduDiemDanh.soBuoiDaTru as soBuoiDaTru',
      'eduDiemDanh.tinhVaoSoDu as tinhVaoSoDu',
    ])
    .where('eduDiemDanh.hocVienId', '=', hocVienId)
    .where('eduDiemDanh.soBuoiDaTru', '>', 0)
    .where('eduBuoiHoc.ngay', '>=', firstDay)
    .orderBy('eduBuoiHoc.ngay')
    .orderBy('eduBuoiHoc.gioBatDau')
    .orderBy('eduDiemDanh.id')
    .execute();
  if (rows.length === 0) return [];
  const moves = await connection.query
    .selectFrom('eduSoDuNhatKy')
    .select(['diemDanhId', 'thayDoi'])
    .where('hocVienId', '=', hocVienId)
    .where('diemDanhId', 'is not', null)
    .execute();
  const taken = new Map<number, number>();
  for (const move of moves) {
    const id = Number(move.diemDanhId);
    taken.set(id, (taken.get(id) ?? 0) - Number(move.thayDoi));
  }
  return rows
    .filter(
      (row) =>
        row.tinhVaoSoDu === null ||
        row.tinhVaoSoDu === undefined ||
        asBoolean(row.tinhVaoSoDu),
    )
    .map((row) => ({
      diemDanhId: Number(row.id),
      trangThai: asText(row.trangThai),
      attended: (PRESENT_STATUSES as readonly string[]).includes(
        asText(row.trangThai),
      ),
      recorded: Number(row.soBuoiDaTru),
      taken: taken.get(Number(row.id)) ?? 0,
    }))
    .filter((row) => row.recorded > row.taken);
}

async function firstDayOfFreeze(
  connection: Queryable,
  freezeId: number,
): Promise<string> {
  const row = await connection.query
    .selectFrom('eduBaoLuu')
    .select(['ngayBatDau', 'createdAt'])
    .where('id', '=', freezeId)
    .executeTakeFirstOrThrow();
  return freezeFirstDay({
    ngayBatDau: row.ngayBatDau,
    createdAt: row.createdAt,
  });
}

export interface ClosingPreview {
  /** Sessions attended while the freeze was open: what closing it deducts. */
  readonly soBuoiTruBu: number;
  readonly soBuoiConLai: number;
  /** The balance after that deduction, with any waiting instalment it makes due. */
  readonly soBuoiSauKhiTru: number;
  /** The sessions of instalments still waiting after it. */
  readonly soBuoiChoSauKhiTru: number;
}

/** What closing a freeze would deduct, without writing anything. */
export async function previewClosing(
  connection: Queryable,
  freeze: { id: number; hocVienId: number },
): Promise<ClosingPreview> {
  const owed = (
    await unsettledSessions(
      connection,
      freeze.hocVienId,
      await firstDayOfFreeze(connection, freeze.id),
    )
  ).filter((row) => row.attended);
  const balance = await balanceOf(connection, freeze.hocVienId);
  const waiting = await connection.query
    .selectFrom('eduDotThu')
    .innerJoin('eduGoiHoc', 'eduGoiHoc.id', 'eduDotThu.goiHocId')
    .select('eduDotThu.soBuoi as soBuoi')
    .where('eduGoiHoc.hocVienId', '=', freeze.hocVienId)
    .where('eduGoiHoc.chiaDot', '=', true)
    .where('eduDotThu.trangThai', '=', INSTALMENT_WAITING)
    .orderBy('eduDotThu.id')
    .execute();
  const queue = waiting.map((row) => Number(row.soBuoi));
  let total = 0;
  let after = balance;
  for (const row of owed) {
    const sessions = row.recorded - row.taken;
    total += sessions;
    after -= sessions;
    // The same rule as `moveBalance`: running out makes the next instalment due.
    if (after <= 0) after += queue.shift() ?? 0;
  }
  return {
    soBuoiTruBu: total,
    soBuoiConLai: balance,
    soBuoiSauKhiTru: after,
    soBuoiChoSauKhiTru: queue.reduce((sum, sessions) => sum + sessions, 0),
  };
}

/**
 * Deducts the sessions the student attended while the freeze was open, one ledger row (`tru_bu_bao_luu`) per session, so
 * each attendance row is afterwards like any other. A covered row that is not an attendance (an absence the rule of the
 * session would deduct) costs nothing: it is set to what was really taken, so correcting it later gives nothing back.
 * Returns the sessions deducted.
 *
 * The caller holds the lock of the student (`lockBalance`) and has just taken the freeze out of `dang_bao_luu` with a
 * guarded update, so this runs once. A correction that moves no session (absent to present, both counted as one) takes
 * no lock of the student, so each row is written, guarded by the status and the number just read, before it is charged
 * or not: if it changed meanwhile the whole closing fails and is tried again.
 */
export async function settleFrozenSessions(
  connection: Queryable,
  freeze: { id: number; hocVienId: number },
  userId: string,
): Promise<number> {
  const rows = await unsettledSessions(
    connection,
    freeze.hocVienId,
    await firstDayOfFreeze(connection, freeze.id),
  );
  let total = 0;
  for (const row of rows) {
    // For an attendance the value stays: the write only holds the row until the closing commits.
    const held = await connection.query
      .updateTable('eduDiemDanh')
      .set({
        soBuoiDaTru: row.attended ? row.recorded : Math.max(0, row.taken),
      })
      .where('id', '=', row.diemDanhId)
      .where('soBuoiDaTru', '=', row.recorded)
      .where('trangThai', '=', row.trangThai)
      .execute();
    if (held.updatedCount !== 1) throw conflict();
    if (!row.attended) continue;
    const sessions = row.recorded - row.taken;
    const before = await balanceOf(connection, freeze.hocVienId);
    await moveBalance(connection, {
      hocVienId: freeze.hocVienId,
      before,
      after: before - sessions,
      reason: 'tru_bu_bao_luu',
      diemDanhId: row.diemDanhId,
      userId,
    });
    total += sessions;
  }
  return total;
}

/**
 * Takes the sessions of a student away for good, once: the instalments still waiting are marked `het_han` so they never
 * credit, and a positive balance goes to 0 through `moveBalance` with `reason` (a debt of sessions, a negative balance,
 * stays). Returns what was lost. No money moves: nothing is refunded and no voucher is written.
 */
export async function writeOffSessions(
  connection: Queryable,
  hocVienId: number,
  reason: BalanceReason,
  userId: string,
): Promise<number> {
  const waiting = await waitingSessions(connection, hocVienId);
  const packages = await connection.query
    .selectFrom('eduGoiHoc')
    .select('id')
    .where('hocVienId', '=', hocVienId)
    .where('chiaDot', '=', true)
    .execute();
  if (packages.length > 0)
    await connection.query
      .updateTable('eduDotThu')
      .set({ trangThai: INSTALMENT_LOST })
      .where(
        'goiHocId',
        'in',
        packages.map((row) => Number(row.id)),
      )
      .where('trangThai', '=', INSTALMENT_WAITING)
      .execute();
  const before = await lockBalance(connection, hocVienId);
  const lost = Math.max(0, before);
  if (lost > 0)
    await moveBalance(connection, {
      hocVienId,
      before,
      after: 0,
      reason,
      userId,
    });
  return lost + waiting;
}

/**
 * The deadline of a freeze passed: the sessions are lost, once. The freeze is taken first with a guarded update (only a
 * running one moves), so a second call finds nothing to do. What was attended while it was open is deducted before the
 * rest is lost (only stopping for good gets here with any: `expireOverdueFreeze` leaves such a freeze to a person).
 */
export async function expireFreeze(
  connection: Queryable,
  freeze: { id: number; hocVienId: number },
  userId: string,
): Promise<{ soBuoiMat: number; soBuoiTruBu: number } | null> {
  const taken = await connection.query
    .updateTable('eduBaoLuu')
    .set({ trangThai: FREEZE_EXPIRED })
    .where('id', '=', freeze.id)
    .where('trangThai', '=', FREEZE_ACTIVE)
    .execute();
  if (taken.updatedCount !== 1) return null;
  const soBuoiTruBu = await settleFrozenSessions(connection, freeze, userId);
  const soBuoiMat = await writeOffSessions(
    connection,
    freeze.hocVienId,
    'het_han_bao_luu',
    userId,
  );
  await connection.query
    .updateTable('eduBaoLuu')
    .set({ soBuoiMat })
    .where('id', '=', freeze.id)
    .execute();
  return { soBuoiMat, soBuoiTruBu };
}

/**
 * Whether the student of a freeze has come back (or left) without the freeze being closed. The Lark update writes the
 * status straight to the table, even back to `tam_nghi`, so the status is not the only sign: a lesson attended or a
 * package bought after the first day the freeze covers (`freezeFirstDay`, so nothing from before a backdated freeze was
 * made counts), or a lesson of that day attended and not yet deducted, says the same.
 */
export async function hasComeBack(
  connection: Queryable,
  freeze: { id: number; hocVienId: number },
): Promise<boolean> {
  const student = await connection.query
    .selectFrom('eduHocVien')
    .select('trangThai')
    .where('id', '=', freeze.hocVienId)
    .executeTakeFirst();
  if (asText(student?.trangThai) !== 'tam_nghi') return true;
  const firstDay = await firstDayOfFreeze(connection, freeze.id);
  const attended = await connection.query
    .selectFrom('eduDiemDanh')
    .innerJoin('eduBuoiHoc', 'eduBuoiHoc.id', 'eduDiemDanh.buoiHocId')
    .select('eduDiemDanh.id as id')
    .where('eduDiemDanh.hocVienId', '=', freeze.hocVienId)
    .where('eduDiemDanh.trangThai', 'in', [...PRESENT_STATUSES])
    .where('eduBuoiHoc.ngay', '>', firstDay)
    .limit(1)
    .executeTakeFirst();
  if (attended) return true;
  const owed = await unsettledSessions(connection, freeze.hocVienId, firstDay);
  if (owed.some((row) => row.attended)) return true;
  const bought = await connection.query
    .selectFrom('eduGoiHoc')
    .select('id')
    .where('hocVienId', '=', freeze.hocVienId)
    .where('ngayMua', '>', firstDay)
    .where('huyLuc', 'is', null)
    .limit(1)
    .executeTakeFirst();
  return bought !== undefined;
}

/**
 * `expireFreeze` for a freeze whose deadline passed, as the nightly job and the button run it. The student is locked
 * first: one who has come back loses nothing, and the freeze is left for a person to close.
 */
export async function expireOverdueFreeze(
  connection: Queryable,
  freeze: { id: number; hocVienId: number },
  userId: string,
): Promise<{ soBuoiMat: number } | 'came_back' | null> {
  await lockBalance(connection, freeze.hocVienId);
  const row = await connection.query
    .selectFrom('eduBaoLuu')
    .select('id')
    .where('id', '=', freeze.id)
    .executeTakeFirst();
  if (!row) return null;
  if (await hasComeBack(connection, freeze)) return 'came_back';
  return expireFreeze(connection, freeze, userId);
}

/** A short code of an error, safe for a log: never the message, which can quote the values of a row. */
function errorCode(error: unknown): string {
  const { reason, code, name } = (error ?? {}) as Record<string, unknown>;
  for (const value of [reason, code, name])
    if (typeof value === 'string' && /^[\w.-]{1,64}$/u.test(value))
      return value;
  return 'unknown';
}

/** Who the ledger names when the nightly job, not a person, processes a freeze. */
export const FREEZE_JOB_USER = 'system:bao-luu';

/**
 * The nightly job: processes every freeze whose deadline has passed, the same way the button "Xử lý hết hạn" does. Each
 * freeze has a transaction of its own (the student is locked first), so one that fails does not hold the others back
 * and is picked up again the next night. Running it twice loses nothing twice. `boQua` are the freezes of students who
 * have come back: nothing is taken from them.
 */
export async function expireOverdueFreezes(
  database: DatabaseManager,
  today: string,
): Promise<{
  soBaoLuu: number;
  soBuoiMat: number;
  boQua: number[];
  loi: { id: number; ma: string }[];
}> {
  const rows = await database
    .connection()
    .query.selectFrom('eduBaoLuu')
    .select(['id', 'hocVienId'])
    .where('trangThai', '=', FREEZE_ACTIVE)
    .where('hanCuoi', '<', today)
    .orderBy('id')
    .execute();
  let soBaoLuu = 0;
  let soBuoiMat = 0;
  const boQua: number[] = [];
  const loi: { id: number; ma: string }[] = [];
  for (const row of rows) {
    const freeze = { id: Number(row.id), hocVienId: Number(row.hocVienId) };
    try {
      const done = await database.transaction((connection) =>
        expireOverdueFreeze(connection, freeze, FREEZE_JOB_USER),
      );
      if (done === 'came_back') {
        boQua.push(freeze.id);
        continue;
      }
      if (!done) continue;
      soBaoLuu += 1;
      soBuoiMat += done.soBuoiMat;
    } catch (error) {
      loi.push({ id: freeze.id, ma: errorCode(error) });
    }
  }
  return { soBaoLuu, soBuoiMat, boQua, loi };
}

/** The count of the freezes on the dashboard: running, ending within the warning days, and past their deadline. */
export function freezeCounts(
  rows: readonly Record<string, unknown>[],
  today: string,
  coSoId?: number,
): { dangBaoLuu: number; sapHetHan: number; quaHan: number } {
  const limit = addDays(today, FREEZE_WARNING_DAYS);
  let dangBaoLuu = 0;
  let sapHetHan = 0;
  let quaHan = 0;
  for (const row of rows) {
    if (row.trangThai !== FREEZE_ACTIVE) continue;
    if (coSoId && Number(row.coSoId) !== coSoId) continue;
    const end = asText(row.hanCuoi);
    dangBaoLuu += 1;
    if (end < today) quaHan += 1;
    else if (end <= limit) sapHetHan += 1;
  }
  return { dangBaoLuu, sapHetHan, quaHan };
}

/** The day a family says the student comes back lies inside the freeze. It never moves the deadline. */
export function checkReturnDay(
  day: string,
  earliest: string,
  hanCuoi: string,
): void {
  if (day < earliest || day > hanCuoi)
    throw refused(
      'EDU_FREEZE_RETURN_DAY_OUTSIDE',
      'The day of return must lie between today and the deadline of the freeze.',
      'ngayHenQuayLai',
    );
}

/**
 * Starts a freeze for a student in the caller's transaction: locks the student, refuses a second running freeze and
 * what the preview refuses, writes the row, and sets the student to `tam_nghi` through the status history. Used by
 * `/baoLuu/tao` and by the choice "chuyển sang bảo lưu" of `/nghiHan/xacNhan` (L4-2), so both write the same thing.
 */
export async function startFreeze(
  connection: Queryable,
  request: {
    student: {
      id: number;
      coSoId: number;
      lopId: number | null;
      trangThai: string;
    };
    ngayBatDau: string;
    hanCuoi: string;
    lyDo: string;
    ghiChu: string | undefined;
    ngayHenQuayLai?: string | null;
    userId: string;
  },
): Promise<{ id: number; soBuoiDongBang: number }> {
  const { student } = request;
  const input = {
    hocVienId: student.id,
    hanCuoi: request.hanCuoi,
    lyDo: request.lyDo,
    ghiChu: request.ghiChu,
  };
  const transaction = connection;
  const userId = request.userId;
  const start = request.ngayBatDau;
  if (student.trangThai === 'da_nghi')
    throw refused(
      'EDU_STUDENT_LEFT',
      'A student who left has nothing to freeze.',
    );
  // The row of the student is locked first, so two freezes of the same student never run side by side.
  await lockBalance(transaction, input.hocVienId);
  const running = await transaction.query
    .selectFrom('eduBaoLuu')
    .select('id')
    .where('hocVienId', '=', input.hocVienId)
    .where('trangThai', '=', FREEZE_ACTIVE)
    .executeTakeFirst();
  if (running)
    throw refused(
      'EDU_FREEZE_ALREADY_ACTIVE',
      'This student already has a freeze running.',
    );
  const preview = await previewFreeze(
    transaction,
    input.hocVienId,
    start,
    input.hanCuoi,
  );
  if (preview.vanDe)
    throw refused(
      preview.vanDe,
      preview.vanDe === 'EDU_FREEZE_TOO_LONG'
        ? 'The freezes since the latest payment would pass 6 months.'
        : 'The freeze must end after it starts.',
      'hanCuoi',
    );
  if (request.ngayHenQuayLai)
    checkReturnDay(request.ngayHenQuayLai, start, input.hanCuoi);
  const note = input.ghiChu ? cleanText(input.ghiChu, 500) : undefined;
  await transaction.query
    .insertInto('eduBaoLuu')
    .values({
      hocVienId: input.hocVienId,
      coSoId: student.coSoId,
      lopCuId: student.lopId,
      ngayBatDau: start,
      hanCuoi: input.hanCuoi,
      ngayThuGanNhat: preview.ngayThuGanNhat,
      soBuoiDongBang: preview.soBuoiDongBang,
      soBuoiCho: preview.soBuoiCho,
      trangThai: FREEZE_ACTIVE,
      lyDo: input.lyDo,
      ghiChu: note ?? null,
      ngayHenQuayLai: request.ngayHenQuayLai ?? null,
      nguoiTaoId: userId,
      createdAt: new Date(),
    })
    .execute();
  const created = await transaction.query
    .selectFrom('eduBaoLuu')
    .select('id')
    .where('hocVienId', '=', input.hocVienId)
    .where('trangThai', '=', FREEZE_ACTIVE)
    .executeTakeFirstOrThrow();
  await transaction.query
    .updateTable('eduHocVien')
    .set({ trangThai: 'tam_nghi' })
    .where('id', '=', input.hocVienId)
    .execute();
  await recordStatusChange(transaction.query, {
    hocVienId: input.hocVienId,
    coSoId: student.coSoId,
    tuTrangThai: student.trangThai,
    denTrangThai: 'tam_nghi',
    lyDo: input.lyDo,
    ghiChu: note ?? 'Bảo lưu',
    nguon: 'giao_dien',
    nguoiThucHienId: userId,
  });
  return {
    id: Number(created.id),
    soBuoiDongBang: preview.soBuoiDongBang,
  };
}
