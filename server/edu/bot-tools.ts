import type {
  McpServerService,
  McpToolContext,
} from '@nocobase/app-plugin-mcp-server/server/tokens';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  ApiError,
  executeIdempotentMutation,
} from '@nocobase/app-server/router';
import type { DatabaseConnection } from '@nocobase/db';
import { z } from 'zod';

import { isOpenLienHe } from '../../shared/edu-lien-he-status.js';
import { VIEC_REASON_MAX, VIEC_TEXT_MAX } from '../../shared/edu-viec.js';
import { BOT_RESOURCE_ID } from './bot-resource.js';
import { allForgotten } from './buoi-quen.js';
import { staffIds } from './coach.js';
import { asText } from './names.js';
import { chunksOf } from './read-all.js';
import { todayVn } from './so-du.js';
import { compareViec } from './viec.js';
import { Day, moveTaskState, tellAssignee, tellCreator } from './viec-ghi.js';

/** What the AI assistant account may call over MCP (PLAN-DSC-EDU-MAUSBOT-17). Not offered to the in-app agent. */
export const EDU_BOT_READ_TOOLS = [
  'edu_bot_tinh_hinh',
  'edu_bot_viec',
  'edu_bot_nguoi_nhan',
] as const;

const DEFAULT_TASKS = 20;
const MAX_LISTED_TASKS = 50;

const NoInput = z.strictObject({});
const TaskListInput = z.strictObject({
  limit: z.number().int().min(1).max(MAX_LISTED_TASKS).default(DEFAULT_TASKS),
});

export const EDU_BOT_WRITE_TOOLS = [
  'edu_bot_tao_viec',
  'edu_bot_xong_viec',
] as const;

/** Most tasks the assistant makes in one Vietnam day. */
export const BOT_TASKS_PER_DAY = 30;

/** The `eduBoDem` row counting the tasks the assistant made on the Vietnam day of `now`. */
export const botDayKey = (now: Date): string =>
  `BOT-${todayVn(now).replaceAll('-', '')}`;

const IdempotencyKey = z
  .string()
  .max(64)
  .describe(
    'Mỗi yêu cầu mới một khóa `<mili giây>.<uuid v4>`; gửi lại giữ nguyên.',
  );
const CreateTaskInput = z.strictObject({
  noiDung: z.string().trim().min(1).max(VIEC_TEXT_MAX),
  nguoiNhanId: z.string().trim().min(1).max(64),
  hanXuLy: Day.nullish(),
  coSoId: z.number().int().positive().nullish(),
  idempotencyKey: IdempotencyKey,
});
const CloseTaskInput = z.strictObject({
  id: z.number().int().positive(),
  ketQua: z.string().trim().max(VIEC_REASON_MAX),
  idempotencyKey: IdempotencyKey,
});

/** A rule of a writing tool that was not met; thrown inside the transaction so nothing is kept. */
class BotRefusal extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/**
 * One write of the assistant: run once per operation key, in one transaction, with the `write` grant asked again on a
 * retry. A new write leaves the tool and the task id in the audit trail, never the text.
 */
async function writeOnce(
  context: McpToolContext,
  tool: (typeof EDU_BOT_WRITE_TOOLS)[number],
  key: string,
  input: Record<string, unknown>,
  execute: (connection: DatabaseConnection) => Promise<{ id: number }>,
) {
  const authorize = async () => {
    if (await botDenied(context, 'write'))
      throw new BotRefusal('PERMISSION_DENIED');
  };
  try {
    const { data, replayed } = await executeIdempotentMutation({
      connection: context.database.connection(),
      key,
      principal: context.idempotencyPrincipal ?? context.userId,
      operation: `edu.bot.${tool}`,
      input,
      authorize,
      authorizeReplay: authorize,
      execute,
    });
    if (!replayed) {
      context.noteAuditTarget?.({ collection: 'eduViec', key: data.id });
      context.noteAuditTarget?.({ collection: 'mcpTool', key: tool });
    }
    return { ok: true as const, id: data.id, replayed };
  } catch (error) {
    if (error instanceof BotRefusal)
      return { ok: false as const, code: error.code };
    if (error instanceof ApiError)
      return { ok: false as const, code: error.reason };
    throw error;
  }
}

/** The counter row of the day exists before the write transaction, which then only locks and raises it. */
async function ensureDayCounter(
  context: McpToolContext,
  khoa: string,
): Promise<void> {
  const q = context.database.connection().query;
  const read = () =>
    q
      .selectFrom('eduBoDem')
      .select('khoa')
      .where('khoa', '=', khoa)
      .executeTakeFirst();
  if (await read()) return;
  try {
    await q.insertInto('eduBoDem').values({ khoa, giaTri: 0 }).execute();
  } catch (error) {
    // Another request made it first.
    if (!(await read())) throw error;
  }
}

async function createTask(
  context: McpToolContext,
  app: Pick<AppPluginApplication, 'container'>,
  { idempotencyKey, ...input }: z.infer<typeof CreateTaskInput>,
) {
  const denied = await botDenied(context, 'write');
  if (denied) return denied;
  const now = new Date();
  const today = todayVn(now);
  const khoa = botDayKey(now);
  await ensureDayCounter(context, khoa);
  // Read before the transaction opens: a second connection inside it would wait for the lock it holds.
  const staff = await staffIds(context.database);
  const task = {
    noiDung: input.noiDung,
    nguoiNhanId: input.nguoiNhanId,
    hanXuLy: input.hanXuLy ?? null,
    coSoId: input.coSoId ?? null,
  };
  const answer = await writeOnce(
    context,
    'edu_bot_tao_viec',
    idempotencyKey,
    task,
    async (connection) => {
      const q = connection.query;
      if (
        task.nguoiNhanId === context.userId ||
        !staff.includes(task.nguoiNhanId)
      )
        throw new BotRefusal('EDU_TASK_ASSIGNEE_UNKNOWN');
      if (task.hanXuLy && task.hanXuLy < today)
        throw new BotRefusal('EDU_TASK_DEADLINE_PAST');
      if (task.coSoId != null) {
        const branch = await q
          .selectFrom('eduCoSo')
          .select('id')
          .where('id', '=', task.coSoId)
          .executeTakeFirst();
        if (!branch) throw new BotRefusal('EDU_BRANCH_NOT_FOUND');
      }
      // The write takes the row lock first, so two requests cannot both read 29.
      await q
        .updateTable('eduBoDem')
        .set({ khoa })
        .where('khoa', '=', khoa)
        .execute();
      const counter = await q
        .selectFrom('eduBoDem')
        .select('giaTri')
        .where('khoa', '=', khoa)
        .executeTakeFirstOrThrow();
      const made = Number(counter.giaTri);
      if (made >= BOT_TASKS_PER_DAY) throw new BotRefusal('EDU_BOT_TASK_LIMIT');
      await q
        .updateTable('eduBoDem')
        .set({ giaTri: made + 1 })
        .where('khoa', '=', khoa)
        .execute();
      const created = await (
        connection.repository('eduViec') as unknown as {
          createOne(arg: unknown): Promise<{ record: { id: unknown } }>;
        }
      ).createOne({
        values: {
          noiDung: task.noiDung,
          coSoId: task.coSoId,
          nguoiTaoId: context.userId,
          nguoiDuocGiaoId: task.nguoiNhanId,
          trangThai: 'mo',
          hanXuLy: task.hanXuLy,
          hocVienId: null,
          lopId: null,
          lienHeId: null,
          ngayTao: today,
          createdAt: now,
        },
      });
      return { id: Number(created.record.id) };
    },
  );
  if (answer.ok && !answer.replayed)
    await tellAssignee(app, {
      id: answer.id,
      to: task.nguoiNhanId,
      hanXuLy: task.hanXuLy,
    });
  return answer;
}

/** Closes a task given to the assistant. One it only made, for somebody else, looks like one that does not exist. */
async function closeOwnTask(
  context: McpToolContext,
  app: Pick<AppPluginApplication, 'container'>,
  { idempotencyKey, ...input }: z.infer<typeof CloseTaskInput>,
) {
  const denied = await botDenied(context, 'write');
  if (denied) return denied;
  let creator = '';
  const xongLuc = new Date();
  const answer = await writeOnce(
    context,
    'edu_bot_xong_viec',
    idempotencyKey,
    input,
    async (connection) => {
      const row = await connection.query
        .selectFrom('eduViec')
        .select('nguoiTaoId')
        .where('id', '=', input.id)
        .where('nguoiDuocGiaoId', '=', context.userId)
        .executeTakeFirst();
      if (!row) throw new BotRefusal('EDU_TASK_NOT_FOUND');
      creator = asText(row.nguoiTaoId);
      const moved = await moveTaskState(connection, input.id, 'mo', {
        trangThai: 'xong',
        ngayXong: todayVn(),
        xongLuc,
        nguoiXongId: context.userId,
        lyDoXong: input.ketQua || null,
      });
      if (!moved) throw new BotRefusal('EDU_TASK_ALREADY_DONE');
      return { id: input.id };
    },
  );
  if (answer.ok && !answer.replayed && creator !== context.userId)
    await tellCreator(app, { id: answer.id, to: creator, xongLuc });
  return answer;
}

/** The refusal of a tool whose caller (account and key scope together) does not hold `edu.bot` for the action. */
export async function botDenied(
  context: McpToolContext,
  action: 'read' | 'write',
): Promise<{ ok: false; code: 'PERMISSION_DENIED' } | undefined> {
  const allowed = await context.authorization.can({
    resource: { type: 'settings', id: BOT_RESOURCE_ID },
    action,
  });
  return allowed ? undefined : { ok: false, code: 'PERMISSION_DENIED' };
}

/** Counts only, per branch (`coSoId` null: what belongs to the whole club). */
async function summary(context: McpToolContext) {
  const q = context.database.connection().query;
  const now = new Date();
  const today = todayVn(now);
  const branches = new Map<
    number | null,
    { lienHeDenHan: number; buoiChuaDiemDanh: number; viecQuaHan: number }
  >();
  const at = (value: unknown) => {
    const id = value == null ? null : Number(value);
    let row = branches.get(id);
    if (!row) {
      row = { lienHeDenHan: 0, buoiChuaDiemDanh: 0, viecQuaHan: 0 };
      branches.set(id, row);
    }
    return row;
  };
  for (const branch of await q.selectFrom('eduCoSo').select('id').execute())
    at(branch.id);
  // `ngayNhac` and `hanXuLy` are text: compared here, not in the database.
  const contacts = await q
    .selectFrom('eduLienHe')
    .select(['coSoId', 'trangThai', 'ngayNhac'])
    .execute();
  for (const contact of contacts) {
    const day = asText(contact.ngayNhac);
    if (isOpenLienHe(asText(contact.trangThai)) && day && day <= today)
      at(contact.coSoId).lienHeDenHan += 1;
  }
  for (const session of await allForgotten(q, now))
    at(session.coSoId).buoiChuaDiemDanh += 1;
  const tasks = await q
    .selectFrom('eduViec')
    .select(['coSoId', 'hanXuLy'])
    .where('trangThai', '=', 'mo')
    .execute();
  for (const task of tasks) {
    const deadline = asText(task.hanXuLy);
    if (deadline && deadline < today) at(task.coSoId).viecQuaHan += 1;
  }
  return {
    ok: true,
    ngay: today,
    coSo: [...branches].map(([coSoId, counts]) => ({ coSoId, ...counts })),
  };
}

/** The open tasks given to the caller, however old. A student is named by code only, a contact not at all. */
async function ownTasks(context: McpToolContext, limit: number) {
  const q = context.database.connection().query;
  const rows = await q
    .selectFrom('eduViec')
    .select([
      'id',
      'noiDung',
      'hanXuLy',
      'ngayTao',
      'createdAt',
      'coSoId',
      'hocVienId',
      'lienHeId',
    ])
    .where('nguoiDuocGiaoId', '=', context.userId)
    .where('trangThai', '=', 'mo')
    .execute();
  const tasks = rows
    .map((row) => ({
      noiDung: asText(row.noiDung),
      coSoId: row.coSoId == null ? null : Number(row.coSoId),
      hocVienId: row.hocVienId == null ? null : Number(row.hocVienId),
      coLienHe: row.lienHeId != null,
      id: Number(row.id),
      trangThai: 'mo',
      hanXuLy: row.hanXuLy == null ? null : asText(row.hanXuLy),
      ngayTao: asText(row.ngayTao),
      createdAt:
        row.createdAt instanceof Date
          ? row.createdAt.toISOString()
          : asText(row.createdAt),
      ngayXong: null,
    }))
    .sort(compareViec);
  const page = tasks.slice(0, limit);
  const codes = new Map<number, string>();
  const studentIds = page.flatMap((task) =>
    task.hocVienId == null ? [] : [task.hocVienId],
  );
  for (const part of chunksOf([...new Set(studentIds)], 200)) {
    const students = await q
      .selectFrom('eduHocVien')
      .select(['id', 'ma'])
      .where('id', 'in', part)
      .execute();
    for (const student of students)
      codes.set(Number(student.id), asText(student.ma));
  }
  return {
    ok: true,
    tong: tasks.length,
    viec: page.map((task) => ({
      id: task.id,
      noiDung: task.noiDung,
      hanXuLy: task.hanXuLy,
      ngayTao: task.ngayTao,
      coSoId: task.coSoId,
      maHocVien:
        task.hocVienId == null ? null : (codes.get(task.hocVienId) ?? null),
      coLienHe: task.coLienHe,
    })),
  };
}

/** Who the assistant may give a task to: the staff, never itself. `id` and name of a staff account only. */
async function assignees(context: McpToolContext) {
  const ids = (await staffIds(context.database)).filter(
    (id) => id !== context.userId,
  );
  const people: { id: string; ten: string }[] = [];
  for (const part of chunksOf(ids, 200)) {
    const users = await context.database
      .connection()
      .query.selectFrom('user')
      .select(['id', 'name'])
      .where('id', 'in', part)
      .execute();
    for (const user of users)
      people.push({ id: asText(user.id), ten: asText(user.name) });
  }
  people.sort((a, b) => a.ten.localeCompare(b.ten, 'vi'));
  return { ok: true, nguoi: people };
}

/** Registers the tools of the AI assistant with the MCP server; answers the functions that take them off again. */
export function registerEduBotTools(
  mcp: McpServerService,
  app: Pick<AppPluginApplication, 'container'>,
): (() => void)[] {
  return [
    mcp.registerTool('edu_bot_tao_viec', {
      description:
        'Giao một việc cho một nhân sự (không giao cho chính trợ lý); tối đa 30 việc mỗi ngày.',
      readOnlyHint: false,
      inputSchema: CreateTaskInput,
      execute: (input, context) => createTask(context, app, input),
    }),
    mcp.registerTool('edu_bot_xong_viec', {
      description:
        'Đóng một việc đang giao cho chính trợ lý, kèm kết quả ngắn.',
      readOnlyHint: false,
      inputSchema: CloseTaskInput,
      execute: (input, context) => closeOwnTask(context, app, input),
    }),
    mcp.registerTool('edu_bot_tinh_hinh', {
      description:
        'Số liên hệ đến hạn gọi lại, buổi chưa điểm danh và việc quá hạn theo từng cơ sở (chỉ số đếm).',
      readOnlyHint: true,
      inputSchema: NoInput,
      execute: async (_input, context) =>
        (await botDenied(context, 'read')) ?? summary(context),
    }),
    mcp.registerTool('edu_bot_viec', {
      description:
        'Các việc chưa xong đang giao cho chính trợ lý; học viên chỉ hiện bằng mã.',
      readOnlyHint: true,
      inputSchema: TaskListInput,
      execute: async (input, context) =>
        (await botDenied(context, 'read')) ?? ownTasks(context, input.limit),
    }),
    mcp.registerTool('edu_bot_nguoi_nhan', {
      description:
        'Danh sách nhân sự (mã tài khoản và tên) có thể được giao việc.',
      readOnlyHint: true,
      inputSchema: NoInput,
      execute: async (_input, context) =>
        (await botDenied(context, 'read')) ?? assignees(context),
    }),
  ];
}
