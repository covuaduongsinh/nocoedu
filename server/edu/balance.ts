import type {
  DatabaseManager,
  RepositoryPolicy,
  DatabaseConnection,
} from '@nocobase/db';

import { eduError } from '../routes/edu-support.js';
import {
  asBoolean,
  NO_MAKEUP_STATUS,
  noMakeupAllowedOn,
  sessionsToDeduct,
  todayVn,
  unexcusedAbsenceDeductsOn,
  type AttendanceStatus,
} from './so-du.js';
import { assertPeriodOpen } from './cham-cong.js';
import { syncAttendancePoints } from './diem-thuong.js';
import { asText } from './names.js';
import { isHoliday } from './ngay-nghi.js';
import { toDay } from './phan-bo-doc.js';

/**
 * The only code that changes `eduHocVien.soBuoiConLai`. Every route that moves a balance (attendance, selling a package,
 * the quick edit of the reconciliation page, the CSV import) goes through `moveBalance`, so a move always has its ledger
 * row (`eduSoDuNhatKy`) in the same transaction and is guarded by the balance it was computed from.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];
export type Queryable = { readonly query: Query };

export const conflict = () =>
  eduError(
    'FAILED_PRECONDITION',
    'EDU_BALANCE_CONFLICT',
    'The attendance or balance was changed at the same time. Reload and try again.',
  );

/** The ledger reasons a route may write (`eduSoDuNhatKy.lyDo`, at most 32 characters). */
export type BalanceReason =
  | 'diem_danh'
  | 'diem_danh_sua'
  | 'mua_goi'
  | 'chuyen_tu_lark'
  // L3-3a: the sessions of an instalment are credited / taken back.
  | 'cong_dot'
  | 'huy_dot'
  // D1-01: a manual adjustment with a reason, or the row that reverses one.
  | 'dieu_chinh'
  // D1-06a: the sessions a voided package had credited are taken back.
  | 'huy_goi'
  // L4-1: the sessions of a freeze that ran out without the student coming back.
  | 'het_han_bao_luu'
  // L4-2: the sessions a student who stops for good leaves behind (no refund).
  | 'nghi_han'
  // L4-1: the sessions attended while a freeze was open, deducted when it is closed.
  | 'tru_bu_bao_luu';

/** What a manual adjustment adds to its ledger row (D1-01). The reason is kept apart from the readable `ghiChu`. */
export interface BalanceAdjustment {
  readonly loai: string;
  readonly lyDo: string;
  /** On a reversing row: the id of the ledger row it reverses. */
  readonly daoNguocId?: number;
}

export async function balanceOf(
  connection: Queryable,
  hocVienId: number,
): Promise<number> {
  const row = await connection.query
    .selectFrom('eduHocVien')
    .select('soBuoiConLai')
    .where('id', '=', hocVienId)
    .executeTakeFirstOrThrow();
  return Number(row.soBuoiConLai);
}

/**
 * Takes the lock of the balance row of a student for the rest of the transaction and returns the balance read under it.
 * The row is written with the balance just read, guarded by that same balance: a second request on the same student
 * waits here, and once the first commits its guard no longer matches, so it reads again instead of writing the stale
 * balance back over the first one (a plain write of the value read would lose that update on PostgreSQL).
 */
export async function lockBalance(
  connection: Queryable,
  hocVienId: number,
): Promise<number> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const current = await balanceOf(connection, hocVienId);
    const locked = await connection.query
      .updateTable('eduHocVien')
      .set({ soBuoiConLai: current })
      .where('id', '=', hocVienId)
      .where('soBuoiConLai', '=', current)
      .execute();
    if (locked.updatedCount === 1) return current;
  }
  throw conflict();
}

/**
 * Moves a student's balance from `before` to `after` and writes the ledger row, in the caller's transaction. The
 * update names the balance it was computed from: if another request changed it first no row matches, and the whole
 * transaction stops instead of applying a stale difference.
 */
export async function moveBalance(
  connection: Queryable,
  change: {
    hocVienId: number;
    before: number;
    after: number;
    reason: BalanceReason;
    diemDanhId?: number;
    goiHocId?: number;
    userId: string;
    adjustment?: BalanceAdjustment;
  },
): Promise<void> {
  const updated = await connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: change.after })
    .where('id', '=', change.hocVienId)
    .where('soBuoiConLai', '=', change.before)
    .execute();
  if (updated.updatedCount !== 1) throw conflict();
  await connection.query
    .insertInto('eduSoDuNhatKy')
    .values({
      hocVienId: change.hocVienId,
      thayDoi: change.after - change.before,
      soDuSau: change.after,
      lyDo: change.reason,
      goiHocId: change.goiHocId ?? null,
      diemDanhId: change.diemDanhId ?? null,
      nguoiThucHienId: change.userId,
      createdAt: new Date(),
      ...(change.adjustment
        ? {
            loaiDieuChinh: change.adjustment.loai,
            lyDoDieuChinh: change.adjustment.lyDo,
            daoNguocId: change.adjustment.daoNguocId ?? null,
          }
        : {}),
    })
    .execute();
  // L3-3a: when attendance runs the balance out, the next instalment that is waiting is credited (exactly once: the
  // update above is guarded by the balance, so only one of two requests at once gets here).
  if (
    (change.reason === 'diem_danh' ||
      change.reason === 'diem_danh_sua' ||
      change.reason === 'tru_bu_bao_luu') &&
    change.after <= 0 &&
    change.after < change.before
  )
    await creditNextInstalment(connection, change.hocVienId, change.userId);
}

/**
 * Credits the oldest instalment of the student that is waiting (`cho_cong`): marks it credited and adds its sessions to
 * the balance, with its ledger row. Nothing happens when no instalment waits. The mark names the state it was read in,
 * and the balance move is guarded, so an instalment is never credited twice.
 */
export async function creditNextInstalment(
  connection: Queryable,
  hocVienId: number,
  userId: string,
): Promise<boolean> {
  const packages = await connection.query
    .selectFrom('eduGoiHoc')
    .select('id')
    .where('hocVienId', '=', hocVienId)
    .where('chiaDot', '=', true)
    .execute();
  if (packages.length === 0) return false;
  const next = await connection.query
    .selectFrom('eduDotThu')
    .select(['id', 'goiHocId', 'soBuoi'])
    .where(
      'goiHocId',
      'in',
      packages.map((row) => Number(row.id)),
    )
    .where('trangThai', '=', 'cho_cong')
    .orderBy('id')
    .limit(1)
    .executeTakeFirst();
  if (!next) return false;
  await connection.query
    .updateTable('eduDotThu')
    .set({ trangThai: 'da_cong', ngayCong: todayVn() })
    .where('id', '=', Number(next.id))
    .where('trangThai', '=', 'cho_cong')
    .execute();
  const sessions = Number(next.soBuoi);
  if (sessions > 0) {
    const before = await balanceOf(connection, hocVienId);
    await moveBalance(connection, {
      hocVienId,
      before,
      after: before + sessions,
      reason: 'cong_dot',
      goiHocId: Number(next.goiHocId),
      userId,
    });
  }
  return true;
}

/**
 * The first day a freeze covers: the later of the day it starts and the day it was written down. A backdated freeze
 * covers nothing before it existed (those sessions were deducted as usual), and one made for later covers nothing before
 * it starts.
 */
export function freezeFirstDay(freeze: {
  ngayBatDau: unknown;
  createdAt: unknown;
}): string {
  const start = asText(freeze.ngayBatDau);
  const made = toDay(freeze.createdAt);
  return made > start ? made : start;
}

/** The first day covered by the freeze of the student that is still running (L4-1); `null` when none runs. */
async function runningFreezeFirstDay(
  connection: Queryable,
  hocVienId: number,
): Promise<string | null> {
  const row = await connection.query
    .selectFrom('eduBaoLuu')
    .select(['ngayBatDau', 'createdAt'])
    .where('hocVienId', '=', hocVienId)
    .where('trangThai', '=', 'dang_bao_luu')
    .executeTakeFirst();
  return row
    ? freezeFirstDay({
        ngayBatDau: row.ngayBatDau,
        createdAt: row.createdAt,
      })
    : null;
}

/**
 * For an attendance row of a session a running freeze covers (a row that cannot be found counts as covered): what the
 * row says it deducts now, and what the ledger really took for it. `null` when the session is from before the freeze.
 */
async function coveredByFreeze(
  connection: Queryable,
  hocVienId: number,
  diemDanhId: number,
  firstDay: string,
): Promise<{ recorded: number; taken: number } | null> {
  const row = await connection.query
    .selectFrom('eduDiemDanh')
    .innerJoin('eduBuoiHoc', 'eduBuoiHoc.id', 'eduDiemDanh.buoiHocId')
    .select([
      'eduBuoiHoc.ngay as ngay',
      'eduDiemDanh.soBuoiDaTru as soBuoiDaTru',
    ])
    .where('eduDiemDanh.id', '=', diemDanhId)
    .executeTakeFirst();
  if (row && asText(row.ngay).slice(0, 10) < firstDay) return null;
  const moves = await connection.query
    .selectFrom('eduSoDuNhatKy')
    .select('thayDoi')
    .where('hocVienId', '=', hocVienId)
    .where('diemDanhId', '=', diemDanhId)
    .execute();
  return {
    recorded: Number(row?.soBuoiDaTru ?? 0),
    taken: moves.reduce((sum, move) => sum - Number(move.thayDoi), 0),
  };
}

/**
 * Moves the balance by `-difference` sessions (a positive difference deducts) for one attendance row, writing the
 * ledger row. Nothing happens when the difference is 0. Returns the balance afterwards.
 *
 * L4-1: for a session a running freeze covers, nothing is deducted now (it is deducted when the freeze is closed,
 * `settleFrozenSessions`), and only what was really taken is ever given back.
 */
export async function applyDeductionDifference(
  connection: Queryable,
  change: {
    hocVienId: number;
    diemDanhId: number;
    difference: number;
    userId: string;
  },
): Promise<number> {
  if (change.difference === 0) return balanceOf(connection, change.hocVienId);
  // Locked before the freeze is looked at, as closing a freeze does: a session saved while the freeze is being closed is
  // either seen by the closing or deducted here.
  const before = await lockBalance(connection, change.hocVienId);
  let difference = change.difference;
  const firstDay = await runningFreezeFirstDay(connection, change.hocVienId);
  const covered =
    firstDay === null
      ? null
      : await coveredByFreeze(
          connection,
          change.hocVienId,
          change.diemDanhId,
          firstDay,
        );
  if (covered) {
    if (difference > 0) return before;
    difference = -Math.min(
      -difference,
      Math.max(0, covered.taken - covered.recorded),
    );
    if (difference === 0) return before;
  }
  const after = before - difference;
  await moveBalance(connection, {
    hocVienId: change.hocVienId,
    before,
    after,
    reason: difference > 0 ? 'diem_danh' : 'diem_danh_sua',
    diemDanhId: change.diemDanhId,
    userId: change.userId,
  });
  return after;
}

/** `eduDiemDanh.tinhVaoSoDu`: `false` for history already contained in an opening balance; a missing value counts. */
export async function rowCountsTowardBalance(
  connection: Queryable,
  diemDanhId: number,
): Promise<boolean> {
  const row = await connection.query
    .selectFrom('eduDiemDanh')
    .select('tinhVaoSoDu')
    .where('id', '=', diemDanhId)
    .executeTakeFirst();
  return row?.tinhVaoSoDu === undefined || row.tinhVaoSoDu === null
    ? true
    : asBoolean(row.tinhVaoSoDu);
}

/**
 * The deduction rule in force for a session. It is fixed on the session the first time its register is saved
 * (`truVangCoPhep` from the branch setting; `truVangKhongPhep` from the day the branch deducts an absence without leave
 * from, `eduCoSo.truVangKhongPhepTuNgay`, compared with the day of the session, or from `EDU_TRU_BUOI_VANG_KHONG_PHEP`);
 * a later change of either setting applies to the next sessions only, so saving an old register again never moves a
 * balance. A value still `null` (a session saved before the column existed, or not saved yet) takes the current setting
 * now.
 */
export async function lockSessionRule(
  connection: Queryable,
  buoiHocId: number,
  coSoId: number,
): Promise<{ excusedDeducts: boolean; unexcusedDeducts: boolean }> {
  const stored = await connection.query
    .selectFrom('eduBuoiHoc')
    .select(['ngay', 'loai', 'trangThai', 'truVangCoPhep', 'truVangKhongPhep'])
    .where('id', '=', buoiHocId)
    .executeTakeFirstOrThrow();
  // The attendance of a month whose pay period was closed no longer changes (L5-2): it is what the coaches were paid on.
  await assertPeriodOpen(connection.query, String(stored.ngay));
  // Every register save passes here first, so a session that has not happened yet never moves a balance.
  if (String(stored.ngay).slice(0, 10) > todayVn()) {
    throw eduError(
      'INVALID_ARGUMENT',
      'EDU_SESSION_IN_FUTURE',
      'Attendance cannot be taken before the day of the session.',
    );
  }
  if (stored.trangThai === 'hoan' || stored.trangThai === 'huy') {
    throw eduError(
      'FAILED_PRECONDITION',
      'EDU_SESSION_CALLED_OFF',
      'This session was postponed or cancelled; it takes no attendance.',
    );
  }
  // A write that changes nothing locks the row, so calling the session off cannot slip in during this save.
  const held = await connection.query
    .updateTable('eduBuoiHoc')
    .set({ loai: stored.loai })
    .where('id', '=', buoiHocId)
    .where('trangThai', '=', stored.trangThai)
    .execute();
  if (held.updatedCount !== 1) throw conflict();
  // Read after the lock: a holiday saved at the same moment holds this row until it commits.
  if (
    await isHoliday(connection.query, String(stored.ngay).slice(0, 10), coSoId)
  ) {
    throw eduError(
      'FAILED_PRECONDITION',
      'EDU_SESSION_ON_HOLIDAY',
      'This day is a holiday; its sessions take no attendance.',
    );
  }
  const unset = (value: unknown): boolean =>
    value === null || value === undefined;
  // The branch is read only when one of the two rules is still to be fixed.
  const branch =
    unset(stored.truVangCoPhep) || unset(stored.truVangKhongPhep)
      ? await connection.query
          .selectFrom('eduCoSo')
          .select(['truBuoiVangCoPhep', 'truVangKhongPhepTuNgay'])
          .where('id', '=', coSoId)
          .executeTakeFirstOrThrow()
      : undefined;
  let excusedDeducts: boolean;
  if (branch && unset(stored.truVangCoPhep)) {
    excusedDeducts = asBoolean(branch.truBuoiVangCoPhep);
    await connection.query
      .updateTable('eduBuoiHoc')
      .set({ truVangCoPhep: excusedDeducts })
      .where('id', '=', buoiHocId)
      .where('truVangCoPhep', 'is', null)
      .execute();
  } else {
    excusedDeducts = asBoolean(stored.truVangCoPhep);
  }
  let unexcusedDeducts: boolean;
  if (branch && unset(stored.truVangKhongPhep)) {
    unexcusedDeducts = unexcusedAbsenceDeductsOn(
      String(stored.ngay),
      branch.truVangKhongPhepTuNgay,
      process.env,
    );
    await connection.query
      .updateTable('eduBuoiHoc')
      .set({ truVangKhongPhep: unexcusedDeducts })
      .where('id', '=', buoiHocId)
      .where('truVangKhongPhep', 'is', null)
      .execute();
  } else {
    unexcusedDeducts = asBoolean(stored.truVangKhongPhep);
  }
  return { excusedDeducts, unexcusedDeducts };
}

/** Writes one history row when a save changes the status, homework flag or note of an existing attendance row. */
async function logCorrection(
  connection: DatabaseConnection,
  entry: {
    buoiHocId: number;
    hocVienId: number;
    trangThai: AttendanceStatus;
    daLamBtvn: boolean;
  },
  before: Record<string, unknown>,
  note: string | null,
  userId: string,
): Promise<void> {
  const homeworkBefore = asBoolean(before.daLamBtvn);
  const noteBefore = (before.nhanXet as string | null | undefined) || null;
  if (
    before.trangThai === entry.trangThai &&
    homeworkBefore === entry.daLamBtvn &&
    noteBefore === (note || null)
  )
    return;
  await connection.query
    .insertInto('eduDiemDanhNhatKy')
    .values({
      diemDanhId: Number(before.id),
      buoiHocId: entry.buoiHocId,
      hocVienId: entry.hocVienId,
      trangThaiCu: String(before.trangThai),
      trangThaiMoi: entry.trangThai,
      daLamBtvnCu: homeworkBefore,
      daLamBtvnMoi: entry.daLamBtvn,
      nhanXetCu: noteBefore,
      nhanXetMoi: note || null,
      nguoiSuaId: userId,
      luc: new Date().toISOString(),
    })
    .execute();
}

/** Refuses "excused, no make-up" for a session the branch has not turned it on for (`eduCoSo.vangKhongBuTuNgay`). */
async function assertNoMakeupAllowed(
  connection: DatabaseConnection,
  buoiHocId: number,
): Promise<void> {
  const row = await connection.query
    .selectFrom('eduBuoiHoc as buoi')
    .innerJoin('eduLop as lop', 'lop.id', 'buoi.lopId')
    .innerJoin('eduCoSo as coSo', 'coSo.id', 'lop.coSoId')
    .select(['buoi.ngay as ngay', 'coSo.vangKhongBuTuNgay as tuNgay'])
    .where('buoi.id', '=', buoiHocId)
    .executeTakeFirst();
  if (!row || !noMakeupAllowedOn(String(row.ngay), row.tuNgay)) {
    throw eduError(
      'FAILED_PRECONDITION',
      'EDU_NO_MAKEUP_OFF',
      'This branch does not take "excused, no make-up" for this session.',
      'trangThai',
    );
  }
}

/**
 * Saves one attendance row of a session and moves the balance by the difference, in the caller's transaction. Shared by
 * the register (`/diemDanh/luu`), the quick edit of the reconciliation page and the CSV import, so all three apply the
 * same rule: the one fixed on the session (`lockSessionRule`), an unchanged status keeps what was deducted, a row
 * already inside an opening balance (`tinhVaoSoDu = false`) never moves it, and only the difference is written.
 * The student must already be checked against the caller's scope by the caller.
 */
export async function saveAttendanceRow(
  connection: DatabaseConnection,
  attendancePolicy: RepositoryPolicy,
  entry: {
    buoiHocId: number;
    hocVienId: number;
    trangThai: AttendanceStatus;
    daLamBtvn: boolean;
    nhanXet?: string | null;
    /** The CSV import leaves an existing note alone when the file has none; the register always replaces it. */
    keepNote?: boolean;
  },
  rule: { excusedDeducts: boolean; unexcusedDeducts: boolean },
  userId: string,
): Promise<{ diemDanhId: number; soBuoiDaTru: number; soBuoiConLai: number }> {
  const attendance = connection
    .repository('eduDiemDanh')
    .withPolicy(attendancePolicy);
  const existing = await attendance.findOne({
    filter: (f) =>
      f.and([
        f.number('buoiHocId').eq(entry.buoiHocId),
        f.number('hocVienId').eq(entry.hocVienId),
      ]),
  });
  // "Excused, no make-up" is chosen only where the branch has turned it on for the day of the session (E-03). A line
  // already marked so keeps it, so turning the switch off later never blocks saving an old register again.
  if (
    entry.trangThai === NO_MAKEUP_STATUS &&
    existing?.trangThai !== NO_MAKEUP_STATUS
  ) {
    await assertNoMakeupAllowed(connection, entry.buoiHocId);
  }
  // A row imported from Lark that lies before the opening balance is already inside that balance: it is not a
  // permission field, so it is read directly. Correcting such a row never moves the balance.
  const countsTowardBalance = existing
    ? await rowCountsTowardBalance(connection, Number(existing.id))
    : true;
  // An unchanged status keeps what was deducted (also for registers saved before the rule was stored).
  const target =
    existing && (existing.trangThai === entry.trangThai || !countsTowardBalance)
      ? Number(existing.soBuoiDaTru)
      : sessionsToDeduct(
          entry.trangThai,
          rule.excusedDeducts,
          rule.unexcusedDeducts,
        );
  const note =
    entry.keepNote && !entry.nhanXet
      ? ((existing?.nhanXet as string | null | undefined) ?? null)
      : (entry.nhanXet ?? null);
  let diemDanhId: number;
  let alreadyDeducted: number;
  if (existing) {
    diemDanhId = Number(existing.id);
    alreadyDeducted = Number(existing.soBuoiDaTru);
    // Guarded by the amount already deducted: a concurrent save that changed it matches no row.
    const updated = await connection.query
      .updateTable('eduDiemDanh')
      .set({
        trangThai: entry.trangThai,
        daLamBtvn: entry.daLamBtvn,
        nhanXet: note,
        soBuoiDaTru: target,
        nguoiDiemDanhId: userId,
      })
      .where('id', '=', diemDanhId)
      .where('soBuoiDaTru', '=', alreadyDeducted)
      .execute();
    if (updated.updatedCount !== 1) throw conflict();
    await logCorrection(connection, entry, existing, note, userId);
  } else {
    alreadyDeducted = 0;
    try {
      const created = await attendance.createOne({
        values: {
          buoiHocId: entry.buoiHocId,
          hocVienId: entry.hocVienId,
          trangThai: entry.trangThai,
          daLamBtvn: entry.daLamBtvn,
          nhanXet: entry.nhanXet ?? null,
          soBuoiDaTru: target,
          nguoiDiemDanhId: userId,
        },
      });
      diemDanhId = Number(created.record.id);
    } catch (error) {
      // The unique pair (session, student) refuses a second row written at the same moment.
      throw error instanceof Error && /unique|duplicate/iu.test(error.message)
        ? conflict()
        : error;
    }
    if (!(await attendance.findOne({ filter: { id: diemDanhId } }))) {
      throw eduError(
        'PERMISSION_DENIED',
        'EDU_OUT_OF_SCOPE',
        'You may not take attendance here.',
      );
    }
  }
  // Only the difference moves the balance, so saving the same register again changes nothing.
  const soBuoiConLai = await applyDeductionDifference(connection, {
    hocVienId: entry.hocVienId,
    diemDanhId,
    difference: target - alreadyDeducted,
    userId,
  });
  // Reward points follow the line (V-26); they never move a balance.
  await syncAttendancePoints(connection, {
    buoiHocId: entry.buoiHocId,
    hocVienId: entry.hocVienId,
    trangThai: entry.trangThai,
    daLamBtvn: entry.daLamBtvn,
    userId,
  });
  return { diemDanhId, soBuoiDaTru: target, soBuoiConLai };
}
