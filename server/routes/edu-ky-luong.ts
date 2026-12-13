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
  bonusStepsOf,
  closedPeriodOf,
  linesToFreeze,
  lockPeriod,
  assertPeriodOpen,
  EXTRA_KINDS,
  MAX_EXTRA_AMOUNT,
  MONTH_PATTERN,
  WORK_START_MONTH,
  workOfMonth,
} from '../edu/cham-cong.js';
import { checkBeforeClosing, SKIP_REASON_MIN } from '../edu/kiem-khoa-ky.js';
import { asText } from '../edu/names.js';
import { withExplanations } from '../edu/phieu-luong.js';
import {
  balanceOf,
  cancelPayoutEntry,
  ensureCounters,
  insertEntry,
  isMonthLocked,
  LEDGER_START,
  lockFund,
  monthOf,
  ReceiptRefusal,
  SOURCE_PAYOUT,
} from '../edu/so-quy.js';
import { todayVn } from '../edu/so-du.js';
import {
  advanceList,
  deductedFrom,
  deductionsFor,
  lockCoach,
  openAdvances,
  owedByCoach,
} from '../edu/ung-luong.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  policyOf,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * Pay periods, the headcount bonus and the payout of the coaches (L5-2 of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * - `/kyLuong/xem {thang}` is the pay of a month: the work, the bonus table in force, who was paid (`edu.luong` `view`).
 * - `/kyLuong/bac/dat {tuThang, bac}` sets the bonus table from a month on (`edu.luong` `manage`); it only applies to months
 *   that are not closed, so closing a month never has to be worked out again.
 * - `/kyLuong/kiemTra {thang}` lists what stands in the way of closing the month (`edu.luong` `view`).
 * - `/kyLuong/khoa {thang, lyDoBoQua?}` closes the month (`edu.luong` `finalize`: the administrator alone): the lines of
 *   the month are frozen and the work, the attendance and who taught its sessions can no longer change. The checks of
 *   `../edu/kiem-khoa-ky.ts` run again inside the transaction; only a missing profile or assistant rate may be skipped,
 *   with a reason that is kept.
 * - `/kyLuong/moLai {thang, lyDo}` reopens a closed month (`finalize`), only while nobody is paid for it: the frozen
 *   lines go, the manual rows stay, and closing it again works everything out anew.
 * - `/kyLuong/chi {thang, userId, quyId, ngay}` pays one coach of a closed month from a fund, as a `luong` payment entry of
 *   the cash book made in the same transaction, with the next voucher number; the fund must hold enough (`edu.soQuy`
 *   `manage` and `edu.luong` `view`: the accountant).
 * - `/kyLuong/huyChi {chiLuongId, lyDo}` cancels a payout and its cash-book entry (`edu.luong` `finalize`: the
 *   administrator alone), refused when the month of the entry is closed. The coach can then be paid again.
 * - `/kyLuong/khoanThem {thang, userId, loai, soTien, ghiChu?}` adds pay for work outside lessons (V-24: commentary,
 *   refereeing, or other with a note) to a month that is not closed (`edu.luong` `manage`: the administrator);
 *   `/kyLuong/khoanThem/huy {id}` undoes one with a row of the opposite sign, once.
 * - `/kyLuong/ung {userId, quyId, ngay, soTien, ghiChu?}` hands a coach money ahead of their pay (V-24), as an entry of
 *   the cash book (`edu.soQuy` `manage` and `edu.luong` `view`). The next `/kyLuong/chi` takes it out of the pay, down
 *   to zero; what is left over waits for the one after. `/kyLuong/huyUng {id, lyDo}` (`finalize`) cancels an advance
 *   nothing was taken from yet. Both are in `./edu-ung-luong.ts`.
 * - `/kyLuong/xuatCsv {thang}` is the month as a CSV text for the accounting export (`edu.luong` `view`).
 * All the writes need an `Idempotency-Key`.
 */
const Month = z
  .string()
  .regex(MONTH_PATTERN)
  .refine((value) => value >= WORK_START_MONTH, {
    message: `The pay periods start from ${WORK_START_MONTH}.`,
  });
const ViewMonth = z.string().regex(MONTH_PATTERN);

const MAX_STEPS = 10;
const MAX_BONUS = 10_000_000;

const BonusInput = z.object({
  tuThang: Month,
  bac: z
    .array(
      z.object({
        tuHocVien: z.number().int().min(1).max(200),
        tienMotBuoi: z.number().int().min(1).max(MAX_BONUS),
      }),
    )
    .min(1)
    .max(MAX_STEPS)
    .refine(
      (steps) =>
        new Set(steps.map((step) => step.tuHocVien)).size === steps.length,
      { message: 'Each step starts from a different number of students.' },
    ),
});

const PayInput = z.object({
  thang: Month,
  userId: z.string().min(1).max(64),
  quyId: z.coerce.number().int().positive(),
  ngay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u),
});

const CancelPayoutInput = z.object({
  chiLuongId: z.coerce.number().int().positive(),
  lyDo: z.string().trim().min(3).max(500),
});

const ExtraInput = z.object({
  thang: Month,
  userId: z.string().min(1).max(64),
  loai: z.enum(EXTRA_KINDS),
  soTien: z.number().int().min(1).max(MAX_EXTRA_AMOUNT),
  ghiChu: z.string().trim().max(500).optional(),
});

const UndoExtraInput = z.object({ id: z.coerce.number().int().positive() });

const CloseInput = z.object({
  thang: Month,
  lyDoBoQua: z.string().trim().max(500).optional(),
});

const ReopenInput = z.object({
  thang: Month,
  lyDo: z.string().trim().min(3).max(500),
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

const isDuplicate = (error: unknown, name: string): boolean =>
  error instanceof Error &&
  new RegExp(`${name}|UNIQUE constraint failed|duplicate key`, 'iu').test(
    error.message,
  );

/** One CSV cell: quoted when needed, and a text that would be read as a formula is made plain text. */
const cell = (value: string | number): string => {
  const raw = String(value);
  const safe = /^[=+\-@\t\r]/u.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/u.test(safe) ? `"${safe.replace(/"/gu, '""')}"` : safe;
};

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use(
      '/kyLuong/*',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 4 * 1024 }),
    );

    const idempotencyKey = (header: string | undefined): string => {
      if (!header)
        throw eduError(
          'INVALID_ARGUMENT',
          'EDU_IDEMPOTENCY_KEY_REQUIRED',
          'An Idempotency-Key is required.',
        );
      return header;
    };

    /** Who was paid for a month, with the voucher of the payment. Cancelled payouts do not count. */
    const payoutsOf = async (thang: string) => {
      const q = database.connection().query;
      const period = await closedPeriodOf(q, thang);
      if (!period) return [];
      const rows = await q
        .selectFrom('eduChiLuong')
        .select(['id', 'userId', 'soTien', 'soQuyId', 'ngay'])
        .where('kyLuongId', '=', period.id)
        .where('trangThai', '=', 'hieu_luc')
        .orderBy('id')
        .execute();
      const entries = rows.length
        ? await q
            .selectFrom('eduSoQuy')
            .select(['id', 'soChungTu'])
            .where(
              'id',
              'in',
              rows.map((row) => Number(row.soQuyId)),
            )
            .execute()
        : [];
      const voucher = new Map(
        entries.map((entry) => [Number(entry.id), asText(entry.soChungTu)]),
      );
      const deducted = await deductedFrom(
        q,
        rows.map((row) => Number(row.id)),
      );
      return rows.map((row) => ({
        id: Number(row.id),
        userId: asText(row.userId),
        soTien: Number(row.soTien),
        truUng: deducted.get(Number(row.id)) ?? 0,
        ngay: asText(row.ngay),
        soChungTu: voucher.get(Number(row.soQuyId)) ?? '',
      }));
    };

    router.post(
      '/kyLuong/xem',
      declare('Pay of the coaches for a month', 'payPeriod'),
      needs('edu.luong', 'view'),
      apiValidator('json', z.object({ thang: ViewMonth })),
      async (c) => {
        const { thang } = c.req.valid('json');
        const q = database.connection().query;
        const work = await workOfMonth(q, thang);
        const period = await closedPeriodOf(q, thang);
        const closedRow = period
          ? await q
              .selectFrom('eduKyLuong')
              .select(['khoaLuc'])
              .where('id', '=', period.id)
              .executeTakeFirst()
          : undefined;
        return c.json({
          data: {
            ...work,
            // Each line with its sentence and money breakdown (E-08).
            rows: await withExplanations(q, work),
            batDauTu: WORK_START_MONTH,
            khoaLuc: closedRow
              ? closedRow.khoaLuc instanceof Date
                ? closedRow.khoaLuc.toISOString()
                : asText(closedRow.khoaLuc)
              : null,
            bacDangDung: await bonusStepsOf(q, thang),
            daChi: await payoutsOf(thang),
            ung: await advanceList(q),
            conUng: owedByCoach(await openAdvances(q)),
          },
        });
      },
    );

    router.post(
      '/kyLuong/bac/dat',
      declare('Set the headcount bonus table from a month', 'setBonusTable'),
      describeAudit({
        resource: 'eduBacThuong',
        action: 'set',
        resolveTargets: auditedTargets,
      }),
      needs('edu.luong', 'manage'),
      apiValidator('json', BonusInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        const result = await executeIdempotentMutation<{
          tuThang: string;
          soBac: number;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'kyLuong/bac/dat',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          authorizeReplay: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          execute: async (transaction) => {
            // The table of a closed month is never changed: a new table starts after the last closed month.
            const last = await transaction.query
              .selectFrom('eduKyLuong')
              .select('thang')
              .where('moLuc', 'is', null)
              .orderBy('thang', 'desc')
              .limit(1)
              .executeTakeFirst();
            if (last && input.tuThang <= asText(last.thang))
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_TIER_PERIOD_CLOSED',
                'The bonus table applies only to months that are not closed.',
                'tuThang',
              );
            await transaction.query
              .deleteFrom('eduBacThuong')
              .where('tuThang', '=', input.tuThang)
              .execute();
            for (const step of input.bac)
              await transaction.query
                .insertInto('eduBacThuong')
                .values({
                  tuThang: input.tuThang,
                  tuHocVien: step.tuHocVien,
                  tienMotBuoi: step.tienMotBuoi,
                  nguoiGhiId: userId,
                  createdAt: new Date(),
                })
                .execute();
            return { tuThang: input.tuThang, soBac: input.bac.length };
          },
        });
        const first = await database
          .connection()
          .query.selectFrom('eduBacThuong')
          .select('id')
          .where('tuThang', '=', input.tuThang)
          .executeTakeFirst();
        if (first) noteAudit(c, 'eduBacThuong', Number(first.id));
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/kyLuong/kiemTra',
      declare('What stands in the way of closing a month', 'checkPayPeriod'),
      needs('edu.luong', 'view'),
      apiValidator('json', z.object({ thang: Month })),
      async (c) => {
        const { thang } = c.req.valid('json');
        return c.json({
          data: await checkBeforeClosing(
            database.connection().query,
            thang,
            todayVn(),
          ),
        });
      },
    );

    router.post(
      '/kyLuong/khoa',
      declare('Close the pay period of a month', 'closePayPeriod'),
      describeAudit({
        resource: 'eduKyLuong',
        action: 'close',
        resolveTargets: auditedTargets,
      }),
      needs('edu.luong', 'finalize'),
      apiValidator('json', CloseInput),
      async (c) => {
        const { thang, lyDoBoQua } = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        const alreadyClosed = () =>
          eduError(
            'FAILED_PRECONDITION',
            'EDU_PAY_PERIOD_ALREADY_CLOSED',
            'This pay period is already closed.',
          );
        const result = await executeIdempotentMutation<{
          id: number;
          thang: string;
          tongTien: number;
          soDong: number;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'kyLuong/khoa',
          input: { thang, lyDoBoQua: lyDoBoQua ?? null },
          authorize: async () => {
            await requiredPolicy(c, 'edu.luong', 'finalize', 'eduChamCong');
          },
          authorizeReplay: async () => {
            await requiredPolicy(c, 'edu.luong', 'finalize', 'eduChamCong');
          },
          execute: async (transaction) => {
            await lockPeriod(transaction.query, thang);
            if (await closedPeriodOf(transaction.query, thang))
              throw alreadyClosed();
            const check = await checkBeforeClosing(
              transaction.query,
              thang,
              todayVn(),
            );
            if (check.chuaHetThang)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_PERIOD_NOT_ENDED',
                'The month has not ended yet.',
                'thang',
              );
            if (check.chuaDiemDanh.length)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_PERIOD_HAS_UNMARKED',
                'Some sessions of the month were not taken, postponed or cancelled.',
              );
            if (check.thieuHlv.length)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_PERIOD_HAS_NO_COACH',
                'Some sessions of the month have no coach.',
              );
            const skips =
              check.thieuHoSo.length + check.thieuMucTroGiang.length > 0;
            if (skips && (lyDoBoQua?.length ?? 0) < SKIP_REASON_MIN)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_PERIOD_SKIP_REASON',
                `Say why the missing rates are skipped, in at least ${SKIP_REASON_MIN} characters.`,
                'lyDoBoQua',
              );
            const lines = await linesToFreeze(transaction.query, thang);
            const closing = {
              tongTien: 0,
              khoaBoiId: userId,
              khoaLuc: new Date(),
              lyDoBoQua: skips ? lyDoBoQua : null,
            };
            // A reopened month is closed again on its own row, so its cancelled payouts stay with it.
            const reopened = await transaction.query
              .selectFrom('eduKyLuong')
              .select('id')
              .where('thang', '=', thang)
              .executeTakeFirst();
            if (reopened)
              await transaction.query
                .updateTable('eduKyLuong')
                .set({ ...closing, moLuc: null })
                .where('thang', '=', thang)
                .execute();
            else
              try {
                await transaction.query
                  .insertInto('eduKyLuong')
                  .values({ thang, ...closing })
                  .execute();
              } catch (error) {
                if (isDuplicate(error, 'uq_edu_ky_luong_thang'))
                  throw alreadyClosed();
                throw error;
              }
            for (const line of lines)
              await transaction.query
                .insertInto('eduChamCong')
                .values({
                  thang,
                  userId: line.userId,
                  buoiHocId: line.buoiHocId,
                  soBuoi: 1,
                  vaiTro: line.vaiTro,
                  donGia: line.donGia,
                  // The tier of the rate (E-06) is frozen with it, so a later class or session rate moves nothing.
                  bac: line.bac,
                  // A substitute paid the main coach's class rate (E-06 PR2) keeps that mark, frozen with the rate.
                  dayThay: line.dayThay === true ? true : null,
                  nguon: 'tu_dong',
                  soCoMat: line.soCoMat,
                  thuong: line.thuong,
                  nguoiGhiId: userId,
                  createdAt: new Date(),
                })
                .execute();
            // The month is closed now, so this reads the frozen lines: the total is what will be paid, whatever happens later.
            const frozen = await workOfMonth(transaction.query, thang);
            await transaction.query
              .updateTable('eduKyLuong')
              .set({ tongTien: frozen.tong })
              .where('thang', '=', thang)
              .execute();
            const row = await transaction.query
              .selectFrom('eduKyLuong')
              .select('id')
              .where('thang', '=', thang)
              .executeTakeFirstOrThrow();
            return {
              id: Number(row.id),
              thang,
              tongTien: frozen.tong,
              soDong: lines.length,
            };
          },
        });
        noteAudit(c, 'eduKyLuong', result.data.id);
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/kyLuong/moLai',
      declare('Reopen a closed pay period', 'reopenPayPeriod'),
      describeAudit({
        resource: 'eduKyLuong',
        action: 'reopen',
        resolveTargets: auditedTargets,
      }),
      needs('edu.luong', 'finalize'),
      apiValidator('json', ReopenInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        const result = await executeIdempotentMutation<{ id: number }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'kyLuong/moLai',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.luong', 'finalize', 'eduChamCong');
          },
          authorizeReplay: async () => {
            await requiredPolicy(c, 'edu.luong', 'finalize', 'eduChamCong');
          },
          execute: async (transaction) => {
            await lockPeriod(transaction.query, input.thang);
            const period = await closedPeriodOf(transaction.query, input.thang);
            if (!period)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_PAY_PERIOD_NOT_CLOSED',
                'This pay period is not closed.',
                'thang',
              );
            const paid = await transaction.query
              .selectFrom('eduChiLuong')
              .select('id')
              .where('kyLuongId', '=', period.id)
              .where('trangThai', '=', 'hieu_luc')
              .executeTakeFirst();
            if (paid)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_PERIOD_HAS_PAYOUTS',
                'Cancel the payments of this period before reopening it.',
              );
            // Only the lines made by closing go: the manual rows were typed in and stay.
            await transaction.query
              .deleteFrom('eduChamCong')
              .where('thang', '=', input.thang)
              .where('nguon', '=', 'tu_dong')
              .execute();
            await transaction.query
              .updateTable('eduKyLuong')
              .set({
                moLuc: new Date(),
                moBoiId: userId,
                lyDoMo: input.lyDo,
              })
              .where('id', '=', period.id)
              .execute();
            return { id: period.id };
          },
        });
        noteAudit(c, 'eduKyLuong', result.data.id);
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/kyLuong/chi',
      declare('Pay a coach of a closed period from a fund', 'payCoach'),
      describeAudit({
        resource: 'eduChiLuong',
        action: 'pay',
        resolveTargets: auditedTargets,
      }),
      needs('edu.soQuy', 'manage'),
      apiValidator('json', PayInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        if (input.ngay < LEDGER_START)
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_BEFORE_LEDGER_START',
            `The ledger starts on ${LEDGER_START}.`,
            'ngay',
          );
        const fundPolicy = policyOf(c, 'eduQuy');
        const connection = database.connection();
        await ensureCounters(connection.query);
        const result = await executeIdempotentMutation<{
          id: number;
          soChungTu: string;
          soTien: number;
          truUng: number;
          soDuSau: number;
        }>({
          connection,
          key,
          principal: userId,
          operation: 'kyLuong/chi',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.soQuy', 'manage', 'eduSoQuy');
            await requiredPolicy(c, 'edu.luong', 'view', 'eduChamCong');
          },
          authorizeReplay: async () => {
            await requiredPolicy(c, 'edu.soQuy', 'manage', 'eduSoQuy');
            await requiredPolicy(c, 'edu.luong', 'view', 'eduChamCong');
          },
          execute: async (transaction) => {
            await lockPeriod(transaction.query, input.thang);
            const period = await closedPeriodOf(transaction.query, input.thang);
            if (!period)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_PAY_PERIOD_NOT_CLOSED',
                'Close the pay period before paying it.',
                'thang',
              );
            const seen = await transaction
              .repository('eduQuy')
              .withPolicy(fundPolicy)
              .findOne({ filter: { id: input.quyId } });
            const fund = seen
              ? await lockFund(transaction.query, input.quyId)
              : undefined;
            if (!fund)
              throw eduError(
                'NOT_FOUND',
                'EDU_FUND_NOT_FOUND',
                'Fund not found.',
                'quyId',
              );
            if (fund.trangThai !== 'hoat_dong')
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_FUND_CLOSED',
                'The fund is closed.',
                'quyId',
              );
            if (input.ngay < fund.ngayBatDau)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_BEFORE_FUND_START',
                'The entry is dated before the fund started.',
                'ngay',
              );
            if (await isMonthLocked(transaction.query, monthOf(input.ngay)))
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_MONTH_LOCKED',
                'The month is closed.',
                'ngay',
              );
            await lockCoach(transaction.query, input.userId);
            // One payout in force per coach per period. Two requests that both pass here ask for the same `lanChi`,
            // and the unique key lets only one of them in.
            const earlier = await transaction.query
              .selectFrom('eduChiLuong')
              .select(['lanChi', 'trangThai'])
              .where('kyLuongId', '=', period.id)
              .where('userId', '=', input.userId)
              .execute();
            if (earlier.some((row) => asText(row.trangThai) === 'hieu_luc'))
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_ALREADY_PAID',
                'This coach was already paid for this period.',
              );
            const work = await workOfMonth(
              transaction.query,
              input.thang,
              input.userId,
            );
            const row = work.rows[0];
            if (!row)
              throw eduError(
                'NOT_FOUND',
                'EDU_COACH_NOT_FOUND',
                'The coach has no profile.',
                'userId',
              );
            if (row.tong <= 0)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_NOTHING_TO_PAY',
                'There is nothing to pay this coach for this period.',
              );
            // Advances given up to that day come out first; what is left of them waits for the next payout.
            const deductions = deductionsFor(
              await openAdvances(transaction.query, {
                userId: input.userId,
                until: input.ngay,
              }),
              row.tong,
            );
            const truUng = deductions.reduce(
              (sum, item) => sum + item.soTien,
              0,
            );
            const net = row.tong - truUng;
            const balance = await balanceOf(transaction.query, fund);
            if (net > balance)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_INSUFFICIENT_FUND',
                'The fund does not hold that much.',
                'quyId',
              );
            const lanChi =
              Math.max(0, ...earlier.map((row) => Number(row.lanChi))) + 1;
            // The entry comes first because the payout points to it, and it gets its source once the payout has an id.
            // When the advances cover the whole pay no money moves, so there is no entry (`soQuyId` 0).
            const entry =
              net > 0
                ? await insertEntry(transaction.query, {
                    quyId: fund.id,
                    coSoId: fund.coSoId,
                    loai: 'chi',
                    danhMuc: 'luong',
                    soTien: net,
                    ngay: input.ngay,
                    ghiChu: `Lương ${input.thang} - ${row.ten}`.slice(0, 255),
                    nguoiTaoId: userId,
                  })
                : { id: 0, soChungTu: '' };
            try {
              await transaction.query
                .insertInto('eduChiLuong')
                .values({
                  kyLuongId: period.id,
                  userId: input.userId,
                  soTien: net,
                  quyId: fund.id,
                  soQuyId: entry.id,
                  ngay: input.ngay,
                  nguoiChiId: userId,
                  createdAt: new Date(),
                  lanChi,
                })
                .execute();
            } catch (error) {
              if (isDuplicate(error, 'uq_edu_chi_luong_ky_user_lan'))
                throw eduError(
                  'FAILED_PRECONDITION',
                  'EDU_ALREADY_PAID',
                  'This coach was already paid for this period.',
                );
              throw error;
            }
            const payout = await transaction.query
              .selectFrom('eduChiLuong')
              .select('id')
              .where('kyLuongId', '=', period.id)
              .where('userId', '=', input.userId)
              .where('lanChi', '=', lanChi)
              .executeTakeFirstOrThrow();
            for (const item of deductions)
              await transaction.query
                .insertInto('eduTruUng')
                .values({
                  ...item,
                  chiLuongId: Number(payout.id),
                  createdAt: new Date(),
                })
                .execute();
            if (entry.id)
              await transaction.query
                .updateTable('eduSoQuy')
                .set({ nguon: SOURCE_PAYOUT, nguonId: Number(payout.id) })
                .where('id', '=', entry.id)
                .execute();
            return {
              id: entry.id,
              soChungTu: entry.soChungTu,
              soTien: net,
              truUng,
              soDuSau: balance - net,
            };
          },
        });
        if (result.data.id) noteAudit(c, 'eduSoQuy', result.data.id);
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data }, result.replayed ? 200 : 201);
      },
    );

    router.post(
      '/kyLuong/huyChi',
      declare('Cancel the payout of a coach', 'cancelCoachPayout'),
      describeAudit({
        resource: 'eduChiLuong',
        action: 'cancel',
        resolveTargets: auditedTargets,
      }),
      needs('edu.luong', 'finalize'),
      apiValidator('json', CancelPayoutInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        const result = await executeIdempotentMutation<{ id: number }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'kyLuong/huyChi',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.luong', 'finalize', 'eduChamCong');
          },
          authorizeReplay: async () => {
            await requiredPolicy(c, 'edu.luong', 'finalize', 'eduChamCong');
          },
          execute: async (transaction) => {
            const find = () =>
              transaction.query
                .selectFrom('eduChiLuong')
                .select(['quyId', 'soQuyId', 'trangThai'])
                .where('id', '=', input.chiLuongId)
                .executeTakeFirst();
            const seen = await find();
            if (!seen)
              throw eduError(
                'NOT_FOUND',
                'EDU_PAYOUT_NOT_FOUND',
                'Payment not found.',
                'chiLuongId',
              );
            // The fund lock first, then read again: two cancellations of one payout run one after the other.
            await lockFund(transaction.query, Number(seen.quyId));
            const payout = await find();
            if (asText(payout?.trangThai) !== 'hieu_luc')
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_PAYOUT_ALREADY_CANCELLED',
                'The payment is already cancelled.',
              );
            try {
              await cancelPayoutEntry(
                transaction.query,
                Number(seen.soQuyId),
                input.lyDo,
                userId,
              );
            } catch (error) {
              if (error instanceof ReceiptRefusal)
                throw eduError(
                  'FAILED_PRECONDITION',
                  'EDU_MONTH_LOCKED',
                  'The month is closed.',
                );
              throw error;
            }
            await transaction.query
              .updateTable('eduChiLuong')
              .set({
                trangThai: 'da_huy',
                lyDoHuy: input.lyDo,
                huyBoiId: userId,
                huyLuc: new Date(),
              })
              .where('id', '=', input.chiLuongId)
              .execute();
            return { id: input.chiLuongId };
          },
        });
        noteAudit(c, 'eduChiLuong', result.data.id);
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/kyLuong/khoanThem',
      declare('Add pay for work outside lessons', 'addExtraPay'),
      describeAudit({
        resource: 'eduKhoanLuong',
        action: 'add',
        // The note is free text about a person: it is kept on the row, never in the audit trail.
        redact: { fields: ['ghiChu'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.luong', 'manage'),
      apiValidator('json', ExtraInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        if (input.loai === 'khac' && !input.ghiChu)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_NOTE_REQUIRED',
            'Say what the amount is for.',
            'ghiChu',
          );
        const result = await executeIdempotentMutation<{ id: number }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'kyLuong/khoanThem',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          authorizeReplay: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          execute: async (transaction) => {
            await lockPeriod(transaction.query, input.thang);
            await assertPeriodOpen(transaction.query, input.thang);
            const profile = await transaction.query
              .selectFrom('eduHoSoGv')
              .select('id')
              .where('userId', '=', input.userId)
              .executeTakeFirst();
            if (!profile)
              throw eduError(
                'NOT_FOUND',
                'EDU_COACH_NOT_FOUND',
                'The coach has no profile.',
                'userId',
              );
            await transaction.query
              .insertInto('eduKhoanLuong')
              .values({
                thang: input.thang,
                userId: input.userId,
                loai: input.loai,
                soTien: input.soTien,
                ghiChu: input.ghiChu || null,
                nguoiGhiId: userId,
                createdAt: new Date(),
              })
              .execute();
            const row = await transaction.query
              .selectFrom('eduKhoanLuong')
              .select('id')
              .where('nguoiGhiId', '=', userId)
              .orderBy('id', 'desc')
              .limit(1)
              .executeTakeFirstOrThrow();
            return { id: Number(row.id) };
          },
        });
        noteAudit(c, 'eduKhoanLuong', result.data.id);
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/kyLuong/khoanThem/huy',
      declare('Undo an amount added outside lessons', 'undoExtraPay'),
      describeAudit({
        resource: 'eduKhoanLuong',
        action: 'undo',
        resolveTargets: auditedTargets,
      }),
      needs('edu.luong', 'manage'),
      apiValidator('json', UndoExtraInput),
      async (c) => {
        const { id } = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        const alreadyReversed = () =>
          eduError(
            'FAILED_PRECONDITION',
            'EDU_ALREADY_REVERSED',
            'This row was already reversed.',
          );
        const result = await executeIdempotentMutation<{ id: number }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'kyLuong/khoanThem/huy',
          input: { id },
          authorize: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          authorizeReplay: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          execute: async (transaction) => {
            const row = await transaction.query
              .selectFrom('eduKhoanLuong')
              .selectAll()
              .where('id', '=', id)
              .executeTakeFirst();
            if (!row || row.daoNguocId != null)
              throw eduError(
                'NOT_FOUND',
                'EDU_EXTRA_NOT_FOUND',
                'The amount was not found.',
                'id',
              );
            const thang = asText(row.thang);
            await lockPeriod(transaction.query, thang);
            await assertPeriodOpen(transaction.query, thang);
            try {
              await transaction.query
                .insertInto('eduKhoanLuong')
                .values({
                  thang,
                  userId: asText(row.userId),
                  loai: asText(row.loai),
                  soTien: -Number(row.soTien),
                  daoNguocId: id,
                  nguoiGhiId: userId,
                  createdAt: new Date(),
                })
                .execute();
            } catch (error) {
              if (isDuplicate(error, 'uq_edu_khoan_luong_dao_nguoc'))
                throw alreadyReversed();
              throw error;
            }
            return { id };
          },
        });
        noteAudit(c, 'eduKhoanLuong', result.data.id);
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/kyLuong/xuatCsv',
      declare('The pay of a month as a CSV text', 'payPeriodCsv'),
      needs('edu.luong', 'view'),
      apiValidator('json', z.object({ thang: ViewMonth })),
      async (c) => {
        const { thang } = c.req.valid('json');
        const q = database.connection().query;
        const work = await workOfMonth(q, thang);
        const paid = new Map(
          (await payoutsOf(thang)).map((row) => [row.userId, row]),
        );
        const header = [
          'userId',
          'ten',
          'soBuoiChinh',
          'soBuoiTroGiang',
          'soBuoiChinhTay',
          'tienBuoi',
          'tienChinhTay',
          'thuong',
          'khoanThem',
          'tong',
          'daChi',
          'truUng',
          'soChungTu',
        ];
        const lines = work.rows.map((row) =>
          [
            row.userId,
            row.ten,
            row.soBuoiChinh,
            row.soBuoiTroGiang,
            row.chinhTayChinh + row.chinhTayTroGiang,
            row.tienChinh + row.tienTroGiang,
            row.tienChinhTay,
            row.thuong,
            row.khoanThem,
            row.tong,
            paid.has(row.userId) ? 'co' : 'khong',
            paid.get(row.userId)?.truUng ?? 0,
            paid.get(row.userId)?.soChungTu ?? '',
          ]
            .map(cell)
            .join(','),
        );
        return c.json({
          data: {
            tenTep: `luong-${thang}.csv`,
            daKhoa: work.daKhoa,
            csv: [header.join(','), ...lines].join('\r\n') + '\r\n',
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
