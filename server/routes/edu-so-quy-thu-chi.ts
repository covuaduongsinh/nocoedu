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

import { cleanText } from '../edu/kien-thuc.js';
import {
  ENTRY_KINDS,
  LEDGER_START,
  MANUAL_CATEGORIES,
  MAX_AMOUNT,
  NOTE_MAX,
  REASON_MAX,
  balanceOf,
  ensureCounters,
  insertEntry,
  isMonthLocked,
  lockFund,
  monthOf,
  type Fund,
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
 * The money that moves by hand in the cash book (L2-2): an expense voucher, a receipt that is not tuition, a transfer
 * between two funds, and the cancellation of an entry.
 *
 * Rules (section 4.1 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`):
 * - an entry is only ever added; a wrong one is **cancelled with a reason** (the entry stays, marked `da_huy`) and a new
 *   one is made;
 * - a fund never goes below zero: an expense or transfer that is more than the balance, and the cancellation of a
 *   receipt or transfer that would leave a fund below zero, are refused. The fund rows are locked first, in id order, so
 *   two requests at once cannot both pass the check;
 * - every write carries an `Idempotency-Key`: a retry with the same key replays the first answer and writes nothing;
 * - a fund and an entry are reached only through the caller's policy (a branch manager works on their own branch's funds;
 *   cancelling is the separate `void` action).
 */
const Id = z.coerce.number().int().positive();
const Day = z.iso.date();

const EntryInput = z.object({
  loai: z.enum(ENTRY_KINDS),
  quyId: Id,
  quyDenId: Id.nullable().default(null),
  danhMuc: z.string().max(32),
  soTien: z.number().int().min(1).max(MAX_AMOUNT),
  ngay: Day,
  ghiChu: z
    .string()
    .max(NOTE_MAX * 2)
    .nullish(),
});
const CancelInput = z.object({
  id: Id,
  lyDo: z
    .string()
    .trim()
    .min(3)
    .max(REASON_MAX * 2),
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

const num = (value: unknown): number => Number(value);
const PATHS = ['/soQuy/ghi', '/soQuy/huy'];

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

    const idempotencyKey = (header: string | undefined): string => {
      if (!header)
        throw eduError(
          'INVALID_ARGUMENT',
          'EDU_IDEMPOTENCY_KEY_REQUIRED',
          'An Idempotency-Key is required.',
        );
      return header;
    };

    // --- Record an entry -----------------------------------------------------------------------------------------
    router.post(
      '/soQuy/ghi',
      declare(
        'Record an expense, a receipt or a transfer between funds',
        'recordLedgerEntry',
      ),
      needs('edu.soQuy', 'manage'),
      apiValidator('json', EntryInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        const fundPolicy = policyOf(c, 'eduQuy');
        const entryPolicy = policyOf(c, 'eduSoQuy');
        const note = input.ghiChu ? cleanText(input.ghiChu, NOTE_MAX) : null;
        if (note === undefined)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_NOTE_INVALID',
            'The note is not valid.',
            'ghiChu',
          );
        if (!MANUAL_CATEGORIES[input.loai].includes(input.danhMuc))
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_CATEGORY_INVALID',
            'The category does not fit this kind of entry.',
            'danhMuc',
          );
        if (input.loai === 'chuyen') {
          if (input.quyDenId === null || input.quyDenId === input.quyId)
            throw eduError(
              'INVALID_ARGUMENT',
              'EDU_TRANSFER_NEEDS_TWO_FUNDS',
              'A transfer goes from one fund to a different one.',
              'quyDenId',
            );
        } else if (input.quyDenId !== null) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_ONLY_TRANSFER_HAS_TARGET',
            'Only a transfer has a receiving fund.',
            'quyDenId',
          );
        }
        if (input.ngay < LEDGER_START)
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_BEFORE_LEDGER_START',
            `The ledger starts on ${LEDGER_START}.`,
            'ngay',
          );
        const connection = database.connection();
        await ensureCounters(connection.query);
        const result = await executeIdempotentMutation<{
          id: number;
          soChungTu: string;
          soDuSau: number;
        }>({
          connection,
          key,
          principal: userId,
          operation: 'soQuy/ghi',
          input: { ...input, ghiChu: note },
          authorize: async () => {
            await requiredPolicy(c, 'edu.soQuy', 'manage', 'eduSoQuy');
          },
          authorizeReplay: async (data) => {
            const seen = await database
              .repository('eduSoQuy')
              .withPolicy(entryPolicy)
              .findOne({ filter: { id: data.id } });
            if (!seen)
              throw eduError(
                'NOT_FOUND',
                'EDU_ENTRY_NOT_FOUND',
                'Entry not found.',
              );
          },
          execute: async (transaction) => {
            const visible = async (id: number): Promise<Fund> => {
              const seen = await transaction
                .repository('eduQuy')
                .withPolicy(fundPolicy)
                .findOne({ filter: { id } });
              const fund = seen
                ? await lockFund(transaction.query, id)
                : undefined;
              if (!fund)
                throw eduError(
                  'NOT_FOUND',
                  'EDU_FUND_NOT_FOUND',
                  'Fund not found.',
                );
              if (fund.trangThai !== 'hoat_dong')
                throw eduError(
                  'FAILED_PRECONDITION',
                  'EDU_FUND_CLOSED',
                  'The fund is closed.',
                );
              if (input.ngay < fund.ngayBatDau)
                throw eduError(
                  'FAILED_PRECONDITION',
                  'EDU_BEFORE_FUND_START',
                  'The entry is dated before the fund started.',
                  'ngay',
                );
              return fund;
            };
            // Lock in id order so two transfers in opposite directions cannot wait for each other.
            const ids = [
              input.quyId,
              ...(input.quyDenId === null ? [] : [input.quyDenId]),
            ].sort((a, b) => a - b);
            const funds = new Map<number, Fund>();
            for (const id of ids) funds.set(id, await visible(id));
            if (await isMonthLocked(transaction.query, monthOf(input.ngay)))
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_MONTH_LOCKED',
                'The month is closed.',
                'ngay',
              );
            const source = funds.get(input.quyId);
            if (!source)
              throw eduError(
                'NOT_FOUND',
                'EDU_FUND_NOT_FOUND',
                'Fund not found.',
              );
            if (input.loai !== 'thu') {
              const balance = await balanceOf(transaction.query, source);
              if (input.soTien > balance)
                throw eduError(
                  'FAILED_PRECONDITION',
                  'EDU_INSUFFICIENT_FUND',
                  'The fund does not hold that much.',
                  'soTien',
                );
            }
            const entry = await insertEntry(transaction.query, {
              quyId: input.quyId,
              quyDenId: input.quyDenId,
              coSoId: source.coSoId,
              loai: input.loai,
              danhMuc: input.danhMuc,
              soTien: input.soTien,
              ngay: input.ngay,
              ghiChu: note,
              nguoiTaoId: userId,
            });
            return {
              id: entry.id,
              soChungTu: entry.soChungTu,
              soDuSau: await balanceOf(transaction.query, source),
            };
          },
        });
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data }, result.replayed ? 200 : 201);
      },
    );

    // --- Cancel an entry -----------------------------------------------------------------------------------------
    router.post(
      '/soQuy/huy',
      declare('Cancel a ledger entry, with a reason', 'cancelLedgerEntry'),
      needs('edu.soQuy', 'void'),
      apiValidator('json', CancelInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        const entryPolicy = policyOf(c, 'eduSoQuy');
        const reason = cleanText(input.lyDo, REASON_MAX);
        if (reason === undefined || reason.length < 3)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_REASON_REQUIRED',
            'A reason is required.',
            'lyDo',
          );
        const connection = database.connection();
        const result = await executeIdempotentMutation<{
          id: number;
          soChungTu: string;
        }>({
          connection,
          key,
          principal: userId,
          operation: 'soQuy/huy',
          input: { id: input.id, lyDo: reason },
          authorize: async () => {
            await requiredPolicy(c, 'edu.soQuy', 'void', 'eduSoQuy');
          },
          authorizeReplay: async (data) => {
            const seen = await database
              .repository('eduSoQuy')
              .withPolicy(entryPolicy)
              .findOne({ filter: { id: data.id } });
            if (!seen)
              throw eduError(
                'NOT_FOUND',
                'EDU_ENTRY_NOT_FOUND',
                'Entry not found.',
              );
          },
          execute: async (transaction) => {
            const entry = await transaction
              .repository('eduSoQuy')
              .withPolicy(entryPolicy)
              .findOne({ filter: { id: input.id } });
            if (!entry)
              throw eduError(
                'NOT_FOUND',
                'EDU_ENTRY_NOT_FOUND',
                'Entry not found.',
              );
            const quyId = num(entry.quyId);
            const quyDenId =
              entry.quyDenId === null ? null : num(entry.quyDenId);
            const ids = [quyId, ...(quyDenId === null ? [] : [quyDenId])].sort(
              (a, b) => a - b,
            );
            const funds = new Map<number, Fund>();
            for (const id of ids) {
              const fund = await lockFund(transaction.query, id);
              if (fund) funds.set(id, fund);
            }
            // An entry of a closed month cannot be cancelled: reopen the month first.
            if (await isMonthLocked(transaction.query, asText(entry.thang)))
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_MONTH_LOCKED',
                'The month of this entry is closed.',
              );
            // Read the state again after the locks: another request may have cancelled it first.
            const current = await transaction.query
              .selectFrom('eduSoQuy')
              .select(['trangThai', 'loai', 'soTien'])
              .where('id', '=', input.id)
              .executeTakeFirstOrThrow();
            if (asText(current.trangThai) !== 'da_ghi')
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_ENTRY_ALREADY_CANCELLED',
                'The entry is already cancelled.',
              );
            // The fund that loses money when the entry is cancelled: the one a receipt went into, or a transfer went to.
            const loses =
              asText(current.loai) === 'thu'
                ? quyId
                : asText(current.loai) === 'chuyen'
                  ? quyDenId
                  : null;
            const losing = loses === null ? undefined : funds.get(loses);
            if (losing) {
              const balance = await balanceOf(transaction.query, losing);
              if (num(current.soTien) > balance)
                throw eduError(
                  'FAILED_PRECONDITION',
                  'EDU_CANCEL_WOULD_OVERDRAW',
                  'Cancelling this entry would leave the fund below zero.',
                );
            }
            await transaction.query
              .updateTable('eduSoQuy')
              .set({
                trangThai: 'da_huy',
                lyDoHuy: reason,
                huyBoiId: userId,
                huyLuc: new Date(),
              })
              .where('id', '=', input.id)
              .where('trangThai', '=', 'da_ghi')
              .execute();
            return { id: input.id, soChungTu: asText(entry.soChungTu) };
          },
        });
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data });
      },
    );

    return new Hono().route('/', router);
  }),
];
