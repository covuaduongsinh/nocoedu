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
import { buildSort } from '@nocobase/repository-input';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { balanceOf, moveBalance } from '../edu/balance.js';
import {
  ADJUSTMENT_KINDS,
  ADJUSTMENT_REASON,
  balanceAfter,
  isReversible,
  MAX_ADJUSTMENT,
  REASON_LENGTH,
} from '../edu/dieu-chinh.js';
import { cleanText } from '../edu/kien-thuc.js';
import { asText } from '../edu/names.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  optionalPolicy,
  policyOf,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * Adjusting the sessions of a student by hand (D1-01 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * - `POST /soDu/dieuChinh` adds or takes 1 to 100 sessions with a kind and a reason, through `moveBalance`, in one
 *   transaction with its ledger row. It needs an `Idempotency-Key`: a retry replays the first answer.
 * - `POST /soDu/daoNguoc` reverses an adjustment with a row of the opposite sign that names it. A row is reversed once
 *   (`EDU_ALREADY_REVERSED`); only a manual adjustment, never an attendance or package row, may be reversed.
 * - `POST /soDu/nhatKy` is the ledger of a student for people: kind, who, when. The reason is shown only to a person
 *   who may adjust: a coach reads the ledger of the class through `edu.soDu`.
 *
 * The ledger is never edited or deleted; the first-in-first-out allocation drops an adjustment and its reversal as a
 * pair (`fromLedger`), so after the pair every package has the room it had before. Only the administrator and the
 * accountant hold `edu.soDuDieuChinh` `adjust`.
 */
const Id = z.coerce.number().int().positive();

const AdjustInput = z.object({
  hocVienId: Id,
  thayDoi: z
    .number()
    .int()
    .min(-MAX_ADJUSTMENT)
    .max(MAX_ADJUSTMENT)
    .refine((value) => value !== 0, 'The change cannot be 0.'),
  loai: z.enum(ADJUSTMENT_KINDS),
  lyDo: z.string().trim().min(REASON_LENGTH.min).max(REASON_LENGTH.max),
});
const ReverseInput = z.object({
  id: Id,
  lyDo: z.string().trim().min(REASON_LENGTH.min).max(REASON_LENGTH.max),
});
const LogInput = z.object({
  hocVienId: Id,
  limit: z.coerce.number().int().min(1).max(200).default(100),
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

const notFound = (reason: string, message: string) =>
  eduError('NOT_FOUND', reason, message);

const missingKey = () =>
  eduError(
    'INVALID_ARGUMENT',
    'EDU_IDEMPOTENCY_KEY_REQUIRED',
    'An Idempotency-Key is required.',
  );

const reasonOf = (text: string) => {
  const reason = cleanText(text, REASON_LENGTH.max);
  if (reason === undefined || reason.length < REASON_LENGTH.min)
    throw eduError(
      'INVALID_ARGUMENT',
      'EDU_REASON_REQUIRED',
      'A reason is required.',
      'lyDo',
    );
  return reason;
};

/** A second reversal that got past the check at the same moment stops on the unique index. */
const isDuplicateReversal = (error: unknown): boolean =>
  error instanceof Error &&
  /uq_edu_so_du_dao_nguoc|UNIQUE constraint failed|duplicate key/iu.test(
    error.message,
  );

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of ['/soDu/dieuChinh', '/soDu/daoNguoc', '/soDu/nhatKy']) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );
    }

    /** The balance row is written to itself first, so a second request on the same student waits for this one. */
    async function lockStudent(
      transaction: Parameters<typeof balanceOf>[0],
      hocVienId: number,
    ): Promise<number> {
      const first = await balanceOf(transaction, hocVienId);
      await transaction.query
        .updateTable('eduHocVien')
        .set({ soBuoiConLai: first })
        .where('id', '=', hocVienId)
        .execute();
      return balanceOf(transaction, hocVienId);
    }

    router.post(
      '/soDu/dieuChinh',
      declare(
        'Adjust the sessions of a student, with a reason',
        'adjustSessions',
      ),
      describeAudit({
        resource: 'eduSoDuNhatKy',
        action: 'adjust',
        // The reason is free text: it is checked and kept in the ledger, never in the audit trail.
        redact: { fields: ['lyDo'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.soDuDieuChinh', 'adjust'),
      apiValidator('json', AdjustInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = c.req.header('idempotency-key');
        if (!key) throw missingKey();
        const reason = reasonOf(input.lyDo);
        const studentPolicy = policyOf(c, 'eduHocVien');
        const result = await executeIdempotentMutation<{
          id: number;
          hocVienId: number;
          soBuoiConLai: number;
          soDuAm: boolean;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'soDu/dieuChinh',
          input: { ...input, lyDo: reason },
          authorize: async () => {
            await requiredPolicy(
              c,
              'edu.soDuDieuChinh',
              'adjust',
              'eduSoDuNhatKy',
            );
          },
          authorizeReplay: async (data) => {
            const seen = await database
              .repository('eduHocVien')
              .withPolicy(studentPolicy)
              .findOne({ filter: { id: data.hocVienId } });
            if (!seen)
              throw notFound('EDU_STUDENT_NOT_FOUND', 'Student not found.');
          },
          execute: async (transaction) => {
            const student = await transaction
              .repository('eduHocVien')
              .withPolicy(studentPolicy)
              .findOne({ filter: { id: input.hocVienId } });
            if (!student)
              throw notFound('EDU_STUDENT_NOT_FOUND', 'Student not found.');
            const before = await lockStudent(transaction, input.hocVienId);
            const after = balanceAfter(before, input.thayDoi);
            await moveBalance(transaction, {
              hocVienId: input.hocVienId,
              before,
              after,
              reason: ADJUSTMENT_REASON,
              userId,
              adjustment: { loai: input.loai, lyDo: reason },
            });
            const row = await transaction.query
              .selectFrom('eduSoDuNhatKy')
              .select('id')
              .where('hocVienId', '=', input.hocVienId)
              .where('lyDo', '=', ADJUSTMENT_REASON)
              .orderBy('id', 'desc')
              .limit(1)
              .executeTakeFirstOrThrow();
            return {
              id: Number(row.id),
              hocVienId: input.hocVienId,
              soBuoiConLai: after,
              soDuAm: after < 0,
            };
          },
        });
        noteAudit(c, 'eduSoDuNhatKy', result.data.id);
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/soDu/daoNguoc',
      declare(
        'Reverse a manual adjustment of the sessions',
        'reverseAdjustment',
      ),
      describeAudit({
        resource: 'eduSoDuNhatKy',
        action: 'reverse',
        redact: { fields: ['lyDo'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.soDuDieuChinh', 'adjust'),
      apiValidator('json', ReverseInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = c.req.header('idempotency-key');
        if (!key) throw missingKey();
        const reason = reasonOf(input.lyDo);
        const ledgerPolicy = policyOf(c, 'eduSoDuNhatKy');
        const studentPolicy = policyOf(c, 'eduHocVien');
        const result = await executeIdempotentMutation<{
          id: number;
          daoNguocId: number;
          hocVienId: number;
          soBuoiConLai: number;
          soDuAm: boolean;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'soDu/daoNguoc',
          input: { id: input.id, lyDo: reason },
          authorize: async () => {
            await requiredPolicy(
              c,
              'edu.soDuDieuChinh',
              'adjust',
              'eduSoDuNhatKy',
            );
          },
          authorizeReplay: async (data) => {
            const seen = await database
              .repository('eduHocVien')
              .withPolicy(studentPolicy)
              .findOne({ filter: { id: data.hocVienId } });
            if (!seen)
              throw notFound('EDU_STUDENT_NOT_FOUND', 'Student not found.');
          },
          execute: async (transaction) => {
            const row = await transaction
              .repository('eduSoDuNhatKy')
              .withPolicy(ledgerPolicy)
              .findOne({ filter: { id: input.id } });
            if (!row)
              throw notFound('EDU_LEDGER_ROW_NOT_FOUND', 'Row not found.');
            const hocVienId = Number(row.hocVienId);
            const student = await transaction
              .repository('eduHocVien')
              .withPolicy(studentPolicy)
              .findOne({ filter: { id: hocVienId } });
            if (!student)
              throw notFound('EDU_STUDENT_NOT_FOUND', 'Student not found.');
            if (!isReversible(row))
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_NOT_AN_ADJUSTMENT',
                'Only a manual adjustment that is not itself a reversal can be reversed.',
              );
            const before = await lockStudent(transaction, hocVienId);
            const done = await transaction.query
              .selectFrom('eduSoDuNhatKy')
              .select('id')
              .where('daoNguocId', '=', input.id)
              .executeTakeFirst();
            if (done)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_ALREADY_REVERSED',
                'This adjustment was already reversed.',
              );
            const after = balanceAfter(before, -Number(row.thayDoi));
            try {
              await moveBalance(transaction, {
                hocVienId,
                before,
                after,
                reason: ADJUSTMENT_REASON,
                userId,
                adjustment: {
                  loai: asText(row.loaiDieuChinh) || 'khac',
                  lyDo: reason,
                  daoNguocId: input.id,
                },
              });
            } catch (error) {
              if (isDuplicateReversal(error))
                throw eduError(
                  'FAILED_PRECONDITION',
                  'EDU_ALREADY_REVERSED',
                  'This adjustment was already reversed.',
                );
              throw error;
            }
            const made = await transaction.query
              .selectFrom('eduSoDuNhatKy')
              .select('id')
              .where('daoNguocId', '=', input.id)
              .executeTakeFirstOrThrow();
            return {
              id: Number(made.id),
              daoNguocId: input.id,
              hocVienId,
              soBuoiConLai: after,
              soDuAm: after < 0,
            };
          },
        });
        noteAudit(c, 'eduSoDuNhatKy', result.data.id);
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/soDu/nhatKy',
      declare('Ledger of the sessions of a student', 'sessionLedger'),
      needs('edu.soDu', 'view'),
      apiValidator('json', LogInput),
      async (c) => {
        const input = c.req.valid('json');
        const ledger = database
          .repository('eduSoDuNhatKy')
          .withPolicy(policyOf(c, 'eduSoDuNhatKy'));
        const rows = (await ledger.findMany({
          filter: { hocVienId: input.hocVienId },
          sort: buildSort((s) => s.field('id').desc()),
          limit: input.limit,
        })) as Record<string, unknown>[];
        // The reason is read only for a person who may adjust, and only for the adjustment rows already visible.
        const mayAdjust = Boolean(
          await optionalPolicy(
            c,
            'edu.soDuDieuChinh',
            'adjust',
            'eduSoDuNhatKy',
          ),
        );
        const q = database.connection().query;
        const adjustmentIds = rows
          .filter((row) => asText(row.lyDo) === ADJUSTMENT_REASON)
          .map((row) => Number(row.id));
        const reasons = new Map<number, string>();
        if (mayAdjust && adjustmentIds.length > 0) {
          const found = await q
            .selectFrom('eduSoDuNhatKy')
            .select(['id', 'lyDoDieuChinh'])
            .where('id', 'in', adjustmentIds)
            .execute();
          for (const row of found)
            reasons.set(Number(row.id), asText(row.lyDoDieuChinh));
        }
        const reversed = new Set(
          rows
            .map((row) =>
              row.daoNguocId == null ? null : Number(row.daoNguocId),
            )
            .filter((value): value is number => value !== null),
        );
        const peopleIds = [
          ...new Set(
            rows.map((row) => asText(row.nguoiThucHienId)).filter(Boolean),
          ),
        ];
        const people = peopleIds.length
          ? await q
              .selectFrom('user')
              .select(['id', 'name'])
              .where('id', 'in', peopleIds)
              .execute()
          : [];
        const names = new Map(
          people.map((person) => [asText(person.id), asText(person.name)]),
        );
        return c.json({
          data: rows.map((row) => {
            const id = Number(row.id);
            const adjustment = asText(row.lyDo) === ADJUSTMENT_REASON;
            return {
              id,
              thayDoi: Number(row.thayDoi),
              soDuSau: Number(row.soDuSau),
              lyDo: asText(row.lyDo),
              goiHocId: row.goiHocId == null ? null : Number(row.goiHocId),
              diemDanhId:
                row.diemDanhId == null ? null : Number(row.diemDanhId),
              loaiDieuChinh:
                row.loaiDieuChinh == null ? null : asText(row.loaiDieuChinh),
              daoNguocId:
                row.daoNguocId == null ? null : Number(row.daoNguocId),
              nguoiThucHien: names.get(asText(row.nguoiThucHienId)) ?? null,
              createdAt: row.createdAt,
              // The button "reverse" shows only for an adjustment that nobody reversed yet.
              coTheDao: mayAdjust && isReversible(row) && !reversed.has(id),
              daDao: adjustment && reversed.has(id),
              ...(mayAdjust && adjustment
                ? { lyDoDieuChinh: reasons.get(id) ?? null }
                : {}),
            };
          }),
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
