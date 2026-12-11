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

import { cleanText } from '../edu/kien-thuc.js';
import {
  CATEGORIES,
  ENTRY_KINDS,
  FUND_KINDS,
  LEDGER_START,
  MAX_AMOUNT,
  balancesOf,
  ensureCounters,
  fundOf,
  paymentsWithoutReceipt,
  bookSalesWithoutReceipt,
  recordBookSaleReceipt,
  recordPaymentReceipt,
} from '../edu/so-quy.js';
import { asText } from '../edu/names.js';
import {
  currentUserId,
  eduError,
  needs,
  policyOf,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * The cash book (L2-1): the funds, the ledger, and the backfill of receipts for payments that were recorded before a
 * fund existed or by the Lark import.
 *
 * Every route has `auth.required()` and a composite-action check on its own paths (`edu.soQuy` `view` or `manage`). The
 * funds and entries are read through the caller's policy (a branch manager sees the funds of their branches). Money is
 * written only here and in `../edu/so-quy.ts`, in one transaction with the counter of the voucher number; a write is
 * guarded by `executeIdempotentMutation`, so a retry with the same `Idempotency-Key` replays the first answer.
 */
const Id = z.coerce.number().int().positive();
const Day = z.iso.date();

const FundInput = z.object({
  ten: z.string().max(240),
  loai: z.enum(FUND_KINDS),
  coSoId: Id.nullable().default(null),
  soDuDau: z
    .number()
    .int()
    .min(0)
    .max(MAX_AMOUNT * 10),
  ngayBatDau: Day,
});
const EntryListInput = z.object({
  quyId: Id.optional(),
  thang: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/u)
    .optional(),
  loai: z.enum(ENTRY_KINDS).optional(),
  danhMuc: z.string().max(32).optional(),
  trangThai: z.enum(['da_ghi', 'da_huy']).optional(),
  trang: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
const BackfillInput = z.object({
  chiXem: z.boolean().default(true),
  gioiHan: z.number().int().min(1).max(500).default(200),
});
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
  '/soQuy/quy/danhSach',
  '/soQuy/quy/taoMoi',
  '/soQuy/danhSach',
  '/soQuy/nhapBu',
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
        bodyLimit({ maxSize: 64 * 1024 }),
      );
    }

    // --- The funds -----------------------------------------------------------------------------------------------
    router.post(
      '/soQuy/quy/danhSach',
      declare(
        'List the funds the caller may see, with their balances',
        'listFunds',
      ),
      needs('edu.soQuy', 'view'),
      apiValidator('json', NoInput),
      async (c) => {
        const rows = await database
          .repository('eduQuy')
          .withPolicy(policyOf(c, 'eduQuy'))
          .findMany({
            sort: buildSort((s) => [s.field('id').asc()]),
            limit: 200,
          });
        const funds = rows.map((row) => fundOf(row as Record<string, unknown>));
        const balances = await balancesOf(database.connection().query, funds);
        return c.json({
          data: {
            ngayBatDauSo: LEDGER_START,
            quy: funds.map((fund) => ({
              ...fund,
              soDu: balances.get(fund.id) ?? fund.soDuDau,
            })),
          },
        });
      },
    );

    router.post(
      '/soQuy/quy/taoMoi',
      declare('Open a fund with its opening balance', 'createFund'),
      needs('edu.soQuy', 'manage'),
      apiValidator('json', FundInput),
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
        const ten = cleanText(input.ten, 120);
        if (ten === undefined)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_NAME_INVALID',
            'The name is not valid.',
            'ten',
          );
        if (input.ngayBatDau < LEDGER_START)
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_BEFORE_LEDGER_START',
            `The ledger starts on ${LEDGER_START}.`,
            'ngayBatDau',
          );
        // A cash fund belongs to one branch; only a bank account or a wallet may be shared by all branches.
        if (input.loai === 'tien_mat' && input.coSoId === null)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_CASH_FUND_NEEDS_BRANCH',
            'A cash fund belongs to a branch.',
            'coSoId',
          );
        const policy = policyOf(c, 'eduQuy');
        const connection = database.connection();
        const result = await executeIdempotentMutation({
          connection,
          key,
          principal: userId,
          operation: 'soQuy/quy/taoMoi',
          input: { ...input, ten },
          authorize: async () => {
            await requiredPolicy(c, 'edu.soQuy', 'manage', 'eduQuy');
          },
          authorizeReplay: () => undefined,
          execute: async (transaction) => {
            if (input.coSoId !== null) {
              const branch = await transaction.query
                .selectFrom('eduCoSo')
                .select('id')
                .where('id', '=', input.coSoId)
                .executeTakeFirst();
              if (!branch)
                throw eduError(
                  'NOT_FOUND',
                  'EDU_BRANCH_NOT_FOUND',
                  'Branch not found.',
                  'coSoId',
                );
            }
            await transaction.query
              .insertInto('eduQuy')
              .values({
                ten,
                loai: input.loai,
                coSoId: input.coSoId,
                soDuDau: input.soDuDau,
                ngayBatDau: input.ngayBatDau,
                trangThai: 'hoat_dong',
                nguoiTaoId: userId,
                createdAt: new Date(),
              })
              .execute();
            const created = await transaction.query
              .selectFrom('eduQuy')
              .select('id')
              .orderBy('id', 'desc')
              .limit(1)
              .executeTakeFirstOrThrow();
            const id = num(created.id);
            // The new fund must be one the caller can see, otherwise they made something outside their scope.
            const seen = await transaction
              .repository('eduQuy')
              .withPolicy(policy)
              .findOne({ filter: { id } });
            if (!seen)
              throw eduError(
                'PERMISSION_DENIED',
                'EDU_OUT_OF_SCOPE',
                'You may not open a fund here.',
              );
            return { id };
          },
        });
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data }, result.replayed ? 200 : 201);
      },
    );

    // --- The ledger ----------------------------------------------------------------------------------------------
    router.post(
      '/soQuy/danhSach',
      declare('List the ledger entries the caller may see', 'listLedger'),
      needs('edu.soQuy', 'view'),
      apiValidator('json', EntryListInput),
      async (c) => {
        const input = c.req.valid('json');
        if (
          input.danhMuc &&
          !Object.values(CATEGORIES).some((list) =>
            list.includes(input.danhMuc!),
          )
        )
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_CATEGORY_INVALID',
            'The category is not valid.',
            'danhMuc',
          );
        const repository = database
          .repository('eduSoQuy')
          .withPolicy(policyOf(c, 'eduSoQuy'));
        const filter = buildFilter((f) =>
          f.and([
            ...(input.quyId === undefined
              ? []
              : [f.number('quyId').eq(input.quyId)]),
            ...(input.thang === undefined
              ? []
              : [f.string('thang').eq(input.thang)]),
            ...(input.loai === undefined
              ? []
              : [f.string('loai').eq(input.loai)]),
            ...(input.danhMuc === undefined
              ? []
              : [f.string('danhMuc').eq(input.danhMuc)]),
            ...(input.trangThai === undefined
              ? []
              : [f.string('trangThai').eq(input.trangThai)]),
          ]),
        );
        const [rows, total] = await Promise.all([
          repository.findMany({
            filter,
            sort: buildSort((s) => [
              s.field('ngay').desc(),
              s.field('id').desc(),
            ]),
            limit: input.limit,
            offset: (input.trang - 1) * input.limit,
          }),
          repository.count({ filter }),
        ]);
        return c.json({
          data: {
            tong: Number(total) || 0,
            trang: input.trang,
            limit: input.limit,
            phieu: rows.map((row) => ({
              id: num(row.id),
              quyId: num(row.quyId),
              quyDenId: row.quyDenId === null ? null : num(row.quyDenId),
              coSoId: row.coSoId === null ? null : num(row.coSoId),
              loai: asText(row.loai),
              danhMuc: asText(row.danhMuc),
              soTien: num(row.soTien),
              ngay: asText(row.ngay),
              thang: asText(row.thang),
              nguon: row.nguon === null ? null : asText(row.nguon),
              nguonId: row.nguonId === null ? null : num(row.nguonId),
              coSoChiuChiId:
                row.coSoChiuChiId === null ? null : num(row.coSoChiuChiId),
              ghiChu: row.ghiChu === null ? null : asText(row.ghiChu),
              soChungTu: asText(row.soChungTu),
              trangThai: asText(row.trangThai),
              lyDoHuy: row.lyDoHuy === null ? null : asText(row.lyDoHuy),
            })),
          },
        });
      },
    );

    // --- Backfill: the receipts of payments that have none -------------------------------------------------------
    router.post(
      '/soQuy/nhapBu',
      declare(
        'Make the receipts of payments that have none yet',
        'backfillReceipts',
      ),
      needs('edu.soQuy', 'manage'),
      apiValidator('json', BackfillInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        // The branches the caller may see decide whose payments they may turn into receipts.
        const branchPolicy = await requiredPolicy(
          c,
          'edu.coSo',
          'view',
          'eduCoSo',
        );
        const branches = await database
          .repository('eduCoSo')
          .withPolicy(branchPolicy)
          .findMany({ limit: 500 });
        const coSoIds = branches.map((row) => num(row.id));
        const query = database.connection().query;
        const missing = await paymentsWithoutReceipt(
          query,
          coSoIds,
          input.gioiHan,
        );
        const books = await bookSalesWithoutReceipt(
          query,
          coSoIds,
          input.gioiHan - missing.length,
        );
        const count = missing.length + books.length;
        const amount = [...missing, ...books].reduce(
          (sum, p) => sum + p.soTien,
          0,
        );
        if (input.chiXem)
          return c.json({
            data: {
              chiXem: true,
              thanhToan: count,
              tongTien: amount,
              taoMoi: 0,
              chuaCoQuy: 0,
            },
          });
        await ensureCounters(query);
        const outcome = await database.transaction(async (connection) => {
          let created = 0;
          let noFund = 0;
          for (const payment of missing) {
            const result = await recordPaymentReceipt(
              connection.query,
              payment,
              userId,
            );
            if (result === 'created') created += 1;
            else if (result !== 'exists') noFund += 1;
          }
          for (const sale of books) {
            const result = await recordBookSaleReceipt(
              connection.query,
              sale,
              userId,
            );
            if (result === 'created') created += 1;
            else if (result !== 'exists') noFund += 1;
          }
          return { created, noFund };
        });
        return c.json({
          data: {
            chiXem: false,
            thanhToan: count,
            tongTien: amount,
            taoMoi: outcome.created,
            chuaCoQuy: outcome.noFund,
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
