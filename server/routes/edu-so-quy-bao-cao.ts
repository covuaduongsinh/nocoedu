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

import { toCsv } from '../edu/csv.js';
import { cleanText } from '../edu/kien-thuc.js';
import { asText } from '../edu/names.js';
import { REASON_MAX, LEDGER_START, fundOf, monthOf } from '../edu/so-quy.js';
import { reportEntriesOf, summarizeMonth } from '../edu/so-quy-bao-cao.js';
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
 * The month lock, the monthly income and expense report and the CSV of the ledger (L2-3).
 *
 * - **Month lock** (`/soQuy/khoaThang/*`): closing and reopening a month is the right to cancel (`edu.soQuy` `void`:
 *   administrator and accountant). A closed month takes no new entry and none of its entries can be cancelled (the checks
 *   are in `edu-so-quy-thu-chi.ts` and `recordPaymentReceipt`); reopening needs a reason. Both write through
 *   `executeIdempotentMutation` and are audited.
 * - **Report** (`/soQuy/baoCao`): income and expense of one month by category and by fund, over the funds the caller sees.
 * - **CSV** (`/soQuy/xuatCsv`): the entries of one month through `toCsv` (every cell goes through `csvCell`, so a note that
 *   starts with `=` is harmless in a spreadsheet); each export writes one row of `eduXuatDuLieuNhatKy`, the file is never
 *   stored and holds no more than `MAX_EXPORT_ENTRIES` rows.
 */
export const MAX_EXPORT_ENTRIES = 5000;
const PAGE = 100;
const LEDGER_FIRST_MONTH = monthOf(LEDGER_START);

const Id = z.coerce.number().int().positive();
const Month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/u);
const LockInput = z.object({ thang: Month });
const ReopenInput = z.object({
  thang: Month,
  lyDo: z
    .string()
    .trim()
    .min(3)
    .max(REASON_MAX * 2),
});
const ReportInput = z.object({ thang: Month, quyId: Id.optional() });
const NoInput = z.object({}).passthrough();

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

const num = (value: unknown): number => Number(value);
const PATHS = [
  '/soQuy/khoaThang/danhSach',
  '/soQuy/khoaThang/khoa',
  '/soQuy/khoaThang/mo',
  '/soQuy/baoCao',
  '/soQuy/xuatCsv',
];

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of PATHS) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 8 * 1024 }),
      );
    }

    const idempotencyKey = (header: string | undefined): string => {
      if (!header)
        throw eduError(
          'INVALID_ARGUMENT',
          'EDU_IDEMPOTENCY_KEY_REQUIRED',
          'An Idempotency-Key is required.',
        );
      return header;
    };
    const checkMonth = (thang: string): void => {
      if (thang < LEDGER_FIRST_MONTH)
        throw eduError(
          'FAILED_PRECONDITION',
          'EDU_BEFORE_LEDGER_START',
          `The ledger starts on ${LEDGER_START}.`,
          'thang',
        );
    };

    /** The funds the caller sees (all of them, or one that must be among them). */
    async function visibleFunds(
      c: Parameters<typeof policyOf>[0],
      quyId: number | undefined,
    ) {
      const rows = await database
        .repository('eduQuy')
        .withPolicy(policyOf(c, 'eduQuy'))
        .findMany({
          ...(quyId === undefined ? {} : { filter: { id: quyId } }),
          sort: buildSort((s) => [s.field('id').asc()]),
          limit: 200,
        });
      if (quyId !== undefined && rows.length === 0)
        throw eduError('NOT_FOUND', 'EDU_FUND_NOT_FOUND', 'Fund not found.');
      return rows.map((row) => fundOf(row));
    }

    // --- The month lock ------------------------------------------------------------------------------------------
    router.post(
      '/soQuy/khoaThang/danhSach',
      declare('List the months that were closed', 'listClosedMonths'),
      needs('edu.soQuy', 'view'),
      apiValidator('json', NoInput),
      async (c) => {
        const rows = await database
          .connection()
          .query.selectFrom('eduKhoaThang')
          .select(['id', 'thang', 'khoaLuc', 'moLuc', 'lyDoMo'])
          .orderBy('thang', 'desc')
          .execute();
        return c.json({
          data: {
            thang: rows.map((row) => ({
              id: num(row.id),
              thang: asText(row.thang),
              daKhoa: row.moLuc === null || row.moLuc === undefined,
              lyDoMo: row.lyDoMo === null ? null : asText(row.lyDoMo),
            })),
          },
        });
      },
    );

    router.post(
      '/soQuy/khoaThang/khoa',
      declare('Close a month of the cash book', 'lockLedgerMonth'),
      describeAudit({
        resource: 'eduKhoaThang',
        action: 'lockMonth',
        resolveTargets: auditedTargets,
      }),
      needs('edu.soQuy', 'void'),
      apiValidator('json', LockInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        checkMonth(input.thang);
        const result = await executeIdempotentMutation<{
          id: number;
          thang: string;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'soQuy/khoaThang/khoa',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.soQuy', 'void', 'eduSoQuy');
          },
          authorizeReplay: () => undefined,
          execute: async (transaction) => {
            const current = await transaction.query
              .selectFrom('eduKhoaThang')
              .select(['id', 'moLuc'])
              .where('thang', '=', input.thang)
              .executeTakeFirst();
            if (!current) {
              await transaction.query
                .insertInto('eduKhoaThang')
                .values({
                  thang: input.thang,
                  khoaBoiId: userId,
                  khoaLuc: new Date(),
                })
                .execute();
            } else if (current.moLuc === null || current.moLuc === undefined) {
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_MONTH_ALREADY_LOCKED',
                'The month is already closed.',
                'thang',
              );
            } else {
              await transaction.query
                .updateTable('eduKhoaThang')
                .set({
                  khoaBoiId: userId,
                  khoaLuc: new Date(),
                  moBoiId: null,
                  moLuc: null,
                  lyDoMo: null,
                })
                .where('thang', '=', input.thang)
                .execute();
            }
            const row = await transaction.query
              .selectFrom('eduKhoaThang')
              .select('id')
              .where('thang', '=', input.thang)
              .executeTakeFirstOrThrow();
            return { id: num(row.id), thang: input.thang };
          },
        });
        noteAudit(c, 'eduKhoaThang', result.data.id);
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data }, result.replayed ? 200 : 201);
      },
    );

    router.post(
      '/soQuy/khoaThang/mo',
      declare('Reopen a closed month, with a reason', 'reopenLedgerMonth'),
      describeAudit({
        resource: 'eduKhoaThang',
        action: 'reopenMonth',
        resolveTargets: auditedTargets,
      }),
      needs('edu.soQuy', 'void'),
      apiValidator('json', ReopenInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        const reason = cleanText(input.lyDo, REASON_MAX);
        if (reason === undefined || reason.length < 3)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_REASON_REQUIRED',
            'A reason is required.',
            'lyDo',
          );
        const result = await executeIdempotentMutation<{
          id: number;
          thang: string;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'soQuy/khoaThang/mo',
          input: { thang: input.thang, lyDo: reason },
          authorize: async () => {
            await requiredPolicy(c, 'edu.soQuy', 'void', 'eduSoQuy');
          },
          authorizeReplay: () => undefined,
          execute: async (transaction) => {
            const current = await transaction.query
              .selectFrom('eduKhoaThang')
              .select(['id', 'moLuc'])
              .where('thang', '=', input.thang)
              .executeTakeFirst();
            if (
              !current ||
              (current.moLuc !== null && current.moLuc !== undefined)
            )
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_MONTH_NOT_LOCKED',
                'The month is not closed.',
                'thang',
              );
            await transaction.query
              .updateTable('eduKhoaThang')
              .set({ moBoiId: userId, moLuc: new Date(), lyDoMo: reason })
              .where('thang', '=', input.thang)
              .execute();
            return { id: num(current.id), thang: input.thang };
          },
        });
        noteAudit(c, 'eduKhoaThang', result.data.id);
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data });
      },
    );

    // --- The report ----------------------------------------------------------------------------------------------
    router.post(
      '/soQuy/baoCao',
      declare('Income and expense of one month', 'ledgerMonthReport'),
      needs('edu.soQuy', 'view'),
      apiValidator('json', ReportInput),
      async (c) => {
        const input = c.req.valid('json');
        checkMonth(input.thang);
        const funds = await visibleFunds(c, input.quyId);
        const query = database.connection().query;
        const entries = await reportEntriesOf(
          query,
          funds.map((fund) => fund.id),
          input.thang,
        );
        const locked = await query
          .selectFrom('eduKhoaThang')
          .select('moLuc')
          .where('thang', '=', input.thang)
          .executeTakeFirst();
        return c.json({
          data: {
            ...summarizeMonth(funds, entries, input.thang),
            daKhoa:
              locked !== undefined &&
              (locked.moLuc === null || locked.moLuc === undefined),
          },
        });
      },
    );

    // --- The CSV -------------------------------------------------------------------------------------------------
    router.post(
      '/soQuy/xuatCsv',
      declare('Export the entries of one month as CSV', 'exportLedgerCsv'),
      needs('edu.soQuy', 'view'),
      apiValidator('json', ReportInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        checkMonth(input.thang);
        const funds = await visibleFunds(c, input.quyId);
        const names = new Map(funds.map((fund) => [fund.id, fund.ten]));
        const repository = database
          .repository('eduSoQuy')
          .withPolicy(policyOf(c, 'eduSoQuy'));
        const filter = buildFilter((f) =>
          f.and([
            f.string('thang').eq(input.thang),
            ...(input.quyId === undefined
              ? []
              : [f.number('quyId').eq(input.quyId)]),
          ]),
        );
        const entries: Record<string, unknown>[] = [];
        for (let offset = 0; ; offset += PAGE) {
          const page = await repository.findMany({
            filter,
            sort: buildSort((s) => [
              s.field('ngay').asc(),
              s.field('id').asc(),
            ]),
            limit: PAGE,
            offset,
          });
          entries.push(...page);
          if (page.length < PAGE) break;
          if (entries.length > MAX_EXPORT_ENTRIES)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_EXPORT_TOO_LARGE',
              'Too many entries for one file: choose one fund.',
            );
        }
        const branchNames = new Map(
          (
            await database
              .connection()
              .query.selectFrom('eduCoSo')
              .select(['id', 'ten'])
              .execute()
          ).map((row) => [num(row.id), asText(row.ten)]),
        );
        // Only an expense is "for" a branch; with none chosen it is for the club as a whole.
        const costBranch = (entry: Record<string, unknown>): string =>
          asText(entry.loai) !== 'chi'
            ? ''
            : entry.coSoChiuChiId === null
              ? 'Chung CLB'
              : (branchNames.get(num(entry.coSoChiuChiId)) ?? '');
        const rows = entries.map((entry) => [
          asText(entry.soChungTu),
          asText(entry.ngay),
          asText(entry.loai),
          names.get(num(entry.quyId)) ?? '',
          entry.quyDenId === null ? '' : (names.get(num(entry.quyDenId)) ?? ''),
          asText(entry.danhMuc),
          num(entry.soTien),
          asText(entry.trangThai),
          entry.lyDoHuy === null ? '' : asText(entry.lyDoHuy),
          entry.ghiChu === null ? '' : asText(entry.ghiChu),
          costBranch(entry),
        ]);
        await database
          .connection()
          .query.insertInto('eduXuatDuLieuNhatKy')
          .values({
            userId,
            loai: 'so_quy_csv',
            boLoc: { thang: input.thang, quyId: input.quyId ?? null },
            soDong: rows.length,
            createdAt: new Date(),
          })
          .execute();
        return new Response(
          toCsv(
            [
              'so_chung_tu',
              'ngay',
              'loai',
              'quy',
              'quy_nhan',
              'danh_muc',
              'so_tien',
              'trang_thai',
              'ly_do_huy',
              'ghi_chu',
              'co_so_chiu_chi',
            ],
            rows,
          ),
          {
            headers: {
              'content-type': 'text/csv; charset=utf-8',
              'content-disposition': `attachment; filename="so-quy-${input.thang}.csv"`,
              'cache-control': 'no-store',
            },
          },
        );
      },
    );

    return new Hono().route('/', router);
  }),
];
