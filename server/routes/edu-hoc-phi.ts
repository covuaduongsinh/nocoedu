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
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  balanceOf,
  lockSessionRule,
  moveBalance,
  saveAttendanceRow,
} from '../edu/balance.js';
import {
  ACTIVE_PAYMENT,
  VOIDED_PAYMENT,
  nextReceiptNumber,
} from '../edu/thanh-toan.js';
import { donGiaOf, priceOn, snapshotOf } from '../edu/bang-gia.js';
import { priorPaidOf } from '../edu/cong-no.js';
import { cleanText } from '../edu/kien-thuc.js';
import { refreshTaughtKnowledge } from '../edu/kien-thuc-doc.js';
import { asText } from '../edu/names.js';
import { readNeedCollectionWithMarks } from '../edu/can-thu.js';
import { withRunOutDay } from '../edu/du-bao-thu-doc.js';
import { loadAllocation } from '../edu/phan-bo-doc.js';
import { readCurrentMarks } from '../edu/phieu-bao.js';
import {
  ReceiptRefusal,
  cancelPaymentReceipt,
  ensureCounters,
  recordPaymentReceipt,
} from '../edu/so-quy.js';
import {
  GOI_40_FIRST,
  InstalmentRefusal,
  addDays,
  cancelInstalmentOfPayment,
  dotThuCuaGoi,
  instalmentTotals,
  isForty,
  splitInstalment,
  totalDueOf,
  waitingSessions,
  writeInstalment,
} from '../edu/thu-dot.js';
import {
  ATTENDANCE_STATUSES,
  asBoolean,
  datesBetween,
  isLowBalance,
  LOW_BALANCE_THRESHOLD,
  todayVn,
  vietQrConfig,
  vietQrUrl,
  weekdayOf,
} from '../edu/so-du.js';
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
  danhSach: z
    .array(
      z.object({
        hocVienId: Id,
        trangThai: z.enum(ATTENDANCE_STATUSES),
        daLamBtvn: z.boolean().default(false),
        nhanXet: z.string().trim().max(500).nullish(),
      }),
    )
    .min(1)
    .max(200),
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

    for (const path of [
      '/buoiHoc/taoTheoLich',
      '/diemDanh/luu',
      '/goiHoc/taoMoi',
      '/goiHoc/chiTiet',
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
          const slots = await connection.query
            .selectFrom('eduLopLich')
            .select(['thu', 'gioBatDau', 'gioKetThuc'])
            .where('lopId', '=', input.lopId)
            .execute();
          const existing = await connection.query
            .selectFrom('eduBuoiHoc')
            .select(['ngay', 'gioBatDau'])
            .where('lopId', '=', input.lopId)
            .where('ngay', '>=', input.tuNgay)
            .where('ngay', '<=', input.denNgay)
            .execute();
          const taken = new Set(
            existing.map(
              (row) => `${asText(row.ngay)}|${asText(row.gioBatDau)}`,
            ),
          );
          const sessions = connection
            .repository('eduBuoiHoc')
            .withPolicy(sessionPolicy);
          let created = 0;
          for (const date of dates) {
            const weekday = weekdayOf(date);
            for (const slot of slots) {
              if (Number(slot.thu) !== weekday) continue;
              const start = asText(slot.gioBatDau);
              if (taken.has(`${date}|${start}`)) continue;
              const row = await sessions.createOne({
                values: {
                  lopId: input.lopId,
                  ngay: date,
                  gioBatDau: start,
                  gioKetThuc: asText(slot.gioKetThuc),
                  hlvId: lop.hlvId ?? null,
                  loai: 'thuong',
                  trangThai: 'du_kien',
                },
              });
              if (
                !(await sessions.findOne({
                  filter: { id: Number(row.record.id) },
                }))
              ) {
                throw eduError(
                  'PERMISSION_DENIED',
                  'EDU_OUT_OF_SCOPE',
                  'You may not create sessions here.',
                );
              }
              created += 1;
            }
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
        if (
          new Set(input.danhSach.map((e) => e.hocVienId)).size !==
          input.danhSach.length
        ) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_DUPLICATE_STUDENT',
            'A student appears twice in the list.',
            'danhSach',
          );
        }
        const result = await database.transaction(async (connection) => {
          const session = sessionPolicy
            ? await connection
                .repository('eduBuoiHoc')
                .withPolicy(sessionPolicy)
                .findOne({ filter: { id: input.buoiHocId } })
            : null;
          if (!session)
            throw notFound('EDU_SESSION_NOT_FOUND', 'Session not found.');
          const lop = await connection.query
            .selectFrom('eduLop')
            .select('coSoId')
            .where('id', '=', Number(session.lopId))
            .executeTakeFirstOrThrow();
          // The rule in force is fixed on the session the first time its register is saved (see `lockSessionRule`).
          const { excusedDeducts, unexcusedDeducts } = await lockSessionRule(
            connection,
            input.buoiHocId,
            Number(lop.coSoId),
          );
          const students = studentPolicy
            ? connection.repository('eduHocVien').withPolicy(studentPolicy)
            : null;
          const rows: {
            hocVienId: number;
            diemDanhId: number;
            soBuoiDaTru: number;
            soBuoiConLai: number;
            canhBao: boolean;
          }[] = [];

          for (const entry of input.danhSach) {
            const student = students
              ? await students.findOne({ filter: { id: entry.hocVienId } })
              : null;
            if (!student)
              throw notFound('EDU_STUDENT_NOT_FOUND', 'Student not found.');
            if (Number(student.coSoId) !== Number(lop.coSoId)) {
              throw eduError(
                'INVALID_ARGUMENT',
                'EDU_STUDENT_OTHER_BRANCH',
                'The student does not belong to the branch of this class.',
                'danhSach',
              );
            }
            const saved = await saveAttendanceRow(
              connection,
              attendancePolicy,
              {
                buoiHocId: input.buoiHocId,
                hocVienId: entry.hocVienId,
                trangThai: entry.trangThai,
                daLamBtvn: entry.daLamBtvn,
                nhanXet: entry.nhanXet,
              },
              { excusedDeducts, unexcusedDeducts },
              userId,
            );
            rows.push({
              hocVienId: entry.hocVienId,
              diemDanhId: saved.diemDanhId,
              soBuoiDaTru: saved.soBuoiDaTru,
              soBuoiConLai: saved.soBuoiConLai,
              canhBao: isLowBalance(saved.soBuoiConLai),
            });
          }
          await connection.query
            .updateTable('eduBuoiHoc')
            .set({ trangThai: 'da_diem_danh' })
            .where('id', '=', input.buoiHocId)
            .execute();
          // The students marked present learn the skills taught in this session; one corrected to absent loses them
          // (GĐ 4). Written here, in the register's transaction, after the students were checked against the scope.
          await refreshTaughtKnowledge(connection.query, input.buoiHocId);
          return { buoiHocId: input.buoiHocId, danhSach: rows };
        });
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
        const result = await database.transaction(async (connection) => {
          const student = studentPolicy
            ? await connection
                .repository('eduHocVien')
                .withPolicy(studentPolicy)
                .findOne({ filter: { id: input.hocVienId } })
            : null;
          if (!student)
            throw notFound('EDU_STUDENT_NOT_FOUND', 'Student not found.');
          const packages = connection
            .repository('eduGoiHoc')
            .withPolicy(packagePolicy);
          const day = input.ngayMua ?? today();
          const price = await priceOn(connection.query, input.soBuoi, day);
          let donGia: number;
          let thanhTien: number;
          let snapshot: Record<string, unknown>;
          if (price) {
            donGia = donGiaOf(price);
            thanhTien = price.hocPhi;
            snapshot = snapshotOf(price);
          } else {
            // Not on the list: only who manages the price list may sell it, and says why.
            if (!canPriceFreely)
              throw eduError(
                'PERMISSION_DENIED',
                'EDU_PRICE_NOT_IN_LIST',
                'This package is not on the price list.',
                'soBuoi',
              );
            const lyDo = input.lyDo ? cleanText(input.lyDo, 255) : undefined;
            if (
              input.donGia === undefined ||
              lyDo === undefined ||
              lyDo.length < 3
            )
              throw eduError(
                'INVALID_ARGUMENT',
                'EDU_OFF_LIST_NEEDS_REASON',
                'A package outside the price list needs a unit price and a reason.',
                'lyDo',
              );
            donGia = input.donGia;
            thanhTien = input.soBuoi * donGia;
            snapshot = {
              bangGiaId: null,
              giaNgoaiBang: true,
              lyDoGiaNgoai: lyDo,
            };
          }
          const created = await packages.createOne({
            values: {
              hocVienId: input.hocVienId,
              soBuoi: input.soBuoi,
              donGia,
              thanhTien,
              ngayMua: day,
              trangThai: 'hieu_luc',
              nguoiTaoId: userId,
              ...snapshot,
            },
          });
          const id = Number(created.record.id);
          if (!(await packages.findOne({ filter: { id } }))) {
            throw eduError(
              'PERMISSION_DENIED',
              'EDU_OUT_OF_SCOPE',
              'You may not sell a package here.',
            );
          }
          const before = await balanceOf(connection, input.hocVienId);
          // A package sold in instalments adds its sessions by instalment (`/thanhToan/thuDot`), not now.
          // The 40-session package carries a deadline for its second instalment (L3-4), so it is always paid in
          // instalments: the days are copied onto the package, and the deadline starts with the first instalment.
          const deadlineDays = price?.soNgayHanNop ?? null;
          if (input.chiaDot || deadlineDays !== null) {
            await connection.query
              .updateTable('eduGoiHoc')
              .set({ chiaDot: true, soNgayHanNop: deadlineDays })
              .where('id', '=', id)
              .execute();
            return { id, thanhTien, soBuoiConLai: before };
          }
          const after = before + input.soBuoi;
          await moveBalance(connection, {
            hocVienId: input.hocVienId,
            before,
            after,
            reason: 'mua_goi',
            goiHocId: id,
            userId,
          });
          return { id, thanhTien, soBuoiConLai: after };
        });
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
        await ensureCounters(database.connection().query);
        const result = await database.transaction(async (connection) => {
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
          await recordPaymentReceipt(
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
          return { id, soPhieu, conNo: due - input.soTien };
        });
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
        await ensureCounters(database.connection().query);
        const result = await database.transaction(async (connection) => {
          const pack = await connection
            .repository('eduGoiHoc')
            .withPolicy(packagePolicy)
            .findOne({ filter: { id: input.goiHocId } });
          if (!pack)
            throw notFound('EDU_PACKAGE_NOT_FOUND', 'Package not found.');
          const extra = await packageExtras(connection, input.goiHocId);
          if (!extra.chiaDot)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_NOT_INSTALMENT_PACKAGE',
              'This package is not paid in instalments.',
            );
          const student = await connection.query
            .selectFrom('eduHocVien')
            .select('coSoId')
            .where('id', '=', Number(pack.hocVienId))
            .executeTakeFirstOrThrow();
          // The same lock a payment takes, before the instalments are read.
          await connection.query
            .updateTable('eduGoiHoc')
            .set({ trangThai: asText(pack.trangThai) })
            .where('id', '=', input.goiHocId)
            .execute();
          const instalmentPack = {
            soBuoi: Number(pack.soBuoi),
            donGia: Number(pack.donGia),
            thanhTien: Number(pack.thanhTien),
            tienSach: extra.tienSach,
            ...(isForty(extra) ? { dotDau: GOI_40_FIRST } : {}),
          };
          const totals = await instalmentTotals(connection, input.goiHocId);
          const firstOfForty =
            isForty(extra) && totals.paid === 0 && totals.allocated === 0;
          if (firstOfForty && input.soTien !== GOI_40_FIRST.soTien)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_FORTY_FIRST_INSTALMENT',
              'The first instalment of a 40-session package is exactly 3.000.000; sell a 20 or a 10 for less.',
              'soTien',
            );
          const due = totalDueOf(instalmentPack) - totals.paid;
          if (input.soTien > due) {
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_OVERPAYMENT',
              'The payment is more than the amount still due.',
              'soTien',
            );
          }
          const split = splitInstalment(instalmentPack, totals, input.soTien);
          if (input.xemTruoc) {
            const balance = await balanceOf(connection, Number(pack.hocVienId));
            const next =
              (await dotThuCuaGoi(connection, input.goiHocId)).reduce(
                (max, row) => Math.max(max, row.thuTu),
                0,
              ) + 1;
            return {
              xemTruoc: true,
              thuTu: next,
              ...split,
              congNgay: split.soBuoi === 0 || next === 1 || balance <= 0,
            };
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
          const soPhieu = await nextReceiptNumber(connection.query);
          await connection.query
            .updateTable('eduThanhToan')
            .set({ soPhieu, tienSach: split.tienSach })
            .where('id', '=', id)
            .execute();
          await recordPaymentReceipt(
            connection.query,
            {
              id,
              coSoId: Number(student.coSoId),
              soTien: input.soTien,
              tienSach: split.tienSach,
              hinhThuc: input.hinhThuc,
              ngay: date,
            },
            userId,
          );
          const written = await writeInstalment(connection, {
            goiHocId: input.goiHocId,
            hocVienId: Number(pack.hocVienId),
            thanhToanId: id,
            split,
            userId,
          });
          // The second instalment of a 40 is due `soNgayHanNop` days after the first one.
          let hanNopDot2: string | null = null;
          if (firstOfForty && extra.soNgayHanNop !== null) {
            hanNopDot2 = addDays(date, extra.soNgayHanNop);
            await connection.query
              .updateTable('eduGoiHoc')
              .set({ hanNopDot2 })
              .where('id', '=', input.goiHocId)
              .execute();
          }
          return {
            xemTruoc: false,
            id,
            soPhieu,
            ...split,
            ...written,
            hanNopDot2,
          };
        });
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
        const describe = (diemDanhId: number | null, soBuoi: number) => {
          const info =
            diemDanhId === null ? undefined : sessions.get(diemDanhId);
          return {
            diemDanhId,
            soBuoi,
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
              ...describe(entry.diemDanhId, entry.soBuoi),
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

/**
 * What the policy of a package does not return: whether it is paid in instalments (`chiaDot`) and its book money.
 * Read for a package the caller's policy already returned.
 */
async function packageExtras(
  connection: Queryable,
  goiHocId: number,
): Promise<{
  chiaDot: boolean;
  tienSach: number;
  soNgayHanNop: number | null;
}> {
  const row = await connection.query
    .selectFrom('eduGoiHoc')
    .select(['chiaDot', 'tienSach', 'soNgayHanNop'])
    .where('id', '=', goiHocId)
    .executeTakeFirst();
  return {
    chiaDot: row ? asBoolean(row.chiaDot) : false,
    tienSach: row?.tienSach == null ? 0 : Number(row.tienSach),
    soNgayHanNop: row?.soNgayHanNop == null ? null : Number(row.soNgayHanNop),
  };
}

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
