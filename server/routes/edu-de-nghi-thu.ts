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
import { buildFilter, buildSort } from '@nocobase/repository-input';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  collectInstalment,
  packageExtras,
  sellPackage,
} from '../edu/ban-goi.js';
import { priceOn } from '../edu/bang-gia.js';
import {
  DEMAND_OPEN,
  DEMAND_PAID,
  DEMAND_STATUSES,
  DEMAND_VOIDED,
  ensureDemandCounter,
  nextDemandCode,
  transferNote,
} from '../edu/de-nghi-thu.js';
import { cleanText } from '../edu/kien-thuc.js';
import { asText } from '../edu/names.js';
import { ensureCounters } from '../edu/so-quy.js';
import { assertReceivedDay } from '../edu/ngay-thu.js';
import { todayVn } from '../edu/so-du.js';
import {
  GOI_40_FIRST,
  dotThuCuaGoi,
  instalmentTotals,
  isForty,
  splitInstalment,
  totalDueOf,
} from '../edu/thu-dot.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  policyOf,
  requiredPolicy,
  type EduEnv,
  optionalPolicy,
} from './edu-support.js';

/**
 * The demand to pay (D1-09a of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): what a parent is asked
 * to pay, how much, until when, and whether it was paid.
 *
 * - `/deNghiThu/tao` makes one (`edu.deNghiThu` `manage`): the amount of ONE instalment worked out by the server from the
 *   package (`splitInstalment`, the 40-session package's first instalment is exactly 3.000.000) or, for a student with no
 *   package yet, from the price list. The code is `DN-YYYY-NNNNN`, the transfer note `HP <student code> <code>`.
 * - `/deNghiThu/danhSach` lists them with `quaHan` (open and past its deadline), through the branch scope of the caller.
 * - `/deNghiThu/huy` cancels an open one with a reason.
 * - `/deNghiThu/xacNhanDaThu` confirms it was paid: it runs the SAME instalment payment the cashier runs
 *   (`collectInstalment`, and `sellPackage` first when the demand has no package yet) in one transaction, so the payment
 *   receipt, the instalment, the book money, the sessions ("chờ cộng" or at once) and the cash book are written by the
 *   one code that writes them everywhere. A demand moves nothing by itself; it only runs from `mo`.
 * Every write needs an `Idempotency-Key`.
 */
const Id = z.coerce.number().int().positive();
const Day = z.iso.date();

const CreateInput = z.object({
  hocVienId: Id,
  goiHocId: Id.nullable().default(null),
  /** For a student with no package yet: the package of the price list the demand is for. */
  soBuoi: z.number().int().min(1).max(500).optional(),
  /** Less than the instalment worked out; never more. */
  soTien: z.number().int().min(1).max(1_000_000_000).optional(),
  hanNop: Day.optional(),
});

const ListInput = z.object({
  trangThai: z.enum(DEMAND_STATUSES).optional(),
  hocVienId: Id.optional(),
  trang: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

const VoidInput = z.object({
  id: Id,
  lyDo: z.string().trim().min(5).max(500),
});

const ConfirmInput = z.object({
  id: Id,
  hinhThuc: z.enum(['tien_mat', 'chuyen_khoan']),
  ngay: Day.optional(),
});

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

const notFound = (
  reason = 'EDU_DEMAND_NOT_FOUND',
  message = 'Demand not found.',
) => eduError('NOT_FOUND', reason, message);
const refused = (reason: string, message: string, field?: string) =>
  eduError('FAILED_PRECONDITION', reason, message, field);

const idempotencyKey = (header: string | undefined): string => {
  if (!header)
    throw eduError(
      'INVALID_ARGUMENT',
      'EDU_IDEMPOTENCY_KEY_REQUIRED',
      'An Idempotency-Key is required.',
    );
  return header;
};

const isDuplicate = (error: unknown): boolean =>
  error instanceof Error &&
  /UNIQUE constraint failed|duplicate key|uq_edu_de_nghi_thu/iu.test(
    error.message,
  );

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use(
      '/deNghiThu/*',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 8 * 1024 }),
    );

    router.post(
      '/deNghiThu/tao',
      declare('Make a demand to pay for a student', 'createDemand'),
      describeAudit({
        resource: 'eduDeNghiThu',
        action: 'create',
        resolveTargets: auditedTargets,
      }),
      needs('edu.deNghiThu', 'manage'),
      apiValidator('json', CreateInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        const policy = policyOf(c, 'eduDeNghiThu');
        const today = todayVn();
        const year = today.slice(0, 4);
        await ensureDemandCounter(database.connection().query, year);
        const result = await executeIdempotentMutation<{
          id: number;
          ma: string;
          soTien: number;
          noiDungCk: string;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'deNghiThu/tao',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.deNghiThu', 'manage', 'eduDeNghiThu');
          },
          authorizeReplay: async (data) => {
            const seen = await database
              .repository('eduDeNghiThu')
              .withPolicy(policy)
              .findOne({ filter: { id: data.id } });
            if (!seen) throw notFound();
          },
          execute: async (transaction) => {
            const [studentPolicy, packagePolicy] = await Promise.all([
              requiredPolicy(c, 'edu.hocVien', 'view', 'eduHocVien'),
              requiredPolicy(c, 'edu.goiHoc', 'view', 'eduGoiHoc'),
            ]);
            const student = await transaction
              .repository('eduHocVien')
              .withPolicy(studentPolicy)
              .findOne({ filter: { id: input.hocVienId } });
            if (!student)
              throw eduError(
                'NOT_FOUND',
                'EDU_STUDENT_NOT_FOUND',
                'Student not found.',
              );
            // One demand open at a time for the same package (or for the student's first package).
            const open = transaction.query
              .selectFrom('eduDeNghiThu')
              .select('id')
              .where('hocVienId', '=', input.hocVienId)
              .where('trangThai', '=', DEMAND_OPEN);
            const already = await (
              input.goiHocId === null
                ? open.where('goiHocId', 'is', null)
                : open.where('goiHocId', '=', input.goiHocId)
            ).executeTakeFirst();
            if (already)
              throw refused(
                'EDU_DEMAND_ALREADY_OPEN',
                'There is already an open demand for this.',
              );
            let line: {
              bangGiaId: number | null;
              dotThu: number;
              tenGoi: string;
              soBuoiGoi: number;
              soBuoi: number;
              donGia: number;
              soTien: number;
              tienSach: number;
              hanNop: string | null;
            };
            if (input.goiHocId !== null) {
              const pack = await transaction
                .repository('eduGoiHoc')
                .withPolicy(packagePolicy)
                .findOne({ filter: { id: input.goiHocId } });
              if (!pack || Number(pack.hocVienId) !== input.hocVienId)
                throw notFound('EDU_PACKAGE_NOT_FOUND', 'Package not found.');
              const extra = await packageExtras(transaction, input.goiHocId);
              if (!extra.chiaDot)
                throw refused(
                  'EDU_NOT_INSTALMENT_PACKAGE',
                  'A demand is made for a package paid in instalments.',
                );
              const instalmentPack = {
                soBuoi: Number(pack.soBuoi),
                donGia: Number(pack.donGia),
                thanhTien: Number(pack.thanhTien),
                tienSach: extra.tienSach,
                ...(isForty(extra) ? { dotDau: GOI_40_FIRST } : {}),
              };
              const totals = await instalmentTotals(
                transaction,
                input.goiHocId,
              );
              const due = totalDueOf(instalmentPack) - totals.paid;
              if (due <= 0)
                throw refused('EDU_NOTHING_DUE', 'This package is paid up.');
              const firstOfForty =
                isForty(extra) && totals.paid === 0 && totals.allocated === 0;
              const soTien = firstOfForty ? GOI_40_FIRST.soTien : due;
              if (input.soTien !== undefined) {
                if (input.soTien > soTien)
                  throw refused(
                    'EDU_DEMAND_TOO_LARGE',
                    'The demand is more than the instalment worked out.',
                    'soTien',
                  );
                if (firstOfForty && input.soTien !== GOI_40_FIRST.soTien)
                  throw refused(
                    'EDU_FORTY_FIRST_INSTALMENT',
                    'The first instalment of a 40-session package is exactly 3.000.000.',
                    'soTien',
                  );
              }
              const amount = input.soTien ?? soTien;
              const split = splitInstalment(instalmentPack, totals, amount);
              const rows = await dotThuCuaGoi(transaction, input.goiHocId);
              const thuTu =
                rows.reduce((max, row) => Math.max(max, row.thuTu), 0) + 1;
              const second = await transaction.query
                .selectFrom('eduGoiHoc')
                .select(['hanNopDot2', 'bangGiaId'])
                .where('id', '=', input.goiHocId)
                .executeTakeFirst();
              line = {
                bangGiaId:
                  second?.bangGiaId == null ? null : Number(second.bangGiaId),
                dotThu: thuTu,
                tenGoi: `Gói ${instalmentPack.soBuoi} buổi`,
                soBuoiGoi: instalmentPack.soBuoi,
                soBuoi: split.soBuoi,
                donGia: instalmentPack.donGia,
                soTien: amount,
                tienSach: split.tienSach,
                hanNop:
                  input.hanNop ??
                  (thuTu > 1 && second?.hanNopDot2
                    ? asText(second.hanNopDot2)
                    : null),
              };
            } else {
              if (input.soBuoi === undefined)
                throw eduError(
                  'INVALID_ARGUMENT',
                  'EDU_DEMAND_NEEDS_SESSIONS',
                  'Say which package of the price list the demand is for.',
                  'soBuoi',
                );
              const price = await priceOn(
                transaction.query,
                input.soBuoi,
                today,
              );
              if (!price)
                throw refused(
                  'EDU_PRICE_NOT_IN_LIST',
                  'This package is not on the price list.',
                  'soBuoi',
                );
              const instalmentPack = {
                soBuoi: price.soBuoi,
                donGia: Math.floor(price.hocPhi / price.soBuoi),
                thanhTien: price.hocPhi,
                tienSach: price.tienSach,
                ...(price.soNgayHanNop !== null
                  ? { dotDau: GOI_40_FIRST }
                  : {}),
              };
              const fixedFirst = price.soNgayHanNop !== null;
              const full = totalDueOf(instalmentPack);
              const soTien = fixedFirst ? GOI_40_FIRST.soTien : full;
              if (input.soTien !== undefined && input.soTien > soTien)
                throw refused(
                  'EDU_DEMAND_TOO_LARGE',
                  'The demand is more than the instalment worked out.',
                  'soTien',
                );
              if (
                fixedFirst &&
                input.soTien !== undefined &&
                input.soTien !== GOI_40_FIRST.soTien
              )
                throw refused(
                  'EDU_FORTY_FIRST_INSTALMENT',
                  'The first instalment of a 40-session package is exactly 3.000.000.',
                  'soTien',
                );
              const amount = input.soTien ?? soTien;
              const split = splitInstalment(
                instalmentPack,
                { paid: 0, bookPaid: 0, allocated: 0 },
                amount,
              );
              line = {
                bangGiaId: price.id,
                dotThu: 1,
                tenGoi: `Gói ${price.soBuoi} buổi`,
                soBuoiGoi: price.soBuoi,
                soBuoi: split.soBuoi,
                donGia: instalmentPack.donGia,
                soTien: amount,
                tienSach: split.tienSach,
                hanNop: input.hanNop ?? null,
              };
            }
            const ma = await nextDemandCode(transaction.query, year);
            const noiDungCk = transferNote(asText(student.ma), ma);
            try {
              await transaction.query
                .insertInto('eduDeNghiThu')
                .values({
                  ma,
                  hocVienId: input.hocVienId,
                  coSoId: Number(student.coSoId),
                  bangGiaId: line.bangGiaId,
                  goiHocId: input.goiHocId,
                  dotThu: line.dotThu,
                  tenGoi: line.tenGoi,
                  soBuoiGoi: line.soBuoiGoi,
                  soBuoi: line.soBuoi,
                  donGia: line.donGia,
                  giamGia: 0,
                  soTien: line.soTien,
                  tienSach: line.tienSach,
                  hanNop: line.hanNop,
                  noiDungCk,
                  trangThai: DEMAND_OPEN,
                  nguoiTaoId: userId,
                  createdAt: new Date(),
                })
                .execute();
            } catch (error) {
              if (isDuplicate(error))
                throw refused(
                  'EDU_DEMAND_ALREADY_OPEN',
                  'There is already a demand with this code.',
                );
              throw error;
            }
            const row = await transaction.query
              .selectFrom('eduDeNghiThu')
              .select('id')
              .where('ma', '=', ma)
              .executeTakeFirstOrThrow();
            return {
              id: Number(row.id),
              ma,
              soTien: line.soTien,
              noiDungCk,
            };
          },
        });
        noteAudit(c, 'eduDeNghiThu', result.data.id);
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data }, result.replayed ? 200 : 201);
      },
    );

    router.post(
      '/deNghiThu/danhSach',
      declare('List the demands to pay', 'listDemands'),
      needs('edu.deNghiThu', 'view'),
      apiValidator('json', ListInput),
      async (c) => {
        const input = c.req.valid('json');
        const repository = database
          .repository('eduDeNghiThu')
          .withPolicy(policyOf(c, 'eduDeNghiThu')) as unknown as {
          findMany(arg: unknown): Promise<unknown>;
          count(arg: unknown): Promise<number>;
        };
        const filter = buildFilter((f) => {
          const { trangThai, hocVienId } = input;
          if (trangThai && hocVienId)
            return f.and([
              f.string('trangThai').eq(trangThai),
              f.number('hocVienId').eq(hocVienId),
            ]);
          if (trangThai) return f.string('trangThai').eq(trangThai);
          if (hocVienId) return f.number('hocVienId').eq(hocVienId);
          return f.number('id').gt(0);
        });
        const [list, total] = await Promise.all([
          repository.findMany({
            filter,
            sort: buildSort((s) => s.field('id').desc()),
            limit: input.limit,
            offset: (input.trang - 1) * input.limit,
          }),
          repository.count({ filter }),
        ]);
        const rows = (Array.isArray(list) ? list : []) as Record<
          string,
          unknown
        >[];
        const today = todayVn();
        return c.json({
          data: {
            tong: Number(total) || 0,
            rows: rows.map((row) => ({
              ...row,
              quaHan:
                row.trangThai === DEMAND_OPEN &&
                typeof row.hanNop === 'string' &&
                row.hanNop < today,
            })),
          },
        });
      },
    );

    router.post(
      '/deNghiThu/huy',
      declare('Cancel an open demand, with a reason', 'voidDemand'),
      describeAudit({
        resource: 'eduDeNghiThu',
        action: 'void',
        redact: { fields: ['lyDo'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.deNghiThu', 'manage'),
      apiValidator('json', VoidInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        const reason = cleanText(input.lyDo, 500);
        if (reason === undefined || reason.length < 5)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_REASON_REQUIRED',
            'A reason is required.',
            'lyDo',
          );
        const policy = policyOf(c, 'eduDeNghiThu');
        const result = await executeIdempotentMutation<{
          id: number;
          trangThai: string;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'deNghiThu/huy',
          input: { id: input.id, lyDo: reason },
          authorize: async () => {
            await requiredPolicy(c, 'edu.deNghiThu', 'manage', 'eduDeNghiThu');
          },
          authorizeReplay: async (data) => {
            const seen = await database
              .repository('eduDeNghiThu')
              .withPolicy(policy)
              .findOne({ filter: { id: data.id } });
            if (!seen) throw notFound();
          },
          execute: async (transaction) => {
            const demand = await transaction
              .repository('eduDeNghiThu')
              .withPolicy(policy)
              .findOne({ filter: { id: input.id } });
            if (!demand) throw notFound();
            // Guarded: only an open demand is cancelled, and only once.
            const updated = await transaction.query
              .updateTable('eduDeNghiThu')
              .set({
                trangThai: DEMAND_VOIDED,
                lyDoHuy: reason,
                huyBoiId: userId,
                huyLuc: new Date(),
              })
              .where('id', '=', input.id)
              .where('trangThai', '=', DEMAND_OPEN)
              .execute();
            if (updated.updatedCount !== 1)
              throw refused(
                'EDU_DEMAND_NOT_OPEN',
                'Only an open demand can be cancelled.',
              );
            return { id: input.id, trangThai: DEMAND_VOIDED };
          },
        });
        noteAudit(c, 'eduDeNghiThu', result.data.id);
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/deNghiThu/xacNhanDaThu',
      declare('Confirm a demand was paid', 'confirmDemand'),
      describeAudit({
        resource: 'eduDeNghiThu',
        action: 'confirm',
        resolveTargets: auditedTargets,
      }),
      needs('edu.deNghiThu', 'manage'),
      apiValidator('json', ConfirmInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        const policy = policyOf(c, 'eduDeNghiThu');
        if (input.ngay !== undefined) {
          const admin = await optionalPolicy(
            c,
            'edu.thanhToanHuy',
            'void',
            'eduThanhToan',
          );
          assertReceivedDay(input.ngay, todayVn(), Boolean(admin));
        }
        await ensureCounters(database.connection().query);
        const result = await executeIdempotentMutation<{
          id: number;
          goiHocId: number;
          thanhToanId: number;
          soPhieu: string;
          chuaVaoQuy: boolean;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'deNghiThu/xacNhanDaThu',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.deNghiThu', 'manage', 'eduDeNghiThu');
            await requiredPolicy(c, 'edu.goiHoc', 'manage', 'eduGoiHoc');
            await requiredPolicy(c, 'edu.thanhToan', 'manage', 'eduThanhToan');
          },
          authorizeReplay: async (data) => {
            const seen = await database
              .repository('eduDeNghiThu')
              .withPolicy(policy)
              .findOne({ filter: { id: data.id } });
            if (!seen) throw notFound();
          },
          execute: async (transaction) => {
            const [studentPolicy, packagePolicy, paymentPolicy] =
              await Promise.all([
                requiredPolicy(c, 'edu.hocVien', 'view', 'eduHocVien'),
                requiredPolicy(c, 'edu.goiHoc', 'manage', 'eduGoiHoc'),
                requiredPolicy(c, 'edu.thanhToan', 'manage', 'eduThanhToan'),
              ]);
            const demand = await transaction
              .repository('eduDeNghiThu')
              .withPolicy(policy)
              .findOne({ filter: { id: input.id } });
            if (!demand) throw notFound();
            // The demand is taken first, guarded by its state: a second confirmation of the same demand finds it no
            // longer open and writes nothing.
            const taken = await transaction.query
              .updateTable('eduDeNghiThu')
              .set({ trangThai: DEMAND_PAID })
              .where('id', '=', input.id)
              .where('trangThai', '=', DEMAND_OPEN)
              .execute();
            if (taken.updatedCount !== 1)
              throw refused(
                'EDU_DEMAND_NOT_OPEN',
                'Only an open demand can be confirmed.',
              );
            let goiHocId =
              demand.goiHocId === null || demand.goiHocId === undefined
                ? null
                : Number(demand.goiHocId);
            if (goiHocId === null) {
              // The student's first package: sold from the price list, paid in instalments, nothing credited yet.
              const sold = await sellPackage(transaction, {
                input: {
                  hocVienId: Number(demand.hocVienId),
                  soBuoi: Number(demand.soBuoiGoi),
                  chiaDot: true,
                },
                userId,
                packagePolicy,
                studentPolicy,
                canPriceFreely: false,
              });
              goiHocId = sold.id;
            }
            const paid = await collectInstalment(transaction, {
              input: {
                goiHocId,
                soTien: Number(demand.soTien),
                hinhThuc: input.hinhThuc,
                ngay: input.ngay,
                noiDungCk: asText(demand.noiDungCk),
                xemTruoc: false,
              },
              userId,
              paymentPolicy,
              packagePolicy,
            });
            if (paid.xemTruoc) throw new Error('A preview was not asked for.');
            await transaction.query
              .updateTable('eduDeNghiThu')
              .set({ goiHocId, thanhToanId: paid.id })
              .where('id', '=', input.id)
              .execute();
            return {
              id: input.id,
              goiHocId,
              thanhToanId: paid.id,
              soPhieu: paid.soPhieu,
              chuaVaoQuy: paid.chuaVaoQuy,
            };
          },
        });
        noteAudit(c, 'eduDeNghiThu', result.data.id);
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data }, result.replayed ? 200 : 201);
      },
    );

    return new Hono().route('/', router);
  }),
];
