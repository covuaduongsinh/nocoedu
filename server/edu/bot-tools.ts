import type {
  McpServerService,
  McpToolContext,
} from '@nocobase/app-plugin-mcp-server/server/tokens';
import { z } from 'zod';

import { isOpenLienHe } from '../../shared/edu-lien-he-status.js';
import { BOT_RESOURCE_ID } from './bot-resource.js';
import { allForgotten } from './buoi-quen.js';
import { staffIds } from './coach.js';
import { asText } from './names.js';
import { chunksOf } from './read-all.js';
import { todayVn } from './so-du.js';
import { compareViec } from './viec.js';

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
export function registerEduBotTools(mcp: McpServerService): (() => void)[] {
  return [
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
