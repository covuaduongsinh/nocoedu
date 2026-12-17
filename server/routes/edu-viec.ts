import { describeAudit } from '@nocobase/audit';
import { notificationServiceToken } from '@nocobase/app-plugin-notification/server';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { loggingToken } from '@nocobase/app-server/logging';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
} from '@nocobase/app-server/router';
import { databaseManagerToken, type RepositoryPolicy } from '@nocobase/db';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  VIEC_FILTERS,
  VIEC_HOME_LIMIT,
  VIEC_REASON_MAX,
  VIEC_TEXT_MAX,
  type ViecFilter,
} from '../../shared/edu-viec.js';
import { taskAssigneeIds } from '../edu/coach.js';
import { asText } from '../edu/names.js';
import { chunksOf, readAllRows, readRowsByIds } from '../edu/read-all.js';
import { notifyTaskAssigned } from '../edu/reminders.js';
import { todayVn } from '../edu/so-du.js';
import {
  compareViec,
  isExpired,
  isLate,
  showsIn,
  type ViecRow,
} from '../edu/viec.js';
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

const Id = z.coerce.number().int().positive();
const Day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((day) => {
    const date = new Date(`${day}T00:00:00Z`);
    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day
    );
  }, 'Not a calendar day.');

const CreateInput = z.object({
  noiDung: z.string().trim().min(1).max(VIEC_TEXT_MAX),
  coSoId: Id.nullish(),
  nguoiDuocGiaoId: z.string().trim().min(1).max(64).nullish(),
  hanXuLy: Day.nullish(),
  hocVienId: Id.nullish(),
  lopId: Id.nullish(),
  lienHeId: Id.nullish(),
});

const ListInput = z.object({
  loc: z.enum(VIEC_FILTERS).default('chua_xong'),
  trang: z.number().int().min(1).max(1000).default(1),
  limit: z.number().int().min(1).max(50).default(25),
  lienHeId: Id.optional(),
});

const CloseInput = z.object({
  id: Id,
  lyDo: z.string().trim().max(VIEC_REASON_MAX).optional(),
});

const ReopenInput = z.object({ id: Id });

const ResultSchema = z.object({}).passthrough();

/** Most tasks one person may see at once (their own and those of their scope); beyond it the list is refused. */
const MAX_TASKS = 5000;

const COLUMNS = [
  'id',
  'noiDung',
  'coSoId',
  'nguoiTaoId',
  'nguoiDuocGiaoId',
  'trangThai',
  'hanXuLy',
  'hocVienId',
  'lopId',
  'lienHeId',
  'ngayTao',
  'createdAt',
  'ngayXong',
  'xongLuc',
  'nguoiXongId',
  'lyDoXong',
] as const;

type Task = ViecRow & {
  readonly noiDung: string;
  readonly coSoId: number | null;
  readonly nguoiTaoId: string;
  readonly nguoiDuocGiaoId: string | null;
  readonly hocVienId: number | null;
  readonly lopId: number | null;
  readonly lienHeId: number | null;
  readonly createdAt: string;
  readonly xongLuc: string | null;
  readonly nguoiXongId: string | null;
  readonly lyDoXong: string | null;
};

const numberOrNull = (value: unknown): number | null =>
  value == null ? null : Number(value);
const textOrNull = (value: unknown): string | null =>
  value == null ? null : asText(value);
const timeText = (value: unknown): string =>
  value instanceof Date ? value.toISOString() : asText(value);

function toTask(row: Record<string, unknown>): Task {
  return {
    id: Number(row.id),
    noiDung: asText(row.noiDung),
    coSoId: numberOrNull(row.coSoId),
    nguoiTaoId: asText(row.nguoiTaoId),
    nguoiDuocGiaoId: textOrNull(row.nguoiDuocGiaoId),
    trangThai: asText(row.trangThai),
    hanXuLy: textOrNull(row.hanXuLy),
    hocVienId: numberOrNull(row.hocVienId),
    lopId: numberOrNull(row.lopId),
    lienHeId: numberOrNull(row.lienHeId),
    ngayTao: asText(row.ngayTao),
    createdAt: timeText(row.createdAt),
    ngayXong: textOrNull(row.ngayXong),
    xongLuc: row.xongLuc == null ? null : timeText(row.xongLuc),
    nguoiXongId: textOrNull(row.nguoiXongId),
    lyDoXong: textOrNull(row.lyDoXong),
  };
}

/**
 * The club's to-do list (E-01 of `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`). A task is seen by the person
 * who made it, the person it is given to, and whoever holds `edu.viec` `view` over its branch (the administrator every
 * task, a branch manager the tasks of their branches). A coach holds only `use`: their own tasks, made for themself.
 *
 * The text of a task is free text about families and staff: it is never written into the audit trail (no body is
 * captured), a log or a notification. The table is read with the structural query after the caller's rights were
 * checked here, because "made by me or given to me" is not a data scope.
 */
export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();
    const query = () => database.connection().query;

    for (const path of [
      '/viec/tao',
      '/viec/danhSach',
      '/viec/xong',
      '/viec/moLai',
      '/viec/nguoiNhan',
      '/viec/cuaToi',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 16 * 1024 }),
      );
    }

    const audit = (action: string) =>
      describeAudit({
        resource: 'eduViec',
        action,
        // The text and the reason are free text: never captured in the audit trail.
        captureBody: false,
        redact: { fields: ['noiDung', 'lyDo'] },
        resolveTargets: auditedTargets,
      });

    /** Every task the caller may see: made by them, given to them, or in the data scope of their `view`. */
    async function visibleTasks(
      userId: string,
      viewPolicy: RepositoryPolicy | undefined,
    ): Promise<Task[]> {
      const own = await query()
        .selectFrom('eduViec')
        .select([...COLUMNS])
        .where((eb) =>
          eb.or([
            eb('nguoiTaoId', '=', userId),
            eb('nguoiDuocGiaoId', '=', userId),
          ]),
        )
        .limit(MAX_TASKS + 1)
        .execute();
      const byId = new Map<number, Task>();
      for (const row of own) {
        const task = toTask(row);
        byId.set(task.id, task);
      }
      if (viewPolicy) {
        const scoped = await readAllRows(
          database,
          'eduViec',
          viewPolicy,
          undefined,
          MAX_TASKS,
        );
        const missing = scoped
          .map((row) => Number(row.id))
          .filter((id) => !byId.has(id));
        for (const part of chunksOf(missing, 500)) {
          const rows = await query()
            .selectFrom('eduViec')
            .select([...COLUMNS])
            .where('id', 'in', part)
            .execute();
          for (const row of rows) {
            const task = toTask(row);
            byId.set(task.id, task);
          }
        }
      }
      if (byId.size > MAX_TASKS) {
        throw eduError(
          'FAILED_PRECONDITION',
          'EDU_EXPORT_TOO_LARGE',
          `More than ${MAX_TASKS} tasks.`,
        );
      }
      return [...byId.values()];
    }

    /** One task the caller may see, or 404 (a task out of reach looks like one that does not exist). */
    async function visibleTask(
      id: number,
      userId: string,
      viewPolicy: RepositoryPolicy | undefined,
    ): Promise<Task> {
      const row = await query()
        .selectFrom('eduViec')
        .select([...COLUMNS])
        .where('id', '=', id)
        .executeTakeFirst();
      const notFound = eduError(
        'NOT_FOUND',
        'EDU_TASK_NOT_FOUND',
        'Record not found.',
      );
      if (!row) throw notFound;
      const task = toTask(row);
      if (task.nguoiTaoId === userId || task.nguoiDuocGiaoId === userId)
        return task;
      if (viewPolicy) {
        const inScope = await (
          database.repository('eduViec').withPolicy(viewPolicy) as unknown as {
            findOne(arg: unknown): Promise<unknown>;
          }
        ).findOne({ filter: { id } });
        if (inScope) return task;
      }
      throw notFound;
    }

    /**
     * Moves a task from one state to the other in one transaction: the state is read again inside it, so a task closed
     * twice at once is closed once (the second is refused).
     */
    async function moveTask(
      id: number,
      from: 'mo' | 'xong',
      patch: Record<string, unknown>,
    ): Promise<void> {
      await database.transaction(async (connection) => {
        const row = await connection.query
          .selectFrom('eduViec')
          .select('trangThai')
          .where('id', '=', id)
          .executeTakeFirst();
        if (!row || asText(row.trangThai) !== from) {
          throw eduError(
            'FAILED_PRECONDITION',
            from === 'mo' ? 'EDU_TASK_ALREADY_DONE' : 'EDU_TASK_NOT_DONE',
            from === 'mo'
              ? 'The task is already done.'
              : 'The task is still open.',
          );
        }
        await connection.query
          .updateTable('eduViec')
          .set(patch)
          .where('id', '=', id)
          .where('trangThai', '=', from)
          .execute();
      });
    }

    /** The task is saved either way: a notification that fails is logged with the id of the task only. */
    async function tellAssignee(task: {
      readonly id: number;
      readonly to: string;
      readonly hanXuLy: string | null;
    }): Promise<void> {
      if (!app.container.has(notificationServiceToken)) return;
      try {
        await notifyTaskAssigned(
          app.container.resolve(notificationServiceToken),
          task,
        );
      } catch {
        if (app.container.has(loggingToken))
          app.container
            .resolve(loggingToken)
            .getLogger('edu-viec')
            .warn(
              `Task ${task.id} was saved, but its assignee could not be notified.`,
            );
      }
    }

    /** `id` and `name` of staff accounts: nothing else of a user is read. */
    async function staffNames(
      ids: readonly string[],
    ): Promise<Map<string, string>> {
      const names = new Map<string, string>();
      for (const part of chunksOf([...new Set(ids)], 200)) {
        const users = await query()
          .selectFrom('user')
          .select(['id', 'name'])
          .where('id', 'in', part)
          .execute();
        for (const user of users) names.set(asText(user.id), asText(user.name));
      }
      return names;
    }

    router.post(
      '/viec/tao',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Add a task to the to-do list, for oneself or for somebody',
        operationId: 'createTask',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      audit('createTask'),
      needs('edu.viec', 'use'),
      apiValidator('json', CreateInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const today = todayVn();
        const assignee = input.nguoiDuocGiaoId ?? userId;
        const forSomebodyElse = assignee !== userId;

        // Resolved before the transaction opens: a policy lookup inside it would wait for a lock the transaction holds.
        const assignPolicy = forSomebodyElse
          ? await optionalPolicy(c, 'edu.viec', 'assign', 'eduViec')
          : undefined;
        if (forSomebodyElse && !assignPolicy) {
          throw eduError(
            'PERMISSION_DENIED',
            'EDU_TASK_ASSIGN_DENIED',
            'You may only make a task for yourself.',
            'nguoiDuocGiaoId',
          );
        }
        if (
          forSomebodyElse &&
          !(await taskAssigneeIds(database)).includes(assignee)
        ) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_TASK_ASSIGNEE_UNKNOWN',
            'A task is given to a member of staff.',
            'nguoiDuocGiaoId',
          );
        }
        if (input.hanXuLy && input.hanXuLy < today) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_TASK_DEADLINE_PAST',
            'The deadline is in the past.',
            'hanXuLy',
          );
        }
        // A task about an admissions contact belongs to the branch of that contact (so the managers who see the contact
        // are the managers who see the task); a contact out of the caller's scope is "not found" (G1, M13).
        let taskBranch = input.coSoId ?? null;
        if (input.lienHeId) {
          const policy = await requiredPolicy(
            c,
            'edu.tuyenSinh',
            'view',
            'eduLienHe',
          );
          const contact = await (
            database.repository('eduLienHe').withPolicy(policy) as unknown as {
              findOne(arg: unknown): Promise<Record<string, unknown> | null>;
            }
          ).findOne({ filter: { id: input.lienHeId } });
          if (!contact) {
            throw eduError(
              'NOT_FOUND',
              'EDU_CONTACT_NOT_FOUND',
              'Contact not found.',
              'lienHeId',
            );
          }
          const contactBranch = numberOrNull(contact.coSoId);
          if (
            input.coSoId != null &&
            contactBranch != null &&
            input.coSoId !== contactBranch
          ) {
            throw eduError(
              'INVALID_ARGUMENT',
              'EDU_TASK_BRANCH_MISMATCH',
              'The branch of the task is the branch of its contact.',
              'coSoId',
            );
          }
          taskBranch = contactBranch ?? taskBranch;
        }
        if (taskBranch) {
          const branch = await query()
            .selectFrom('eduCoSo')
            .select('id')
            .where('id', '=', taskBranch)
            .executeTakeFirst();
          if (!branch) {
            throw eduError(
              'INVALID_ARGUMENT',
              'EDU_BRANCH_NOT_FOUND',
              'The branch does not exist.',
              'coSoId',
            );
          }
        }
        // A link names a student or a class the caller sees; out of scope is "not found".
        if (input.hocVienId) {
          const policy = await requiredPolicy(
            c,
            'edu.hocVien',
            'view',
            'eduHocVien',
          );
          const student = await (
            database.repository('eduHocVien').withPolicy(policy) as unknown as {
              findOne(arg: unknown): Promise<unknown>;
            }
          ).findOne({ filter: { id: input.hocVienId } });
          if (!student) {
            throw eduError(
              'NOT_FOUND',
              'EDU_STUDENT_NOT_FOUND',
              'Record not found.',
              'hocVienId',
            );
          }
        }
        if (input.lopId) {
          const policy = await requiredPolicy(c, 'edu.lop', 'view', 'eduLop');
          const cls = await (
            database.repository('eduLop').withPolicy(policy) as unknown as {
              findOne(arg: unknown): Promise<unknown>;
            }
          ).findOne({ filter: { id: input.lopId } });
          if (!cls) {
            throw eduError(
              'NOT_FOUND',
              'EDU_CLASS_NOT_FOUND',
              'Record not found.',
              'lopId',
            );
          }
        }

        const usePolicy = policyOf(c, 'eduViec');
        const id = await database.transaction(async (connection) => {
          const created = await (
            connection
              .repository('eduViec')
              .withPolicy(assignPolicy ?? usePolicy) as unknown as {
              createOne(arg: unknown): Promise<{ record: { id: unknown } }>;
            }
          ).createOne({
            values: {
              noiDung: input.noiDung,
              coSoId: taskBranch,
              nguoiTaoId: userId,
              nguoiDuocGiaoId: assignee,
              trangThai: 'mo',
              hanXuLy: input.hanXuLy ?? null,
              hocVienId: input.hocVienId ?? null,
              lopId: input.lopId ?? null,
              lienHeId: input.lienHeId ?? null,
              ngayTao: today,
              createdAt: new Date(),
            },
          });
          const newId = Number(created.record.id);
          // A task given to somebody else must be in the scope of `assign`: a branch manager only in their branches.
          if (assignPolicy) {
            const inScope = await (
              connection
                .repository('eduViec')
                .withPolicy(assignPolicy) as unknown as {
                findOne(arg: unknown): Promise<unknown>;
              }
            ).findOne({ filter: { id: newId } });
            if (!inScope) {
              throw eduError(
                'PERMISSION_DENIED',
                'EDU_OUT_OF_SCOPE',
                'You may not give a task in this branch.',
                'coSoId',
              );
            }
          }
          return newId;
        });
        noteAudit(c, 'eduViec', id);
        // Only a task given to somebody else is news to its assignee (E-01 PR2).
        if (forSomebodyElse)
          await tellAssignee({
            id,
            to: assignee,
            hanXuLy: input.hanXuLy ?? null,
          });
        return c.json({ data: { id } }, 201);
      },
    );

    router.post(
      '/viec/danhSach',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'The to-do list of the caller, with the old tasks left out',
        operationId: 'listTasks',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      needs('edu.viec', 'use'),
      apiValidator('json', ListInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const today = todayVn();
        const viewPolicy = await optionalPolicy(
          c,
          'edu.viec',
          'view',
          'eduViec',
        );
        // The name of a contact shows only to who may see that contact (the policy of the admissions); a task keeps
        // showing to its author and assignee either way.
        const contactPolicy = await optionalPolicy(
          c,
          'edu.tuyenSinh',
          'view',
          'eduLienHe',
        );
        let tasks = await visibleTasks(userId, viewPolicy);
        if (input.lienHeId != null) {
          const seen = await readRowsByIds(
            database,
            'eduLienHe',
            contactPolicy,
            [input.lienHeId],
          );
          tasks = seen.has(input.lienHeId)
            ? tasks.filter((task) => task.lienHeId === input.lienHeId)
            : [];
        }
        const count = (filter: ViecFilter) =>
          tasks.filter((task) => showsIn(filter, task, today)).length;
        const shown = tasks
          .filter((task) => showsIn(input.loc, task, today))
          .sort(compareViec);
        const page = shown.slice(
          (input.trang - 1) * input.limit,
          input.trang * input.limit,
        );
        const names = await staffNames(
          page.flatMap((task) =>
            [task.nguoiTaoId, task.nguoiDuocGiaoId, task.nguoiXongId].filter(
              (id): id is string => Boolean(id),
            ),
          ),
        );
        const name = (id: string | null) =>
          id == null ? null : (names.get(id) ?? '');
        const contacts = await readRowsByIds(
          database,
          'eduLienHe',
          contactPolicy,
          page.flatMap((task) => (task.lienHeId ? [task.lienHeId] : [])),
        );
        return c.json({
          data: {
            rows: page.map((task) => ({
              ...task,
              // `null` for a contact the caller does not see (or that was deleted): the id alone opens nothing.
              lienHeId:
                task.lienHeId != null && contacts.has(task.lienHeId)
                  ? task.lienHeId
                  : null,
              tenLienHe:
                task.lienHeId != null && contacts.has(task.lienHeId)
                  ? asText(contacts.get(task.lienHeId)?.hoTen)
                  : null,
              tenNguoiTao: name(task.nguoiTaoId),
              tenNguoiDuocGiao: name(task.nguoiDuocGiaoId),
              tenNguoiXong: name(task.nguoiXongId),
              hetHan: isExpired(task, today),
              quaHan: isLate(task, today),
              cuaToi: task.nguoiDuocGiaoId === userId,
            })),
            tong: shown.length,
            dem: {
              chua_xong: count('chua_xong'),
              da_xong: count('da_xong'),
              tat_ca: tasks.length,
              het_han: tasks.filter((task) => isExpired(task, today)).length,
            },
          },
        });
      },
    );

    router.post(
      '/viec/cuaToi',
      describeRoute({
        tags: ['NocoEdu'],
        summary:
          'The open tasks given to the caller, for the home page, with the late and expired counts',
        operationId: 'myTasks',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      needs('edu.viec', 'use'),
      async (c) => {
        const userId = currentUserId(c);
        const today = todayVn();
        const rows = await query()
          .selectFrom('eduViec')
          .select([...COLUMNS])
          .where('nguoiDuocGiaoId', '=', userId)
          .where('trangThai', '=', 'mo')
          .limit(MAX_TASKS + 1)
          .execute();
        const mine = rows.map(toTask);
        const open = mine
          .filter((task) => showsIn('chua_xong', task, today))
          .sort(compareViec);
        return c.json({
          data: {
            tong: open.length,
            quaHan: open.filter((task) => isLate(task, today)).length,
            hetHan: mine.filter((task) => isExpired(task, today)).length,
            viec: open.slice(0, VIEC_HOME_LIMIT).map((task) => ({
              id: task.id,
              noiDung: task.noiDung,
              hanXuLy: task.hanXuLy,
              quaHan: isLate(task, today),
            })),
          },
        });
      },
    );

    router.post(
      '/viec/xong',
      describeRoute({
        tags: ['NocoEdu'],
        summary:
          'Mark a task done, with a short reason when it was typed by mistake',
        operationId: 'closeTask',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      audit('closeTask'),
      needs('edu.viec', 'use'),
      apiValidator('json', CloseInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const viewPolicy = await optionalPolicy(
          c,
          'edu.viec',
          'view',
          'eduViec',
        );
        const task = await visibleTask(input.id, userId, viewPolicy);
        await moveTask(task.id, 'mo', {
          trangThai: 'xong',
          ngayXong: todayVn(),
          xongLuc: new Date(),
          nguoiXongId: userId,
          lyDoXong: input.lyDo ? input.lyDo : null,
        });
        noteAudit(c, 'eduViec', task.id);
        return c.json({ data: { id: task.id } });
      },
    );

    router.post(
      '/viec/moLai',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Open a done task again',
        operationId: 'reopenTask',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      audit('reopenTask'),
      needs('edu.viec', 'use'),
      apiValidator('json', ReopenInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const viewPolicy = await optionalPolicy(
          c,
          'edu.viec',
          'view',
          'eduViec',
        );
        const task = await visibleTask(input.id, userId, viewPolicy);
        await moveTask(task.id, 'xong', {
          trangThai: 'mo',
          ngayXong: null,
          xongLuc: null,
          nguoiXongId: null,
          lyDoXong: null,
        });
        noteAudit(c, 'eduViec', task.id);
        return c.json({ data: { id: task.id } });
      },
    );

    router.post(
      '/viec/nguoiNhan',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Who the caller may give a task to',
        operationId: 'listTaskAssignees',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      needs('edu.viec', 'use'),
      async (c) => {
        const userId = currentUserId(c);
        const canAssign = Boolean(
          await optionalPolicy(c, 'edu.viec', 'assign', 'eduViec'),
        );
        const ids = canAssign
          ? [...new Set([userId, ...(await taskAssigneeIds(database))])]
          : [userId];
        const names = await staffNames(ids);
        return c.json({
          data: {
            giaoChoNguoiKhac: canAssign,
            nguoi: ids
              .map((id) => ({
                id,
                ten: names.get(id) ?? '',
                laToi: id === userId,
              }))
              .sort((a, b) =>
                a.laToi === b.laToi
                  ? a.ten.localeCompare(b.ten, 'vi')
                  : a.laToi
                    ? -1
                    : 1,
              ),
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
