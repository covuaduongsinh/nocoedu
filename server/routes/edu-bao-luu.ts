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

import { LY_DO_NGHI } from '../../shared/edu-ly-do-nghi.js';
import { lockBalance } from '../edu/balance.js';
import {
  FREEZE_ACTIVE,
  FREEZE_RETURNED,
  FREEZE_STATUSES,
  expireFreeze,
  previewFreeze,
} from '../edu/bao-luu.js';
import { cleanText } from '../edu/kien-thuc.js';
import { asText } from '../edu/names.js';
import { todayVn } from '../edu/so-du.js';
import { recordStatusChange } from '../edu/trang-thai-hv.js';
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
 * The freeze of the sessions a student has left (L4-1 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 * It is a record of its own: the student status `tam_nghi` never makes one.
 *
 * - `/baoLuu/xemTruoc` works a freeze out and writes nothing: the frozen sessions (balance plus the sessions of
 *   instalments still waiting), the 6 months counted from the latest payment, what earlier freezes already used, and the
 *   debt that stays.
 * - `/baoLuu/tao` makes it (`edu.baoLuu` `manage`): the same figures, refused when they do not fit, and the student is
 *   set to `tam_nghi` through the status history. While it runs `applyDeductionDifference` deducts nothing.
 * - `/baoLuu/hocLai` brings the student back, to the old class or another one of the same branch, before the deadline.
 * - `/baoLuu/xuLyHetHan` processes the freezes past their deadline: the sessions are lost once (no refund).
 * - `/baoLuu/danhSach` lists them, through the branch scope of the caller.
 * Every write needs an `Idempotency-Key`.
 */
const Id = z.coerce.number().int().positive();
const Day = z.iso.date();

const PreviewInput = z.object({
  hocVienId: Id,
  ngayBatDau: Day.optional(),
  hanCuoi: Day,
});

const CreateInput = PreviewInput.extend({
  lyDo: z.enum(LY_DO_NGHI),
  ghiChu: z.string().trim().max(500).optional(),
});

const ListInput = z.object({
  trangThai: z.enum(FREEZE_STATUSES).optional(),
  hocVienId: Id.optional(),
  trang: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

const ReturnInput = z.object({
  id: Id,
  lopMoiId: Id.optional(),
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
  reason = 'EDU_FREEZE_NOT_FOUND',
  message = 'Freeze not found.',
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

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use(
      '/baoLuu/*',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 8 * 1024 }),
    );

    router.post(
      '/baoLuu/xemTruoc',
      declare('Preview the freeze of a student', 'previewFreeze'),
      needs('edu.baoLuu', 'manage'),
      apiValidator('json', PreviewInput),
      async (c) => {
        const input = c.req.valid('json');
        const studentPolicy = await requiredPolicy(
          c,
          'edu.hocVien',
          'view',
          'eduHocVien',
        );
        const student = await database
          .repository('eduHocVien')
          .withPolicy(studentPolicy)
          .findOne({ filter: { id: input.hocVienId } });
        if (!student)
          throw eduError(
            'NOT_FOUND',
            'EDU_STUDENT_NOT_FOUND',
            'Student not found.',
          );
        const preview = await previewFreeze(
          database.connection(),
          input.hocVienId,
          input.ngayBatDau ?? todayVn(),
          input.hanCuoi,
        );
        return c.json({ data: preview });
      },
    );

    router.post(
      '/baoLuu/tao',
      declare('Freeze the sessions of a student', 'createFreeze'),
      describeAudit({
        resource: 'eduBaoLuu',
        action: 'create',
        resolveTargets: auditedTargets,
      }),
      needs('edu.baoLuu', 'manage'),
      apiValidator('json', CreateInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        const policy = policyOf(c, 'eduBaoLuu');
        const result = await executeIdempotentMutation<{
          id: number;
          soBuoiDongBang: number;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'baoLuu/tao',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.baoLuu', 'manage', 'eduBaoLuu');
          },
          authorizeReplay: async (data) => {
            const seen = await database
              .repository('eduBaoLuu')
              .withPolicy(policy)
              .findOne({ filter: { id: data.id } });
            if (!seen) throw notFound();
          },
          execute: async (transaction) => {
            const studentPolicy = await requiredPolicy(
              c,
              'edu.hocVien',
              'view',
              'eduHocVien',
            );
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
            if (asText(student.trangThai) === 'da_nghi')
              throw refused(
                'EDU_STUDENT_LEFT',
                'A student who left has nothing to freeze.',
              );
            // The row of the student is locked first, so two freezes of the same student never run side by side.
            await lockBalance(transaction, input.hocVienId);
            const running = await transaction.query
              .selectFrom('eduBaoLuu')
              .select('id')
              .where('hocVienId', '=', input.hocVienId)
              .where('trangThai', '=', FREEZE_ACTIVE)
              .executeTakeFirst();
            if (running)
              throw refused(
                'EDU_FREEZE_ALREADY_ACTIVE',
                'This student already has a freeze running.',
              );
            const start = input.ngayBatDau ?? todayVn();
            const preview = await previewFreeze(
              transaction,
              input.hocVienId,
              start,
              input.hanCuoi,
            );
            if (preview.vanDe)
              throw refused(
                preview.vanDe,
                preview.vanDe === 'EDU_FREEZE_TOO_LONG'
                  ? 'The freezes since the latest payment would pass 6 months.'
                  : 'The freeze must end after it starts.',
                'hanCuoi',
              );
            const note = input.ghiChu
              ? cleanText(input.ghiChu, 500)
              : undefined;
            await transaction.query
              .insertInto('eduBaoLuu')
              .values({
                hocVienId: input.hocVienId,
                coSoId: Number(student.coSoId),
                lopCuId:
                  student.lopId === null || student.lopId === undefined
                    ? null
                    : Number(student.lopId),
                ngayBatDau: start,
                hanCuoi: input.hanCuoi,
                ngayThuGanNhat: preview.ngayThuGanNhat,
                soBuoiDongBang: preview.soBuoiDongBang,
                soBuoiCho: preview.soBuoiCho,
                trangThai: FREEZE_ACTIVE,
                lyDo: input.lyDo,
                ghiChu: note ?? null,
                nguoiTaoId: userId,
                createdAt: new Date(),
              })
              .execute();
            const created = await transaction.query
              .selectFrom('eduBaoLuu')
              .select('id')
              .where('hocVienId', '=', input.hocVienId)
              .where('trangThai', '=', FREEZE_ACTIVE)
              .executeTakeFirstOrThrow();
            await transaction.query
              .updateTable('eduHocVien')
              .set({ trangThai: 'tam_nghi' })
              .where('id', '=', input.hocVienId)
              .execute();
            await recordStatusChange(transaction.query, {
              hocVienId: input.hocVienId,
              coSoId: Number(student.coSoId),
              tuTrangThai: asText(student.trangThai),
              denTrangThai: 'tam_nghi',
              lyDo: input.lyDo,
              ghiChu: note ?? 'Bảo lưu',
              nguon: 'giao_dien',
              nguoiThucHienId: userId,
            });
            return {
              id: Number(created.id),
              soBuoiDongBang: preview.soBuoiDongBang,
            };
          },
        });
        noteAudit(c, 'eduBaoLuu', result.data.id);
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data }, result.replayed ? 200 : 201);
      },
    );

    router.post(
      '/baoLuu/danhSach',
      declare('List the freezes', 'listFreezes'),
      needs('edu.baoLuu', 'view'),
      apiValidator('json', ListInput),
      async (c) => {
        const input = c.req.valid('json');
        const repository = database
          .repository('eduBaoLuu')
          .withPolicy(policyOf(c, 'eduBaoLuu')) as unknown as {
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
                row.trangThai === FREEZE_ACTIVE &&
                asText(row.hanCuoi) !== '' &&
                asText(row.hanCuoi) < today,
            })),
          },
        });
      },
    );

    router.post(
      '/baoLuu/hocLai',
      declare('Bring a student back from a freeze', 'resumeFreeze'),
      describeAudit({
        resource: 'eduBaoLuu',
        action: 'resume',
        resolveTargets: auditedTargets,
      }),
      needs('edu.baoLuu', 'manage'),
      apiValidator('json', ReturnInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        const policy = policyOf(c, 'eduBaoLuu');
        const result = await executeIdempotentMutation<{
          id: number;
          trangThai: string;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'baoLuu/hocLai',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.baoLuu', 'manage', 'eduBaoLuu');
          },
          authorizeReplay: async (data) => {
            const seen = await database
              .repository('eduBaoLuu')
              .withPolicy(policy)
              .findOne({ filter: { id: data.id } });
            if (!seen) throw notFound();
          },
          execute: async (transaction) => {
            const freeze = await transaction
              .repository('eduBaoLuu')
              .withPolicy(policy)
              .findOne({ filter: { id: input.id } });
            if (!freeze) throw notFound();
            const today = todayVn();
            if (asText(freeze.trangThai) !== FREEZE_ACTIVE)
              throw refused(
                'EDU_FREEZE_NOT_ACTIVE',
                'Only a running freeze can be resumed.',
              );
            if (asText(freeze.hanCuoi) < today)
              throw refused(
                'EDU_FREEZE_EXPIRED',
                'The deadline passed: the sessions are lost and the freeze can no longer be resumed.',
              );
            const coSoId = Number(freeze.coSoId);
            if (input.lopMoiId !== undefined) {
              const lop = await transaction.query
                .selectFrom('eduLop')
                .select('coSoId')
                .where('id', '=', input.lopMoiId)
                .executeTakeFirst();
              if (!lop)
                throw eduError(
                  'NOT_FOUND',
                  'EDU_CLASS_NOT_FOUND',
                  'Class not found.',
                );
              if (Number(lop.coSoId) !== coSoId)
                throw refused(
                  'EDU_CLASS_OTHER_BRANCH',
                  'The class must be of the same branch.',
                  'lopMoiId',
                );
            }
            const taken = await transaction.query
              .updateTable('eduBaoLuu')
              .set({
                trangThai: FREEZE_RETURNED,
                ngayHocLai: today,
                lopMoiId: input.lopMoiId ?? null,
                nguoiHocLaiId: userId,
              })
              .where('id', '=', input.id)
              .where('trangThai', '=', FREEZE_ACTIVE)
              .execute();
            if (taken.updatedCount !== 1)
              throw refused(
                'EDU_FREEZE_NOT_ACTIVE',
                'Only a running freeze can be resumed.',
              );
            const hocVienId = Number(freeze.hocVienId);
            const student = await transaction.query
              .selectFrom('eduHocVien')
              .select('trangThai')
              .where('id', '=', hocVienId)
              .executeTakeFirstOrThrow();
            await transaction.query
              .updateTable('eduHocVien')
              .set({
                trangThai: 'dang_hoc',
                ...(input.lopMoiId !== undefined
                  ? { lopId: input.lopMoiId }
                  : {}),
              })
              .where('id', '=', hocVienId)
              .execute();
            await recordStatusChange(transaction.query, {
              hocVienId,
              coSoId,
              tuTrangThai: asText(student.trangThai),
              denTrangThai: 'dang_hoc',
              ghiChu: 'Học lại sau bảo lưu',
              nguon: 'giao_dien',
              nguoiThucHienId: userId,
            });
            return { id: input.id, trangThai: FREEZE_RETURNED };
          },
        });
        noteAudit(c, 'eduBaoLuu', result.data.id);
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/baoLuu/xuLyHetHan',
      declare(
        'Lose the sessions of the freezes past their deadline',
        'expireFreezes',
      ),
      describeAudit({
        resource: 'eduBaoLuu',
        action: 'expire',
        resolveTargets: auditedTargets,
      }),
      needs('edu.baoLuu', 'manage'),
      async (c) => {
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        const policy = policyOf(c, 'eduBaoLuu');
        const result = await executeIdempotentMutation<{
          soBaoLuu: number;
          soBuoiMat: number;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'baoLuu/xuLyHetHan',
          input: {},
          authorize: async () => {
            await requiredPolicy(c, 'edu.baoLuu', 'manage', 'eduBaoLuu');
          },
          authorizeReplay: async () => undefined,
          execute: async (transaction) => {
            const today = todayVn();
            const list = (await transaction
              .repository('eduBaoLuu')
              .withPolicy(policy)
              .findMany({
                filter: { trangThai: FREEZE_ACTIVE },
                limit: 1000,
              } as never)) as Record<string, unknown>[];
            let soBaoLuu = 0;
            let soBuoiMat = 0;
            for (const freeze of list) {
              if (asText(freeze.hanCuoi) >= today) continue;
              const done = await expireFreeze(
                transaction,
                {
                  id: Number(freeze.id),
                  hocVienId: Number(freeze.hocVienId),
                },
                userId,
              );
              if (!done) continue;
              soBaoLuu += 1;
              soBuoiMat += done.soBuoiMat;
              noteAudit(c, 'eduBaoLuu', Number(freeze.id));
            }
            return { soBaoLuu, soBuoiMat };
          },
        });
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data });
      },
    );

    return new Hono().route('/', router);
  }),
];
