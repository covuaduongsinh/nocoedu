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
  assertPeriodOpen,
  MANUAL_REASONS,
  MAX_MANUAL_SESSIONS,
  MONTH_PATTERN,
  myLessonsOfMonth,
  ROLES,
  WORK_START_MONTH,
  workOfMonth,
} from '../edu/cham-cong.js';
import { cleanText } from '../edu/kien-thuc.js';
import { withExplanations } from '../edu/phieu-luong.js';
import { lastDayOf, rateBookUpTo } from '../edu/thu-lao-moc.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * The work record of the coaches (L5-1 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * - `POST /chamCong/thang {thang}` is the work of a month, worked out from the sessions taught, with the manual rows
 *   (`edu.luong` `view`: the administrator and the accountant).
 * - `POST /chamCong/chinhTay {userId, thang, soBuoi, vaiTro, lyDo, ghiChu?}` adds or takes sessions with a reason chosen
 *   from a list (`edu.luong` `manage`: the administrator), under an `Idempotency-Key`, at the rate in force on the last
 *   day of that month (a milestone of E-05, else the profile), kept on the row. A row is never edited or deleted: a
 *   mistake is undone by a row of the opposite sign. Only for a month from `WORK_START_MONTH`.
 * - `POST /chamCong/daoNguoc {id}` undoes a manual row with a row of the opposite sign at the rate of the first (once; a
 *   reversal is not reversed), under an `Idempotency-Key`, with the same right.
 * - `POST /chamCong/cuaToi {thang}` is the work of the signed-in coach alone: it needs no right on `edu.luong`, only a
 *   profile, and never returns another person.
 */
const Month = z.string().regex(MONTH_PATTERN);

const ManualInput = z.object({
  userId: z.string().min(1).max(64),
  thang: Month,
  soBuoi: z
    .number()
    .int()
    .min(-MAX_MANUAL_SESSIONS)
    .max(MAX_MANUAL_SESSIONS)
    .refine((value) => value !== 0, 'The change cannot be 0.'),
  vaiTro: z.enum(ROLES),
  lyDo: z.enum(MANUAL_REASONS),
  ghiChu: z.string().trim().max(500).optional(),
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

const alreadyReversed = () =>
  eduError(
    'FAILED_PRECONDITION',
    'EDU_ALREADY_REVERSED',
    'This row was already reversed.',
  );
const isDuplicateReversal = (error: unknown): boolean =>
  error instanceof Error &&
  /uq_edu_cham_cong_dao_nguoc|UNIQUE constraint failed|duplicate key/iu.test(
    error.message,
  );

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use(
      '/chamCong/*',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 4 * 1024 }),
    );

    router.post(
      '/chamCong/thang',
      declare('Work of the coaches for a month', 'coachWorkOfMonth'),
      needs('edu.luong', 'view'),
      apiValidator('json', z.object({ thang: Month })),
      async (c) => {
        const { thang } = c.req.valid('json');
        const work = await workOfMonth(database.connection().query, thang);
        return c.json({ data: { ...work, batDauTu: WORK_START_MONTH } });
      },
    );

    router.post(
      '/chamCong/cuaToi',
      declare('Work of the signed-in coach for a month', 'myCoachWork'),
      apiValidator('json', z.object({ thang: Month })),
      async (c) => {
        const { thang } = c.req.valid('json');
        const userId = currentUserId(c);
        const work = await workOfMonth(
          database.connection().query,
          thang,
          userId,
        );
        // The manual rows of the coach, without who wrote them or the note: a coach reads their own work, nothing else.
        return c.json({
          data: {
            thang,
            truocKyLuong: work.truocKyLuong,
            // Each line with its sentence (E-08), from the coach's own numbers only.
            rows: await withExplanations(database.connection().query, work),
            buoi: await myLessonsOfMonth(
              database.connection().query,
              thang,
              userId,
            ),
            chinhTay: work.chinhTay.map((row) => ({
              id: row.id,
              soBuoi: row.soBuoi,
              vaiTro: row.vaiTro,
              donGia: row.donGia,
              lyDo: row.lyDo,
            })),
          },
        });
      },
    );

    router.post(
      '/chamCong/chinhTay',
      declare(
        'Add or take sessions of a coach, with a reason',
        'adjustCoachWork',
      ),
      describeAudit({
        resource: 'eduChamCong',
        action: 'adjust',
        // The note is free text about a person: it is kept on the row, never in the audit trail.
        redact: { fields: ['ghiChu'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.luong', 'manage'),
      apiValidator('json', ManualInput),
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
        if (input.thang < WORK_START_MONTH)
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_WORK_PERIOD_NOT_STARTED',
            'The pay periods start from January 2027.',
            'thang',
          );
        const note = cleanText(input.ghiChu ?? '', 500);
        // "Other" must say what it is: the list is the reason, the note is the detail.
        if (input.lyDo === 'khac' && (note === undefined || note.length < 5))
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_REASON_REQUIRED',
            'A note is required for the reason "other".',
            'ghiChu',
          );
        const result = await executeIdempotentMutation<{
          id: number;
          thang: string;
          userId: string;
          soBuoi: number;
          donGia: number;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'chamCong/chinhTay',
          input: { ...input, ghiChu: note ?? null },
          authorize: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          authorizeReplay: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          execute: async (transaction) => {
            await assertPeriodOpen(transaction.query, input.thang);
            const profile = await transaction.query
              .selectFrom('eduHoSoGv')
              .select(['thuLaoMotBuoi', 'thuLaoTroGiang'])
              .where('userId', '=', input.userId)
              .executeTakeFirst();
            if (!profile)
              throw eduError(
                'NOT_FOUND',
                'EDU_COACH_NOT_FOUND',
                'The coach has no profile.',
                'userId',
              );
            // The rate in force on the last day of the month (E-05): a manual row has no day of its own.
            const monthEnd = lastDayOf(input.thang);
            const rate = (
              await rateBookUpTo(transaction.query, monthEnd, [input.userId])
            ).rateOn(input.userId, input.vaiTro, monthEnd, {
              thuLaoMotBuoi: Number(profile.thuLaoMotBuoi),
              thuLaoTroGiang:
                profile.thuLaoTroGiang == null
                  ? null
                  : Number(profile.thuLaoTroGiang),
            });
            if (rate == null)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_RATE_NOT_SET',
                'The rate of this role is not set for the coach.',
                'vaiTro',
              );
            const donGia = Number(rate);
            await transaction.query
              .insertInto('eduChamCong')
              .values({
                thang: input.thang,
                userId: input.userId,
                soBuoi: input.soBuoi,
                vaiTro: input.vaiTro,
                donGia,
                nguon: 'chinh_tay',
                lyDo: input.lyDo,
                ghiChu: note ?? null,
                nguoiGhiId: userId,
                createdAt: new Date(),
              })
              .execute();
            const row = await transaction.query
              .selectFrom('eduChamCong')
              .select('id')
              .where('userId', '=', input.userId)
              .where('thang', '=', input.thang)
              .orderBy('id', 'desc')
              .executeTakeFirstOrThrow();
            return {
              id: Number(row.id),
              thang: input.thang,
              userId: input.userId,
              soBuoi: input.soBuoi,
              donGia,
            };
          },
        });
        noteAudit(c, 'eduChamCong', result.data.id);
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/chamCong/daoNguoc',
      declare('Reverse a manual row of the work record', 'reverseCoachWork'),
      describeAudit({
        resource: 'eduChamCong',
        action: 'reverse',
        resolveTargets: auditedTargets,
      }),
      needs('edu.luong', 'manage'),
      apiValidator(
        'json',
        z.object({ id: z.coerce.number().int().positive() }),
      ),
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
        const result = await executeIdempotentMutation<{ id: number }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'chamCong/daoNguoc',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          authorizeReplay: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          execute: async (transaction) => {
            const row = await transaction.query
              .selectFrom('eduChamCong')
              .select([
                'id',
                'thang',
                'userId',
                'soBuoi',
                'vaiTro',
                'donGia',
                'nguon',
                'lyDo',
                'daoNguocId',
              ])
              .where('id', '=', input.id)
              .executeTakeFirst();
            if (!row)
              throw eduError(
                'NOT_FOUND',
                'EDU_WORK_ROW_NOT_FOUND',
                'The row was not found.',
              );
            await assertPeriodOpen(transaction.query, String(row.thang));
            if (row.nguon !== 'chinh_tay' || row.daoNguocId != null)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_NOT_A_MANUAL_ROW',
                'Only a manual row that is not itself a reversal can be reversed.',
              );
            const done = await transaction.query
              .selectFrom('eduChamCong')
              .select('id')
              .where('daoNguocId', '=', input.id)
              .executeTakeFirst();
            if (done) throw alreadyReversed();
            try {
              await transaction.query
                .insertInto('eduChamCong')
                .values({
                  thang: row.thang,
                  userId: row.userId,
                  soBuoi: -Number(row.soBuoi),
                  vaiTro: row.vaiTro,
                  // The rate of the row it reverses, so the pair cancels whatever the rate is now.
                  donGia: Number(row.donGia),
                  nguon: 'chinh_tay',
                  lyDo: row.lyDo,
                  daoNguocId: input.id,
                  nguoiGhiId: userId,
                  createdAt: new Date(),
                })
                .execute();
            } catch (error) {
              if (isDuplicateReversal(error)) throw alreadyReversed();
              throw error;
            }
            const made = await transaction.query
              .selectFrom('eduChamCong')
              .select('id')
              .where('daoNguocId', '=', input.id)
              .executeTakeFirstOrThrow();
            return { id: Number(made.id) };
          },
        });
        noteAudit(c, 'eduChamCong', result.data.id);
        return c.json({ data: result.data });
      },
    );

    return new Hono().route('/', router);
  }),
];
