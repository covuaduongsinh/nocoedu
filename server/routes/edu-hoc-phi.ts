import { describeAudit } from '@nocobase/audit';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
  executeIdempotentMutation,
} from '@nocobase/app-server/router';
import { databaseManagerToken, type DatabaseConnection } from '@nocobase/db';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  balanceOf,
  conflict,
  lockBalance,
  moveBalance,
} from '../edu/balance.js';
import {
  assertEachStudentOnce,
  RegisterList,
  writeRegister,
} from '../edu/luu-buoi.js';
import {
  ACTIVE_PAYMENT,
  VOIDED_PAYMENT,
  nextReceiptNumber,
} from '../edu/thanh-toan.js';
import {
  collectInstalment,
  monthLocked,
  packageExtras,
  sellPackage,
} from '../edu/ban-goi.js';
import { priorPaidOf } from '../edu/cong-no.js';
import { assertReceivedDay } from '../edu/ngay-thu.js';
import { cleanText } from '../edu/kien-thuc.js';
import { coachTimeline } from '../edu/moc-lop.js';
import { asText } from '../edu/names.js';
import { readNeedCollectionWithMarks } from '../edu/can-thu.js';
import { withRunOutDay } from '../edu/du-bao-thu-doc.js';
import { loadAllocation } from '../edu/phan-bo-doc.js';
import { readCurrentMarks } from '../edu/phieu-bao.js';
import { readRowsByIds } from '../edu/read-all.js';
import {
  ReceiptRefusal,
  cancelPaymentReceipt,
  ensureCounters,
  recordPaymentReceipt,
} from '../edu/so-quy.js';
import {
  InstalmentRefusal,
  cancelInstalmentOfPayment,
  dotThuCuaGoi,
  instalmentTotals,
  waitingSessions,
} from '../edu/thu-dot.js';
import {
  ATTENDANCE_STATUSES,
  asBoolean,
  datesBetween,
  LOW_BALANCE_THRESHOLD,
  sessionsToDeduct,
  todayVn,
  vietQrConfig,
  vietQrUrl,
  type AttendanceStatus,
} from '../edu/so-du.js';
import { missingSessions } from '../edu/tao-buoi.js';
import {
  auditedTargets,
  currentUserId,
  noteAudit,
  eduError,
  needs,
  optionalPolicy,
  policiesOf,
  policyOf,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * Sessions, attendance, balance and tuition.
 *
 * Every route authenticates, authorizes its composite action first and then reads and writes only through the policy
 * that action was granted. The balance of a student (`eduHocVien.soBuoiConLai`) is never written by a client: it moves
 * only here, inside the transaction that also writes the ledger row (`eduSoDuNhatKy`), and every move is guarded by
 * the balance it was computed from, so two requests at once cannot both apply the same change.
 */
const Id = z.coerce.number().int().positive();
const SessionDate = z.iso.date();

const GenerateInput = z.object({
  lopId: Id,
  tuNgay: SessionDate,
  denNgay: SessionDate,
});

const AttendanceInput = z.object({
  buoiHocId: Id,
  danhSach: RegisterList,
});

/** The total is stored in a 32-bit integer column (PostgreSQL `integer`), so a package stays below its range. */
const MAX_PACKAGE_TOTAL = 2_000_000_000;

/**
 * A package is priced by the server from the price list (`eduBangGia`, L3-1): for a session count that is on the list
 * `donGia` is ignored. A count that is not on the list (a gift, a scholarship, a sibling discount, a special price) is
 * sold only by who may manage the price list (the administrator), with a `lyDo` and the unit price `donGia`.
 */
const PackageInput = z
  .object({
    hocVienId: Id,
    soBuoi: z.number().int().min(1).max(500),
    donGia: z.number().int().min(0).max(100_000_000).optional(),
    lyDo: z.string().trim().max(255).optional(),
    ngayMua: SessionDate.optional(),
    /** Sold to be paid in instalments (L3-3a): its sessions are credited by instalment, through `/thanhToan/thuDot`. */
    chiaDot: z.boolean().default(false),
  })
  .refine(
    (value) =>
      value.donGia === undefined ||
      value.soBuoi * value.donGia <= MAX_PACKAGE_TOTAL,
    {
      path: ['donGia'],
      message: 'The total of a package is too large.',
    },
  );

const PaymentInput = z.object({
  goiHocId: Id,
  soTien: z.number().int().min(1).max(1_000_000_000),
  hinhThuc: z.enum(['tien_mat', 'chuyen_khoan']),
  ngay: SessionDate.optional(),
  noiDungCk: z.string().trim().max(191).nullish(),
});

const VoidInput = z.object({
  id: Id,
  lyDo: z.string().trim().min(3).max(1000),
});
/** One payment on a package sold in instalments; with `xemTruoc` nothing is written, the split is only shown. */
const InstalmentInput = PaymentInput.extend({
  xemTruoc: z.boolean().default(false),
});

const QrInput = z.object({ goiHocId: Id });
const LowBalanceInput = z.object({
  trang: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  /**
   * Only the students whose parent was (`da_bao`) or was not (`chua_bao`) told for the term they are on. Ignored for a
   * caller who sees no tuition (a coach): they get the whole list, without the marks.
   */
  baoPhuHuynh: z.enum(['tat_ca', 'chua_bao', 'da_bao']).default('tat_ca'),
});
const DetailInput = z.object({ goiHocId: Id });
/** Assign one or more attendance sessions to a tuition package (or clear manual assignment back to automatic FIFO). */
const AssignSessionsInput = z
  .object({
    hocVienId: Id,
    goiHocId: Id.nullable(),
    diemDanhIds: z.array(Id).max(200).default([]),
    boGanIds: z.array(Id).max(200).default([]),
  })
  .refine((value) => value.diemDanhIds.length + value.boGanIds.length > 0, {
    path: ['diemDanhIds'],
    message: 'At least one attendance session is required.',
  });

const today = (): string => todayVn();

const declare = (summary: string, operationId: string) =>
  describeRoute({
    tags: ['NocoEdu'],
    summary,
    operationId,
    responses: {
      '200': dataResponse(z.object({}).passthrough()),
      ...apiErrorResponses,
    },
  });

const notFound = (reason: string, message: string) =>
  eduError('NOT_FOUND', reason, message);

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    /** The administrator alone may date a payment further back; the right to void one marks them (V-03). */
    const checkReceivedDay = async (c: Context<EduEnv>, day?: string) => {
      if (day === undefined) return;
      const admin = await optionalPolicy(
        c,
        'edu.thanhToanHuy',
        'void',
        'eduThanhToan',
      );
      assertReceivedDay(day, today(), Boolean(admin));
    };

    /**
     * One payment per `Idempotency-Key` (V-03): sent again, the first answer comes back and nothing is written. A request
     * without a key is written as before.
     */
    const once = async <T extends object>(
      c: Context<EduEnv>,
      operation: string,
      input: unknown,
      write: (connection: DatabaseConnection) => Promise<T>,
    ): Promise<T> => {
      const key = c.req.header('idempotency-key');
      if (!key) return database.transaction(write);
      const allowed = () =>
        requiredPolicy(c, 'edu.thanhToan', 'manage', 'eduThanhToan');
      const result = await executeIdempotentMutation<T>({
        connection: database.connection(),
        key,
        principal: currentUserId(c),
        operation,
        input,
        authorize: async () => {
          await allowed();
        },
        authorizeReplay: async (data) => {
          const seen = await database
            .repository('eduThanhToan')
            .withPolicy(await allowed())
            .findOne({ filter: { id: Number((data as { id?: number }).id) } });
          if (!seen)
            throw notFound('EDU_PAYMENT_NOT_FOUND', 'Payment not found.');
        },
        execute: write,
      });
      c.header('Idempotency-Replayed', String(result.replayed));
      return result.data;
    };

    for (const path of [
      '/buoiHoc/taoTheoLich',
      '/diemDanh/luu',
      '/goiHoc/taoMoi',
      '/goiHoc/chiTiet',
      '/goiHoc/ganBuoiHoc',
      '/thanhToan/ghiNhan',
      '/thanhToan/huy',
      '/thanhToan/thuDot',
      '/goiHoc/dotThu',
      '/thanhToan/vietQr',
      '/soDu/canhBao',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 64 * 1024 }),
      );
    }

    // --- Sessions generated from the timetable of a class -------------------------------------------------------
    router.post(
      '/buoiHoc/taoTheoLich',
      declare(
        'Create the sessions of a class from its timetable',
        'generateSessions',
      ),
      describeAudit({
        resource: 'eduBuoiHoc',
        action: 'generateSessions',
      }),
      needs('edu.buoiHoc', 'manage'),
      apiValidator('json', GenerateInput),
      async (c) => {
        const input = c.req.valid('json');
        const dates = datesBetween(input.tuNgay, input.denNgay);
        if (dates.length === 0 || dates.length > 93) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_DATE_RANGE',
            'The date range must be between 1 and 93 days.',
            'denNgay',
          );
        }
        const classPolicy = (await policiesOf(c, 'edu.lop', 'view')).eduLop;
        const sessionPolicy = policyOf(c, 'eduBuoiHoc');
        const result = await database.transaction(async (connection) => {
          const lop = classPolicy
            ? await connection
                .repository('eduLop')
                .withPolicy(classPolicy)
                .findOne({ filter: { id: input.lopId } })
            : null;
          if (!lop) throw notFound('EDU_CLASS_NOT_FOUND', 'Class not found.');
          const planned = await missingSessions(
            connection.query,
            input.lopId,
            dates,
          );
          const sessions = connection
            .repository('eduBuoiHoc')
            .withPolicy(sessionPolicy);
          let created = 0;
          // The coach of each lesson is the main coach of the class on its day (E-07), not today's.
          const coachOn = await coachTimeline(connection.query, [input.lopId]);
          for (const { lopLichId, ...lesson } of planned) {
            const row = await sessions.createOne({
              values: {
                lopId: input.lopId,
                ...lesson,
                hlvId: coachOn(input.lopId, lesson.ngay, lop.hlvId),
                loai: 'thuong',
                trangThai: 'du_kien',
              },
            });
            const id = Number(row.record.id);
            if (!(await sessions.findOne({ filter: { id } }))) {
              throw eduError(
                'PERMISSION_DENIED',
                'EDU_OUT_OF_SCOPE',
                'You may not create sessions here.',
              );
            }
            // Where it came from is not a field anybody edits.
            await connection.query
              .updateTable('eduBuoiHoc')
              .set({ nguonTao: 'tay', lopLichId })
              .where('id', '=', id)
              .execute();
            created += 1;
          }
          return { created };
        });
        return c.json({ data: result }, 201);
      },
    );

    // --- Attendance and the balance deduction -------------------------------------------------------------------
    router.post(
      '/diemDanh/luu',
      declare('Save the attendance of a session', 'saveAttendance'),
      describeAudit({
        resource: 'eduDiemDanh',
        action: 'saveAttendance',
      }),
      needs('edu.diemDanh', 'record'),
      apiValidator('json', AttendanceInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const attendancePolicy = policyOf(c, 'eduDiemDanh');
        const sessionPolicy = (await policiesOf(c, 'edu.buoiHoc', 'view'))
          .eduBuoiHoc;
        const studentPolicy = (await policiesOf(c, 'edu.hocVien', 'view'))
          .eduHocVien;
        assertEachStudentOnce(input.danhSach, 'danhSach');
        const result = await database.transaction(async (connection) => ({
          buoiHocId: input.buoiHocId,
          danhSach: await writeRegister(
            connection,
            input,
            {
              attendance: attendancePolicy,
              session: sessionPolicy,
              student: studentPolicy,
            },
            userId,
          ),
        }));
        return c.json({ data: result });
      },
    );

    // --- Packages and payments ----------------------------------------------------------------------------------
    router.post(
      '/goiHoc/taoMoi',
      declare('Sell a package of sessions to a student', 'createPackage'),
      describeAudit({
        resource: 'eduGoiHoc',
        action: 'createPackage',
        resolveTargets: auditedTargets,
      }),
      needs('edu.goiHoc', 'manage'),
      apiValidator('json', PackageInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const packagePolicy = policyOf(c, 'eduGoiHoc');
        const studentPolicy = (await policiesOf(c, 'edu.hocVien', 'view'))
          .eduHocVien;
        const canPriceFreely = Boolean(
          await optionalPolicy(c, 'edu.bangGia', 'manage', 'eduBangGia'),
        );
        const result = await database.transaction((connection) =>
          sellPackage(connection, {
            input,
            userId,
            packagePolicy,
            studentPolicy,
            canPriceFreely,
          }),
        );
        noteAudit(c, 'eduGoiHoc', result.id);
        return c.json({ data: result }, 201);
      },
    );

    router.post(
      '/thanhToan/ghiNhan',
      declare('Record a payment for a package', 'recordPayment'),
      describeAudit({
        resource: 'eduThanhToan',
        action: 'recordPayment',
        resolveTargets: auditedTargets,
      }),
      needs('edu.thanhToan', 'manage'),
      apiValidator('json', PaymentInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const paymentPolicy = policyOf(c, 'eduThanhToan');
        const packagePolicy = (await policiesOf(c, 'edu.goiHoc', 'view'))
          .eduGoiHoc;
        if (!packagePolicy) {
          throw eduError(
            'PERMISSION_DENIED',
            'EDU_OUT_OF_SCOPE',
            'You may not record a payment here.',
          );
        }
        await checkReceivedDay(c, input.ngay);
        await ensureCounters(database.connection().query);
        const write = async (connection: DatabaseConnection) => {
          const pack = await connection
            .repository('eduGoiHoc')
            .withPolicy(packagePolicy)
            .findOne({ filter: { id: input.goiHocId } });
          if (!pack)
            throw notFound('EDU_PACKAGE_NOT_FOUND', 'Package not found.');
          if (await isInstalmentPackage(connection, input.goiHocId))
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_USE_INSTALMENTS',
              'This package is paid in instalments: collect it with the instalment payment.',
            );
          const student = await connection.query
            .selectFrom('eduHocVien')
            .select('coSoId')
            .where('id', '=', Number(pack.hocVienId))
            .executeTakeFirstOrThrow();
          // Lock the package row for this transaction before the paid total is read, so two payments at once on
          // PostgreSQL cannot both pass the "not more than due" check.
          await connection.query
            .updateTable('eduGoiHoc')
            .set({ trangThai: asText(pack.trangThai) })
            .where('id', '=', input.goiHocId)
            .execute();
          const paid = await paidFor(connection, input.goiHocId);
          // What the package already collected before the ledger (L3-3b) is paid too.
          const due =
            Number(pack.thanhTien) -
            paid -
            (await priorPaidOf(connection, input.goiHocId));
          if (input.soTien > due) {
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_OVERPAYMENT',
              'The payment is more than the amount still due.',
              'soTien',
            );
          }
          const date = input.ngay ?? today();
          const payments = connection
            .repository('eduThanhToan')
            .withPolicy(paymentPolicy);
          const created = await payments.createOne({
            values: {
              goiHocId: input.goiHocId,
              hocVienId: Number(pack.hocVienId),
              coSoId: Number(student.coSoId),
              soTien: input.soTien,
              hinhThuc: input.hinhThuc,
              ngay: date,
              thang: date.slice(0, 7),
              noiDungCk: input.noiDungCk ?? null,
              nguoiGhiNhanId: userId,
            },
          });
          const id = Number(created.record.id);
          if (!(await payments.findOne({ filter: { id } }))) {
            throw eduError(
              'PERMISSION_DENIED',
              'EDU_OUT_OF_SCOPE',
              'You may not record a payment here.',
            );
          }
          // L3-2: every payment gets a receipt number from the safe counter (BL-000001).
          const soPhieu = await nextReceiptNumber(connection.query);
          await connection.query
            .updateTable('eduThanhToan')
            .set({ soPhieu })
            .where('id', '=', id)
            .execute();
          // L2-1: a payment becomes a receipt of the cash book, in the same transaction (nothing when the ledger has no
          // fund for it yet or the payment is dated before the ledger starts: the backfill screen picks it up later).
          const receipt = await recordPaymentReceipt(
            connection.query,
            {
              id,
              coSoId: Number(student.coSoId),
              soTien: input.soTien,
              hinhThuc: input.hinhThuc,
              ngay: date,
            },
            userId,
          );
          // V-03: no money is taken into a closed month; the error undoes everything above.
          if (receipt === 'month_locked') throw monthLocked();
          return {
            id,
            soPhieu,
            conNo: due - input.soTien,
            chuaVaoQuy: receipt === 'no_fund',
          };
        };
        const result = await once(c, 'thanhToan/ghiNhan', input, write);
        noteAudit(c, 'eduThanhToan', result.id);
        return c.json({ data: result }, 201);
      },
    );

    // --- A payment on a package sold in instalments (L3-3a): the number, the instalment, the sessions, the cash book ----
    router.post(
      '/thanhToan/thuDot',
      declare(
        'Record a payment of a package paid in instalments',
        'recordInstalment',
      ),
      describeAudit({
        resource: 'eduThanhToan',
        action: 'recordInstalment',
        resolveTargets: auditedTargets,
      }),
      needs('edu.thanhToan', 'manage'),
      apiValidator('json', InstalmentInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const paymentPolicy = policyOf(c, 'eduThanhToan');
        const packagePolicy = (await policiesOf(c, 'edu.goiHoc', 'view'))
          .eduGoiHoc;
        if (!packagePolicy) {
          throw eduError(
            'PERMISSION_DENIED',
            'EDU_OUT_OF_SCOPE',
            'You may not record a payment here.',
          );
        }
        if (!input.xemTruoc) await checkReceivedDay(c, input.ngay);
        await ensureCounters(database.connection().query);
        const write = (connection: DatabaseConnection) =>
          collectInstalment(connection, {
            input,
            userId,
            paymentPolicy,
            packagePolicy,
          });
        // A preview writes nothing, so it takes no key.
        const result = input.xemTruoc
          ? await database.transaction(write)
          : await once(c, 'thanhToan/thuDot', input, write);
        if (!result.xemTruoc && 'id' in result)
          noteAudit(c, 'eduThanhToan', result.id);
        return c.json({ data: result }, result.xemTruoc ? 200 : 201);
      },
    );

    // --- The instalments of a package, and what a student's balance holds / waits for ----------------------------
    router.post(
      '/goiHoc/dotThu',
      declare('List the instalments of a package', 'listInstalments'),
      needs('edu.goiHoc', 'view'),
      apiValidator('json', QrInput),
      async (c) => {
        const { goiHocId } = c.req.valid('json');
        const pack = await database
          .repository('eduGoiHoc')
          .withPolicy(policyOf(c, 'eduGoiHoc'))
          .findOne({ filter: { id: goiHocId } });
        if (!pack)
          throw notFound('EDU_PACKAGE_NOT_FOUND', 'Package not found.');
        const connection = database.connection();
        const extra = await packageExtras(connection, goiHocId);
        const totals = await instalmentTotals(connection, goiHocId);
        const total = Number(pack.thanhTien) + extra.tienSach;
        return c.json({
          data: {
            chiaDot: extra.chiaDot,
            phaiThu: total,
            daThu: totals.paid,
            conNo: Math.max(0, total - totals.paid),
            // What the payment screen fills in (V-03): an ordinary package leaves the books out and counts what it
            // had collected before the ledger.
            conPhaiThu: Math.max(
              0,
              extra.chiaDot
                ? total - totals.paid
                : Number(pack.thanhTien) -
                    totals.paid -
                    (await priorPaidOf(connection, goiHocId)),
            ),
            dot: await dotThuCuaGoi(connection, goiHocId),
            choCong: await waitingSessions(connection, Number(pack.hocVienId)),
          },
        });
      },
    );

    // --- Void a payment (L3-2): the row stays, marked `da_huy` with a reason; its cash-book receipt is cancelled too ----
    router.post(
      '/thanhToan/huy',
      declare('Void a payment, with a reason', 'voidPayment'),
      needs('edu.thanhToanHuy', 'void'),
      apiValidator('json', VoidInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = c.req.header('idempotency-key');
        if (!key)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_IDEMPOTENCY_KEY_REQUIRED',
            'An Idempotency-Key is required.',
          );
        const reason = cleanText(input.lyDo, 500);
        if (reason === undefined || reason.length < 3)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_REASON_REQUIRED',
            'A reason is required.',
            'lyDo',
          );
        const paymentPolicy = policyOf(c, 'eduThanhToan');
        await ensureCounters(database.connection().query);
        const result = await executeIdempotentMutation<{
          id: number;
          soPhieu: string | null;
          /** The sessions taken back left the balance below 0: the caller warns. */
          soDuAm: boolean;
          /** The gift of the package was handed over: remind to collect it back (L3-4). */
          nhacThuLaiQua: boolean;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'thanhToan/huy',
          input: { id: input.id, lyDo: reason },
          authorize: async () => {
            await requiredPolicy(c, 'edu.thanhToanHuy', 'void', 'eduThanhToan');
          },
          authorizeReplay: async (data) => {
            const seen = await database
              .repository('eduThanhToan')
              .withPolicy(paymentPolicy)
              .findOne({ filter: { id: data.id } });
            if (!seen)
              throw notFound('EDU_PAYMENT_NOT_FOUND', 'Payment not found.');
          },
          execute: async (transaction) => {
            const payment = await transaction
              .repository('eduThanhToan')
              .withPolicy(paymentPolicy)
              .findOne({ filter: { id: input.id } });
            if (!payment)
              throw notFound('EDU_PAYMENT_NOT_FOUND', 'Payment not found.');
            // Lock the package row first (the same lock a new payment takes), then read the state again.
            const pack = await transaction.query
              .selectFrom('eduGoiHoc')
              .select('trangThai')
              .where('id', '=', Number(payment.goiHocId))
              .executeTakeFirstOrThrow();
            await transaction.query
              .updateTable('eduGoiHoc')
              .set({ trangThai: asText(pack.trangThai) })
              .where('id', '=', Number(payment.goiHocId))
              .execute();
            const current = await transaction.query
              .selectFrom('eduThanhToan')
              .select(['trangThai', 'soPhieu'])
              .where('id', '=', input.id)
              .executeTakeFirstOrThrow();
            if (asText(current.trangThai) !== ACTIVE_PAYMENT)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_PAYMENT_ALREADY_VOIDED',
                'The payment is already voided.',
              );
            try {
              await cancelPaymentReceipt(
                transaction.query,
                input.id,
                reason,
                userId,
              );
            } catch (error) {
              if (error instanceof ReceiptRefusal)
                throw eduError(
                  'FAILED_PRECONDITION',
                  error.code,
                  error.code === 'EDU_MONTH_LOCKED'
                    ? 'The month of this payment is closed.'
                    : 'Voiding this payment would leave the fund below zero.',
                );
              throw error;
            }
            // L3-3a: the instalment of the payment leaves the queue, or its sessions are taken back.
            const taken = await cancelInstalmentOfPayment(
              transaction,
              input.id,
              userId,
            ).catch((error: unknown) => {
              if (error instanceof InstalmentRefusal)
                throw eduError(
                  'FAILED_PRECONDITION',
                  error.code,
                  'A later instalment of this package must be voided first.',
                );
              throw error;
            });
            const soDuAm = taken !== 'none' && taken.soDuAm;
            // L3-4: a gift already handed over stays handed over; the voided package may owe money again, so the
            // caller is told to collect the gift back (the system takes nothing and writes no cash-book entry).
            const gift = await transaction.query
              .selectFrom('eduGoiHoc')
              .select('quaDaTraoLuc')
              .where('id', '=', Number(payment.goiHocId))
              .executeTakeFirst();
            const nhacThuLaiQua = Boolean(gift?.quaDaTraoLuc);
            await transaction.query
              .updateTable('eduThanhToan')
              .set({
                trangThai: VOIDED_PAYMENT,
                lyDoHuy: reason,
                huyBoiId: userId,
                huyLuc: new Date(),
              })
              .where('id', '=', input.id)
              .where('trangThai', '=', ACTIVE_PAYMENT)
              .execute();
            return {
              id: input.id,
              soPhieu:
                current.soPhieu === null ? null : asText(current.soPhieu),
              soDuAm,
              nhacThuLaiQua,
            };
          },
        });
        c.header('Idempotency-Replayed', String(result.replayed));
        noteAudit(c, 'eduThanhToan', result.data.id);
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/thanhToan/vietQr',
      declare('Build the VietQR transfer code of a package', 'buildVietQr'),
      needs('edu.goiHoc', 'view'),
      apiValidator('json', QrInput),
      async (c) => {
        const { goiHocId } = c.req.valid('json');
        const config = vietQrConfig(process.env);
        if (!config) {
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_VIETQR_NOT_CONFIGURED',
            'The bank account for VietQR is not configured.',
          );
        }
        const pack = await database
          .repository('eduGoiHoc')
          .withPolicy(policyOf(c, 'eduGoiHoc'))
          .findOne({ filter: { id: goiHocId } });
        if (!pack)
          throw notFound('EDU_PACKAGE_NOT_FOUND', 'Package not found.');
        const student = await database
          .connection()
          .query.selectFrom('eduHocVien')
          .select('ma')
          .where('id', '=', Number(pack.hocVienId))
          .executeTakeFirstOrThrow();
        // A package paid in instalments also owes its book money.
        const extra = await packageExtras(database.connection(), goiHocId);
        const due =
          Number(pack.thanhTien) +
          extra.tienSach * (extra.chiaDot ? 1 : 0) -
          (await priorPaidOf(database.connection(), goiHocId)) -
          (await paidFor(database.connection(), goiHocId));
        const content = `${asText(student.ma)} G${goiHocId}`;
        return c.json({
          data: {
            soTien: due,
            noiDungCk: content,
            url: vietQrUrl(config, due, content),
          },
        });
      },
    );

    // --- Which sessions were deducted from a package (first in, first out), worked out when read ------------------
    router.post(
      '/goiHoc/chiTiet',
      declare(
        'The sessions deducted from a package, first in first out',
        'packageDetail',
      ),
      needs('edu.goiHoc', 'view'),
      apiValidator('json', DetailInput),
      async (c) => {
        const { goiHocId } = c.req.valid('json');
        const packagePolicy = policyOf(c, 'eduGoiHoc');
        const pack = await database
          .repository('eduGoiHoc')
          .withPolicy(packagePolicy)
          .findOne({ filter: { id: goiHocId } });
        if (!pack)
          throw notFound('EDU_PACKAGE_NOT_FOUND', 'Package not found.');
        const hocVienId = Number(pack.hocVienId);
        // The ledger needs its own permission: whoever may see packages but not the ledger is refused here.
        const ledgerPolicy = (await policiesOf(c, 'edu.soDu', 'view'))[
          'eduSoDuNhatKy'
        ];
        if (!ledgerPolicy)
          throw eduError(
            'PERMISSION_DENIED',
            'EDU_PERMISSION_DENIED',
            'This action is not allowed.',
          );
        const { sessions, result } = await loadAllocation(
          database,
          hocVienId,
          packagePolicy,
          ledgerPolicy,
        );
        const mine = result.cacGoi.find((entry) => entry.goiHocId === goiHocId);
        if (!mine)
          throw notFound('EDU_PACKAGE_NOT_FOUND', 'Package not found.');
        const describe = (
          diemDanhId: number | null,
          soBuoi: number,
          ganTay: boolean,
        ) => {
          const info =
            diemDanhId === null ? undefined : sessions.get(diemDanhId);
          return {
            diemDanhId,
            soBuoi,
            ganTay,
            buoiHocId: info?.buoiHocId ?? null,
            lopId: info?.lopId ?? null,
            ngay: info?.ngay ?? null,
            gioBatDau: info?.gioBatDau ?? null,
            trangThai: info?.trangThai ?? null,
          };
        };
        return c.json({
          data: {
            goiHoc: {
              id: goiHocId,
              hocVienId,
              soBuoi: mine.soBuoi,
              ngayMua: mine.ngayMua,
              loai: mine.loai,
              trangThai: asText(pack.trangThai),
            },
            daDung: mine.daDung,
            conLai: mine.conLai,
            cacBuoi: mine.cacLanTru.map((entry, index) => ({
              stt: index + 1,
              ...describe(
                entry.diemDanhId,
                entry.soBuoi,
                entry.ganTay === true,
              ),
            })),
            // Sessions the student attended beyond everything they paid for.
            vuotSoDu: result.vuotSoDu.reduce(
              (sum, entry) => sum + entry.soBuoi,
              0,
            ),
          },
        });
      },
    );

    // --- Assign one or more attendance sessions to a tuition package (or clear back to automatic FIFO) ------------
    router.post(
      '/goiHoc/ganBuoiHoc',
      declare(
        'Assign one or more attendance sessions to a tuition package, or clear manual assignment',
        'assignSessionsToPackage',
      ),
      describeAudit({
        resource: 'eduDiemDanh',
        action: 'assignSessionsToPackage',
        resolveTargets: auditedTargets,
      }),
      needs('edu.goiHoc', 'manage'),
      apiValidator('json', AssignSessionsInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const packagePolicy = policyOf(c, 'eduGoiHoc');
        const [studentPolicy, attendancePolicy, ledgerPolicy] =
          await Promise.all([
            requiredPolicy(c, 'edu.hocVien', 'view', 'eduHocVien'),
            requiredPolicy(c, 'edu.diemDanh', 'view', 'eduDiemDanh'),
            requiredPolicy(c, 'edu.soDu', 'view', 'eduSoDuNhatKy'),
          ]);
        const assignIds = [...new Set(input.diemDanhIds)];
        const clearIds = [...new Set(input.boGanIds)];
        const clearSet = new Set(clearIds);
        if (assignIds.some((id) => clearSet.has(id))) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_OVERLAPPING_SESSIONS',
            'A session cannot be both assigned and unassigned in the same request.',
            'diemDanhIds',
          );
        }
        const allIds = [...assignIds, ...clearIds];
        const result = await database.transaction(async (connection) => {
          const student = await connection
            .repository('eduHocVien')
            .withPolicy(studentPolicy)
            .findOne({ filter: { id: input.hocVienId } });
          if (!student)
            throw notFound('EDU_STUDENT_NOT_FOUND', 'Student not found.');
          if (input.goiHocId !== null) {
            const pack = await connection
              .repository('eduGoiHoc')
              .withPolicy(packagePolicy)
              .findOne({ filter: { id: input.goiHocId } });
            if (!pack)
              throw notFound('EDU_PACKAGE_NOT_FOUND', 'Package not found.');
            if (Number(pack.hocVienId) !== input.hocVienId)
              throw eduError(
                'INVALID_ARGUMENT',
                'EDU_PACKAGE_OTHER_STUDENT',
                'This tuition package does not belong to the chosen student.',
                'goiHocId',
              );
            if (asText(pack.trangThai) !== 'hieu_luc')
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_PACKAGE_INACTIVE',
                'Sessions can only be assigned to an active tuition package.',
                'goiHocId',
              );
          }
          const marks = await readRowsByIds(
            connection,
            'eduDiemDanh',
            attendancePolicy,
            allIds,
          );
          for (const id of allIds) {
            const mark = marks.get(id);
            if (!mark)
              throw notFound(
                'EDU_ATTENDANCE_NOT_FOUND',
                'Attendance record not found.',
              );
            if (Number(mark.hocVienId) !== input.hocVienId)
              throw eduError(
                'INVALID_ARGUMENT',
                'EDU_ATTENDANCE_OTHER_STUDENT',
                'The attendance session does not belong to the chosen student.',
                'diemDanhIds',
              );
          }
          // Read raw attendance fields (`tinhVaoSoDu` is not a permission field) for the policy-verified ids.
          const rawMarks = new Map<
            number,
            {
              buoiHocId: number;
              trangThai: string;
              soBuoiDaTru: number;
              tinhVaoSoDu: boolean;
            }
          >();
          if (allIds.length > 0) {
            for (const row of await connection.query
              .selectFrom('eduDiemDanh')
              .select([
                'id',
                'buoiHocId',
                'trangThai',
                'soBuoiDaTru',
                'tinhVaoSoDu',
              ])
              .where('id', 'in', allIds)
              .execute()) {
              rawMarks.set(Number(row.id), {
                buoiHocId: Number(row.buoiHocId),
                trangThai: asText(row.trangThai),
                soBuoiDaTru: Number(row.soBuoiDaTru || 0),
                tinhVaoSoDu:
                  row.tinhVaoSoDu === null || row.tinhVaoSoDu === undefined
                    ? true
                    : asBoolean(row.tinhVaoSoDu),
              });
            }
          }
          const alreadyDeductedAssignIds: number[] = [];
          const uncountedCandidateIds: number[] = [];
          if (input.goiHocId !== null) {
            for (const id of assignIds) {
              const raw = rawMarks.get(id);
              if (!raw)
                throw notFound(
                  'EDU_ATTENDANCE_NOT_FOUND',
                  'Attendance record not found.',
                );
              if (raw.soBuoiDaTru > 0) {
                alreadyDeductedAssignIds.push(id);
              } else if (!raw.tinhVaoSoDu) {
                uncountedCandidateIds.push(id);
              } else {
                throw eduError(
                  'FAILED_PRECONDITION',
                  'EDU_SESSION_NOT_DEDUCTED',
                  'A session that deducted nothing cannot be assigned to a tuition package.',
                  'diemDanhIds',
                );
              }
            }
          }
          const toActivate: {
            id: number;
            units: number;
            ngay: string;
            gioBatDau: string;
          }[] = [];
          if (uncountedCandidateIds.length > 0) {
            const sessionIds = [
              ...new Set(
                uncountedCandidateIds.map((id) => rawMarks.get(id)!.buoiHocId),
              ),
            ];
            const sessionMap = new Map<
              number,
              {
                ngay: string;
                gioBatDau: string;
                coPhep: boolean;
                khongPhep: boolean;
              }
            >();
            for (const row of await connection.query
              .selectFrom('eduBuoiHoc')
              .select([
                'id',
                'ngay',
                'gioBatDau',
                'truVangCoPhep',
                'truVangKhongPhep',
              ])
              .where('id', 'in', sessionIds)
              .execute()) {
              sessionMap.set(Number(row.id), {
                ngay: asText(row.ngay),
                gioBatDau: asText(row.gioBatDau),
                coPhep: asBoolean(row.truVangCoPhep),
                khongPhep: asBoolean(row.truVangKhongPhep),
              });
            }
            for (const id of uncountedCandidateIds) {
              const raw = rawMarks.get(id)!;
              const session = sessionMap.get(raw.buoiHocId);
              const units = (ATTENDANCE_STATUSES as readonly string[]).includes(
                raw.trangThai,
              )
                ? sessionsToDeduct(
                    raw.trangThai as AttendanceStatus,
                    session?.coPhep ?? false,
                    session?.khongPhep ?? false,
                  )
                : 0;
              if (units <= 0) {
                throw eduError(
                  'FAILED_PRECONDITION',
                  'EDU_SESSION_NOT_DEDUCTED',
                  'A session that deducted nothing cannot be assigned to a tuition package.',
                  'diemDanhIds',
                );
              }
              toActivate.push({
                id,
                units,
                ngay: session?.ngay ?? '',
                gioBatDau: session?.gioBatDau ?? '',
              });
            }
            toActivate.sort(
              (a, b) =>
                a.ngay.localeCompare(b.ngay) ||
                a.gioBatDau.localeCompare(b.gioBatDau) ||
                a.id - b.id,
            );
            let balance = await lockBalance(connection, input.hocVienId);
            for (const item of toActivate) {
              const activated = await connection.query
                .updateTable('eduDiemDanh')
                .set({
                  tinhVaoSoDu: true,
                  soBuoiDaTru: item.units,
                  goiHocId: input.goiHocId,
                })
                .where('id', '=', item.id)
                .where('hocVienId', '=', input.hocVienId)
                .where('tinhVaoSoDu', '=', false)
                .where('soBuoiDaTru', '=', 0)
                .execute();
              if (Number(activated.updatedCount) !== 1) throw conflict();
              await moveBalance(connection, {
                hocVienId: input.hocVienId,
                before: balance,
                after: balance - item.units,
                reason: 'diem_danh',
                diemDanhId: item.id,
                userId,
              });
              // Re-read in case hitting <= 0 auto-credited a waiting instalment.
              balance = await balanceOf(connection, input.hocVienId);
            }
          }
          const directAssignIds =
            input.goiHocId === null ? assignIds : alreadyDeductedAssignIds;
          if (directAssignIds.length > 0) {
            await connection.query
              .updateTable('eduDiemDanh')
              .set({ goiHocId: input.goiHocId })
              .where('id', 'in', directAssignIds)
              .where('hocVienId', '=', input.hocVienId)
              .execute();
          }
          if (clearIds.length > 0) {
            await connection.query
              .updateTable('eduDiemDanh')
              .set({ goiHocId: null })
              .where('id', 'in', clearIds)
              .where('hocVienId', '=', input.hocVienId)
              .execute();
          }
          const allocation = await loadAllocation(
            connection,
            input.hocVienId,
            packagePolicy,
            ledgerPolicy,
          );
          const targetTerm =
            input.goiHocId === null
              ? null
              : (allocation.result.cacGoi.find(
                  (entry) => entry.goiHocId === input.goiHocId,
                ) ?? null);
          return {
            hocVienId: input.hocVienId,
            goiHocId: input.goiHocId,
            soBuoiGan: input.goiHocId === null ? 0 : assignIds.length,
            soBuoiBoGan:
              input.goiHocId === null
                ? assignIds.length + clearIds.length
                : clearIds.length,
            soBuoiKichHoat: toActivate.length,
            ky: targetTerm
              ? {
                  goiHocId: targetTerm.goiHocId,
                  soBuoi: targetTerm.soBuoi,
                  daDung: targetTerm.daDung,
                  conLai: targetTerm.conLai,
                }
              : null,
          };
        });
        for (const id of allIds) noteAudit(c, 'eduDiemDanh', id);
        return c.json({ data: result });
      },
    );

    // --- Low balance --------------------------------------------------------------------------------------------
    router.post(
      '/soDu/canhBao',
      declare('Students who need to pay the next term', 'lowBalance'),
      needs('edu.hocVien', 'view'),
      apiValidator('json', LowBalanceInput),
      async (c) => {
        const { trang, limit, baoPhuHuynh } = c.req.valid('json');
        const studentPolicy = policyOf(c, 'eduHocVien');
        const offset = (trang - 1) * limit;
        // "Was the parent told?" is tuition business: only who sees packages and payments gets the marks (and the
        // filter); the home warning of a coach stays the plain list.
        const [payPolicy, packagePolicy] = await Promise.all([
          optionalPolicy(c, 'edu.thanhToan', 'view', 'eduThanhToan'),
          optionalPolicy(c, 'edu.goiHoc', 'view', 'eduGoiHoc'),
        ]);
        const seesMarks = Boolean(payPolicy && packagePolicy);
        // The same students and threshold as the counters of the audit page (`server/edu/can-thu.ts`).
        const { rows, total } = await readNeedCollectionWithMarks(
          database,
          studentPolicy,
          { limit, offset, told: baoPhuHuynh },
          seesMarks
            ? (ids) => readCurrentMarks(database.connection(), ids)
            : undefined,
        );
        // The day each of them runs out of sessions (D1-07): a coach sees the day, never the money.
        const withDay = await withRunOutDay(
          database.connection().query,
          rows,
          todayVn(),
        );
        return c.json({
          data: {
            nguong: LOW_BALANCE_THRESHOLD,
            tong: total,
            coBaoPhuHuynh: seesMarks,
            coLichNghi: withDay.coLichNghi,
            hocVien: withDay.rows,
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];

type Queryable = Parameters<typeof balanceOf>[0];

const isInstalmentPackage = async (
  connection: Queryable,
  goiHocId: number,
): Promise<boolean> => (await packageExtras(connection, goiHocId)).chiaDot;

async function paidFor(
  connection: Queryable,
  goiHocId: number,
): Promise<number> {
  const rows = await connection.query
    .selectFrom('eduThanhToan')
    .select('soTien')
    .where('goiHocId', '=', goiHocId)
    .where('trangThai', '=', ACTIVE_PAYMENT)
    .execute();
  return rows.reduce((sum, row) => sum + Number(row.soTien), 0);
}
