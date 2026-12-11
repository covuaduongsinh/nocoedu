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

import { LY_DO_NGHI } from '../../shared/edu-ly-do-nghi.js';
import { balanceOf, lockBalance } from '../edu/balance.js';
import {
  FREEZE_ACTIVE,
  expireFreeze,
  outstandingDebt,
  previewClosing,
  previewFreeze,
  startFreeze,
  writeOffSessions,
} from '../edu/bao-luu.js';
import { cleanText } from '../edu/kien-thuc.js';
import { asText } from '../edu/names.js';
import { todayVn } from '../edu/so-du.js';
import { recordStatusChange } from '../edu/trang-thai-hv.js';
import { waitingSessions } from '../edu/thu-dot.js';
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
 * Stopping for good, with a preview (L4-2 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`). A student
 * who stops while the family still has sessions has two choices and only two: turn them into a freeze (L4-1), or stop
 * with no refund. Either way no money moves and no payment voucher is written; a debt stays in the list of debts.
 *
 * - `/nghiHan/xemTruoc` writes nothing: the sessions (and the ones waiting) that would be lost, the debt that stays, and
 *   whether a freeze can still be made.
 * - `/nghiHan/xacNhan` (`edu.baoLuu` `manage`, `Idempotency-Key`) needs a reason from the list of D2-06 and a choice:
 *   `bao_luu` writes the same freeze `/baoLuu/tao` does; `khong_hoan` takes the sessions away once (ledger reason
 *   `nghi_han`; a freeze that was running expires at the same time, after the sessions attended while it was open are
 *   deducted, `soBuoiTruBu`) and sets the student to `da_nghi` through the status history. To come back the student goes through the waiting list (L4-3).
 */
const Id = z.coerce.number().int().positive();
const Day = z.iso.date();

const PreviewInput = z.object({ hocVienId: Id });

const ConfirmInput = z.object({
  hocVienId: Id,
  lua: z.enum(['bao_luu', 'khong_hoan']),
  lyDo: z.enum(LY_DO_NGHI),
  ghiChu: z.string().trim().max(500).optional(),
  ngayBatDau: Day.optional(),
  hanCuoi: Day.optional(),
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

const refused = (reason: string, message: string, field?: string) =>
  eduError('FAILED_PRECONDITION', reason, message, field);
const noStudent = () =>
  eduError('NOT_FOUND', 'EDU_STUDENT_NOT_FOUND', 'Student not found.');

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
      '/nghiHan/*',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 8 * 1024 }),
    );

    router.post(
      '/nghiHan/xemTruoc',
      declare('Preview stopping for good', 'previewStop'),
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
        if (!student) throw noStudent();
        const connection = database.connection();
        const [balance, waiting, debt, running] = await Promise.all([
          balanceOf(connection, input.hocVienId),
          waitingSessions(connection, input.hocVienId),
          outstandingDebt(connection, input.hocVienId),
          connection.query
            .selectFrom('eduBaoLuu')
            .select('id')
            .where('hocVienId', '=', input.hocVienId)
            .where('trangThai', '=', FREEZE_ACTIVE)
            .executeTakeFirst(),
        ]);
        // A running freeze deducts what was attended while it was open before the rest is lost.
        const closing = running
          ? await previewClosing(connection, {
              id: Number(running.id),
              hocVienId: input.hocVienId,
            })
          : undefined;
        const sessions = closing
          ? Math.max(0, closing.soBuoiSauKhiTru) + closing.soBuoiChoSauKhiTru
          : Math.max(0, balance) + waiting;
        return c.json({
          data: {
            trangThai: asText(student.trangThai),
            soBuoiConLai: balance,
            soBuoiCho: waiting,
            soBuoiMat: sessions,
            soBuoiTruBu: closing?.soBuoiTruBu ?? 0,
            conNo: debt,
            dangBaoLuu: Boolean(running),
            coTheBaoLuu:
              sessions > 0 &&
              !running &&
              asText(student.trangThai) !== 'da_nghi',
          },
        });
      },
    );

    router.post(
      '/nghiHan/xacNhan',
      declare(
        'Stop for good: freeze the sessions or stop with no refund',
        'confirmStop',
      ),
      describeAudit({
        resource: 'eduHocVien',
        action: 'stop',
        resolveTargets: auditedTargets,
      }),
      needs('edu.baoLuu', 'manage'),
      apiValidator('json', ConfirmInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        if (input.lua === 'bao_luu' && !input.hanCuoi)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_FREEZE_NEEDS_DEADLINE',
            'Say until when the sessions are frozen.',
            'hanCuoi',
          );
        // Asked before the transaction: a branch manager's scope needs a second connection.
        const studentPolicy = await requiredPolicy(
          c,
          'edu.hocVien',
          'view',
          'eduHocVien',
        );
        const result = await executeIdempotentMutation<{
          hocVienId: number;
          lua: string;
          soBuoiMat: number;
          soBuoiTruBu: number;
          baoLuuId: number | null;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'nghiHan/xacNhan',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.baoLuu', 'manage', 'eduBaoLuu');
          },
          authorizeReplay: async (data) => {
            const seen = await database
              .repository('eduHocVien')
              .withPolicy(studentPolicy)
              .findOne({ filter: { id: data.hocVienId } });
            if (!seen) throw noStudent();
          },
          execute: async (transaction) => {
            const student = await transaction
              .repository('eduHocVien')
              .withPolicy(studentPolicy)
              .findOne({ filter: { id: input.hocVienId } });
            if (!student) throw noStudent();
            const from = asText(student.trangThai);
            if (from === 'da_nghi')
              throw refused(
                'EDU_STUDENT_LEFT',
                'This student has already stopped.',
              );
            const note = input.ghiChu
              ? cleanText(input.ghiChu, 500)
              : undefined;
            if (input.lua === 'bao_luu') {
              const start = input.ngayBatDau ?? todayVn();
              // Nothing to freeze is the same as having no freeze to offer: the only way out is to stop.
              await lockBalance(transaction, input.hocVienId);
              const preview = await previewFreeze(
                transaction,
                input.hocVienId,
                start,
                input.hanCuoi as string,
              );
              if (preview.soBuoiDongBang <= 0)
                throw refused(
                  'EDU_NOTHING_TO_FREEZE',
                  'There are no sessions to freeze.',
                );
              const freeze = await startFreeze(transaction, {
                student: {
                  id: input.hocVienId,
                  coSoId: Number(student.coSoId),
                  lopId:
                    student.lopId === null || student.lopId === undefined
                      ? null
                      : Number(student.lopId),
                  trangThai: from,
                },
                ngayBatDau: start,
                hanCuoi: input.hanCuoi as string,
                lyDo: input.lyDo,
                ghiChu: note,
                userId,
              });
              return {
                hocVienId: input.hocVienId,
                lua: input.lua,
                soBuoiMat: 0,
                soBuoiTruBu: 0,
                baoLuuId: freeze.id,
              };
            }
            // No refund: the sessions go away once, whether a freeze was running or not.
            await lockBalance(transaction, input.hocVienId);
            const running = await transaction.query
              .selectFrom('eduBaoLuu')
              .select('id')
              .where('hocVienId', '=', input.hocVienId)
              .where('trangThai', '=', FREEZE_ACTIVE)
              .executeTakeFirst();
            let soBuoiMat: number;
            let soBuoiTruBu = 0;
            if (running) {
              const done = await expireFreeze(
                transaction,
                { id: Number(running.id), hocVienId: input.hocVienId },
                userId,
              );
              soBuoiMat = done?.soBuoiMat ?? 0;
              soBuoiTruBu = done?.soBuoiTruBu ?? 0;
            } else {
              soBuoiMat = await writeOffSessions(
                transaction,
                input.hocVienId,
                'nghi_han',
                userId,
              );
            }
            const moved = await transaction.query
              .updateTable('eduHocVien')
              .set({ trangThai: 'da_nghi' })
              .where('id', '=', input.hocVienId)
              .where('trangThai', '=', from)
              .execute();
            if (moved.updatedCount !== 1)
              throw refused(
                'EDU_CELL_CHANGED',
                'Someone else has just changed this student. Reload and try again.',
              );
            await recordStatusChange(transaction.query, {
              hocVienId: input.hocVienId,
              coSoId: Number(student.coSoId),
              tuTrangThai: from,
              denTrangThai: 'da_nghi',
              lyDo: input.lyDo,
              ghiChu: note ?? 'Nghỉ hẳn, không hoàn',
              nguon: 'giao_dien',
              nguoiThucHienId: userId,
            });
            return {
              hocVienId: input.hocVienId,
              lua: input.lua,
              soBuoiMat,
              soBuoiTruBu,
              baoLuuId: null,
            };
          },
        });
        noteAudit(c, 'eduHocVien', result.data.hocVienId, 'trangThai');
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data }, result.replayed ? 200 : 201);
      },
    );

    return new Hono().route('/', router);
  }),
];
