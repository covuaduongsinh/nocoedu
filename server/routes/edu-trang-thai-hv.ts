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
} from '@nocobase/app-server/router';
import { databaseManagerToken, type DatabaseManager } from '@nocobase/db';
import { buildFilter, buildSort } from '@nocobase/repository-input';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { HOC_VIEN_STATUSES } from '../../shared/edu-hoc-vien-status.js';
import {
  LY_DO_NGHI,
  TRANG_THAI_GHI_CHU_MAX,
  type TrangThaiNguon,
} from '../../shared/edu-ly-do-nghi.js';
import { lockBalance } from '../edu/balance.js';
import { FREEZE_ACTIVE, stopNeedsDecision } from '../edu/bao-luu.js';
import { asText } from '../edu/names.js';
import {
  recordStatusChange,
  statusChangeProblem,
} from '../edu/trang-thai-hv.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  policyOf,
  type EduEnv,
} from './edu-support.js';

const Id = z.coerce.number().int().positive();

/** The reason and the note that go with a change of status. */
export const StatusReasonFields = {
  lyDo: z.enum(LY_DO_NGHI).nullish(),
  ghiChu: z.string().trim().max(TRANG_THAI_GHI_CHU_MAX).nullish(),
};

const ChangeInput = z.object({
  id: Id,
  trangThai: z.enum(HOC_VIEN_STATUSES),
  ...StatusReasonFields,
});

const HistoryInput = z.object({
  hocVienId: Id,
  trang: z.number().int().min(1).max(1000).default(1),
  limit: z.number().int().min(1).max(50).default(20),
});

const ResultSchema = z.object({}).passthrough();

export interface StatusChangeRequest {
  readonly id: number;
  readonly to: string;
  readonly lyDo?: string | null | undefined;
  readonly ghiChu?: string | null | undefined;
  /** The status the caller saw: when it is not the current one, nobody is overwritten (409). */
  readonly expected?: string | undefined;
  readonly nguon?: TrangThaiNguon;
  /** Writes that belong to the same change (the contact of a trial lesson that enrols): same transaction. */
  readonly also?: (
    query: ReturnType<DatabaseManager['connection']>['query'],
  ) => Promise<void>;
}

/**
 * Changes the status of one student and writes the history row in the same transaction. The routes that change a
 * status (`/hocVien/doiTrangThai`, the cell of the students table) all come through here. A leave or a stop needs a
 * reason (400 `EDU_REASON_REQUIRED`). A stop for good of a student who still has sessions (or a running freeze) is
 * refused (400 `EDU_USE_STOP_FLOW`): it goes through the preview of `/nghiHan/xacNhan`. While a freeze runs, taking
 * the student into or out of the pause any other way is refused too (400 `EDU_USE_RESUME_FLOW`). Returns whether the status
 * changed.
 */
export async function changeStudentStatus(
  database: DatabaseManager,
  c: Context<EduEnv>,
  request: StatusChangeRequest,
): Promise<boolean> {
  const problem = statusChangeProblem(request.to, request.lyDo);
  if (problem) {
    throw eduError(
      'INVALID_ARGUMENT',
      problem.reason,
      problem.reason === 'EDU_REASON_REQUIRED'
        ? 'Say why the student pauses or stops.'
        : 'The value is not valid.',
      problem.field,
    );
  }
  const userId = currentUserId(c);
  return database.transaction(async (connection) => {
    const repository = connection
      .repository('eduHocVien')
      .withPolicy(policyOf(c, 'eduHocVien'));
    const student = await repository.findOne({ filter: { id: request.id } });
    if (!student) {
      throw eduError(
        'NOT_FOUND',
        'EDU_STUDENT_NOT_FOUND',
        'Student not found.',
      );
    }
    const from = asText(student.trangThai);
    if (request.expected !== undefined && request.expected !== from) {
      throw eduError(
        'FAILED_PRECONDITION',
        'EDU_CELL_CHANGED',
        'Someone else has just changed this cell. Reload and try again.',
        'trangThai',
      );
    }
    if (request.to === from) return false;
    // While a freeze runs nothing is deducted and its deadline still counts: coming back goes through "Cho học lại",
    // which closes the freeze. A stop has its own flow. Going into the pause is refused too: a student whose status was
    // changed behind the freeze (the Lark update) would otherwise be paused again and lose every session at night.
    if (
      request.to === 'tam_nghi' ||
      (from === 'tam_nghi' && request.to !== 'da_nghi')
    ) {
      // Locked first, so a freeze being made at the same moment is seen.
      await lockBalance(connection, request.id);
      const running = await connection.query
        .selectFrom('eduBaoLuu')
        .select('id')
        .where('hocVienId', '=', request.id)
        .where('trangThai', '=', FREEZE_ACTIVE)
        .executeTakeFirst();
      if (running) {
        throw eduError(
          'FAILED_PRECONDITION',
          'EDU_USE_RESUME_FLOW',
          'This student has a freeze that is not closed: close it from the freeze list first.',
          'trangThai',
        );
      }
    }
    if (
      request.to === 'da_nghi' &&
      (await stopNeedsDecision(connection, request.id))
    ) {
      throw eduError(
        'FAILED_PRECONDITION',
        'EDU_USE_STOP_FLOW',
        'This student still has sessions or a running freeze. Stop them from the freeze tab, which shows what is lost.',
        'trangThai',
      );
    }
    // The previous status is part of the predicate, so two writers cannot both succeed.
    const updated = await repository.updateMany({
      filter: (f) =>
        f.and([f.number('id').eq(request.id), f.string('trangThai').eq(from)]),
      values: { trangThai: request.to },
    });
    if (updated.updatedCount !== 1) {
      throw eduError(
        'FAILED_PRECONDITION',
        'EDU_CELL_CHANGED',
        'Someone else has just changed this cell. Reload and try again.',
        'trangThai',
      );
    }
    await recordStatusChange(connection.query, {
      hocVienId: request.id,
      coSoId: Number(student.coSoId),
      tuTrangThai: from,
      denTrangThai: request.to,
      lyDo: request.lyDo ?? null,
      ghiChu: request.ghiChu ?? null,
      nguon: request.nguon ?? 'giao_dien',
      nguoiThucHienId: userId,
    });
    await request.also?.(connection.query);
    return true;
  });
}

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of ['/hocVien/doiTrangThai', '/hocVien/lichSuTrangThai']) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );
    }

    router.post(
      '/hocVien/doiTrangThai',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Change the status of a student and record why',
        operationId: 'changeStudentStatus',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      describeAudit({
        resource: 'eduHocVien',
        action: 'changeStudentStatus',
        resolveTargets: auditedTargets,
      }),
      needs('edu.hocVien', 'manage'),
      apiValidator('json', ChangeInput),
      async (c) => {
        const input = c.req.valid('json');
        const changed = await changeStudentStatus(database, c, {
          id: input.id,
          to: input.trangThai,
          lyDo: input.lyDo,
          ghiChu: input.ghiChu,
        });
        noteAudit(c, 'eduHocVien', input.id, 'trangThai');
        return c.json({ data: { id: input.id, daDoi: changed } });
      },
    );

    router.post(
      '/hocVien/lichSuTrangThai',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'The status history of a student, newest first',
        operationId: 'listStudentStatusHistory',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      needs('edu.trangThaiHv', 'view'),
      apiValidator('json', HistoryInput),
      async (c) => {
        const input = c.req.valid('json');
        const repository = database
          .repository('eduHocVienTrangThai')
          .withPolicy(policyOf(c, 'eduHocVienTrangThai')) as unknown as {
          findMany(arg: unknown): Promise<unknown>;
          count(arg: unknown): Promise<number>;
        };
        const filter = buildFilter((f) =>
          f.number('hocVienId').eq(input.hocVienId),
        );
        const [rows, total] = await Promise.all([
          repository.findMany({
            filter,
            sort: buildSort((s) => s.field('id').desc()),
            limit: input.limit,
            offset: (input.trang - 1) * input.limit,
          }),
          repository.count({ filter }),
        ]);
        return c.json({
          data: {
            rows: Array.isArray(rows) ? rows : [],
            total: Number(total) || 0,
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
