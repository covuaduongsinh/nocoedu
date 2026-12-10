import type { OnlineAgentJson } from '@nocobase/app-plugin-agents/server/online-agent';
import {
  AuthorizationDeniedError,
  type AuthorizationContext,
} from '@nocobase/authorization/core';
import type { DatabaseManager } from '@nocobase/db';
import { buildFilter, buildSort } from '@nocobase/repository-input';
import { z } from 'zod';

import { HOC_VIEN_STATUSES } from '../../shared/edu-hoc-vien-status.js';
import { isOpenLienHe } from '../../shared/edu-lien-he-status.js';
import {
  generateEduReport,
  policiesForAuthz,
  readAllWithPolicy,
  ReportInput,
} from './bao-cao.js';
import { readNeedCollection } from './can-thu.js';
import { asText } from './names.js';
import { todayVn } from './so-du.js';

export const EDU_AGENT_TOOLS = [
  'edu_tim_hoc_vien',
  'edu_tra_cuu_lop',
  'edu_tuyen_sinh_han',
  'edu_can_thu_hoc_phi',
  'edu_bao_cao_tong_hop',
] as const;

export const EDU_AGENT_SYSTEM_PROMPT: string = [
  'Bạn là trợ lý vận hành NocoEdu cho trung tâm cờ vua.',
  'Chỉ sử dụng dữ liệu trả về từ các công cụ NocoEdu được cấp theo quyền của người dùng hiện tại; không tự suy diễn số liệu.',
  'Nếu công cụ báo không có quyền (403), hãy giải thích ngắn gọn rằng tài khoản hiện tại không có quyền xem loại dữ liệu này.',
  'Trả lời ngắn gọn, rõ ràng bằng tiếng Việt; định dạng số tiền theo VNĐ.',
].join('\n');

export interface EduToolContext {
  readonly authorization: AuthorizationContext;
}

export interface EduToolSpec {
  readonly name: (typeof EDU_AGENT_TOOLS)[number];
  readonly description: string;
  readonly inputSchema: z.ZodTypeAny;
  readonly execute: (
    rawInput: unknown,
    context: EduToolContext,
  ) => Promise<OnlineAgentJson>;
}

const StudentLookupInput = z.object({
  query: z.string().trim().max(100).optional(),
  coSoId: z.number().int().positive().optional(),
  lopId: z.number().int().positive().optional(),
  trangThai: z.enum(HOC_VIEN_STATUSES).optional(),
  limit: z.number().int().min(1).max(30).default(15),
});

const ClassLookupInput = z.object({
  coSoId: z.number().int().positive().optional(),
  trangThai: z.enum(['dang_mo', 'da_dong']).optional(),
  limit: z.number().int().min(1).max(50).default(25),
});

const AdmissionsLookupInput = z.object({
  chiDenHan: z.boolean().default(true),
  coSoId: z.number().int().positive().optional(),
  limit: z.number().int().min(1).max(30).default(20),
});

const TuitionCollectionInput = z.object({
  limit: z.number().int().min(1).max(30).default(20),
});

// The leaving reports stay out of the assistant (D2-06): why a family left is not for it.
const ReportSummaryInput = ReportInput.extend({
  loai: ReportInput.shape.loai.exclude(['roiBo', 'quayLai']),
  maxRows: z.number().int().min(1).max(100).default(50),
});

function deniedResult(message: string) {
  return {
    authorized: false as const,
    error: message,
  };
}

function maskPhone(phone: unknown): string | null {
  const raw = asText(phone).trim();
  if (!raw) return null;
  if (raw.length <= 4) return '****';
  return `${'*'.repeat(Math.max(4, raw.length - 4))}${raw.slice(-4)}`;
}

async function runAuthorized<T>(
  fn: () => Promise<T>,
): Promise<T | ReturnType<typeof deniedResult>> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof AuthorizationDeniedError) {
      return deniedResult('Bạn không có quyền xem dữ liệu này.');
    }
    throw error;
  }
}

/** Shared NocoEdu read-only lookup & reporting tools consumed by both OnlineAgent and MCP Server. */
export function createEduTools(
  database: DatabaseManager,
): readonly EduToolSpec[] {
  return [
    {
      name: 'edu_tim_hoc_vien',
      description:
        'Tra cứu danh sách học viên theo tên, mã, cơ sở, lớp hoặc trạng thái trong phạm vi quyền của người dùng.',
      inputSchema: StudentLookupInput,
      execute: (rawInput, context) =>
        runAuthorized(async () => {
          const input = StudentLookupInput.parse(rawInput);
          const policies = await policiesForAuthz(
            context.authorization,
            'edu.hocVien',
            'view',
          );
          const studentPolicy = policies.eduHocVien;
          if (!studentPolicy) {
            return deniedResult('Không có quyền xem học viên.');
          }
          const repo = database
            .repository('eduHocVien')
            .withPolicy(studentPolicy);
          const filter = buildFilter((f) => {
            const clauses = [];
            if (input.coSoId) clauses.push(f.number('coSoId').eq(input.coSoId));
            if (input.lopId) clauses.push(f.number('lopId').eq(input.lopId));
            if (input.trangThai) {
              clauses.push(f.string('trangThai').eq(input.trangThai));
            }
            if (input.query) {
              clauses.push(
                f.or([
                  f.string('ma').includes(input.query, { mode: 'insensitive' }),
                  f
                    .string('hoTen')
                    .includes(input.query, { mode: 'insensitive' }),
                ]),
              );
            }
            if (clauses.length === 0) return f.number('id').gt(0);
            return clauses.length === 1 ? clauses[0] : f.and(clauses);
          });
          const rows = await repo.findMany({
            filter,
            sort: buildSort((s) => s.field('id').asc()),
            limit: input.limit,
            offset: 0,
          });
          const total = await repo.count({ filter });
          return {
            authorized: true,
            total: Number(total) || 0,
            students: rows.map((r) => ({
              id: Number(r.id),
              ma: asText(r.ma),
              hoTen: asText(r.hoTen),
              namSinh: Number(r.namSinh),
              levelKey: asText(r.levelKey),
              trangThai: asText(r.trangThai),
              coSoId: Number(r.coSoId),
              lopId: r.lopId == null ? null : Number(r.lopId),
              soBuoiConLai: Number(r.soBuoiConLai ?? 0),
            })),
          };
        }),
    },

    {
      name: 'edu_tra_cuu_lop',
      description:
        'Tra cứu các lớp học trong phạm vi quyền của người dùng (theo cơ sở hoặc trạng thái lớp).',
      inputSchema: ClassLookupInput,
      execute: (rawInput, context) =>
        runAuthorized(async () => {
          const input = ClassLookupInput.parse(rawInput);
          const classPolicies = await policiesForAuthz(
            context.authorization,
            'edu.lop',
            'view',
          );
          const classPolicy = classPolicies.eduLop;
          if (!classPolicy) return deniedResult('Không có quyền xem lớp học.');
          const filter = buildFilter((f) => {
            const clauses = [];
            if (input.coSoId) clauses.push(f.number('coSoId').eq(input.coSoId));
            if (input.trangThai) {
              clauses.push(f.string('trangThai').eq(input.trangThai));
            }
            if (clauses.length === 0) return f.number('id').gt(0);
            return clauses.length === 1 ? clauses[0] : f.and(clauses);
          });
          const rows = await database
            .repository('eduLop')
            .withPolicy(classPolicy)
            .findMany({
              filter,
              sort: buildSort((s) => s.field('id').asc()),
              limit: input.limit,
              offset: 0,
            });
          return {
            authorized: true,
            classes: rows.map((r) => ({
              id: Number(r.id),
              ma: asText(r.ma),
              ten: asText(r.ten),
              coSoId: Number(r.coSoId),
              levelKey: asText(r.levelKey),
              trangThai: asText(r.trangThai),
            })),
          };
        }),
    },

    {
      name: 'edu_tuyen_sinh_han',
      description:
        'Xem danh sách liên hệ tuyển sinh đang chăm sóc hoặc đã đến hạn nhắc gọi lại hôm nay.',
      inputSchema: AdmissionsLookupInput,
      execute: (rawInput, context) =>
        runAuthorized(async () => {
          const input = AdmissionsLookupInput.parse(rawInput);
          const policies = await policiesForAuthz(
            context.authorization,
            'edu.tuyenSinh',
            'view',
          );
          const contactPolicy = policies.eduLienHe;
          if (!contactPolicy) {
            return deniedResult('Không có quyền xem dữ liệu tuyển sinh.');
          }
          const today = todayVn();
          const allRows = await readAllWithPolicy(
            database,
            'eduLienHe',
            contactPolicy,
          );
          const matched = allRows
            .filter((r) => {
              if (input.coSoId && Number(r.coSoId) !== input.coSoId) {
                return false;
              }
              const status = asText(r.trangThai);
              if (!isOpenLienHe(status)) {
                return false;
              }
              if (input.chiDenHan) {
                const due = asText(r.ngayNhac);
                return Boolean(due) && due <= today;
              }
              return true;
            })
            .sort((a, b) =>
              asText(a.ngayNhac).localeCompare(asText(b.ngayNhac)),
            );
          return {
            authorized: true,
            ngayThamChieu: today,
            total: matched.length,
            contacts: matched.slice(0, input.limit).map((r) => ({
              id: Number(r.id),
              hoTen: asText(r.hoTen),
              soDienThoai: maskPhone(r.soDienThoai),
              coSoId: Number(r.coSoId),
              kenh: r.kenh ? asText(r.kenh) : null,
              trangThai: asText(r.trangThai),
              ngayNhac: r.ngayNhac ? asText(r.ngayNhac) : null,
              ghiChu: r.ghiChu ? asText(r.ghiChu) : null,
            })),
          };
        }),
    },

    {
      name: 'edu_can_thu_hoc_phi',
      description:
        'Lấy danh sách học viên đang học có số buổi còn lại thấp hoặc âm cần thu học phí.',
      inputSchema: TuitionCollectionInput,
      execute: (rawInput, context) =>
        runAuthorized(async () => {
          const input = TuitionCollectionInput.parse(rawInput);
          await policiesForAuthz(
            context.authorization,
            'edu.thanhToan',
            'view',
          );
          const studentPolicies = await policiesForAuthz(
            context.authorization,
            'edu.hocVien',
            'view',
          );
          const studentPolicy = studentPolicies.eduHocVien;
          if (!studentPolicy) {
            return deniedResult('Không có quyền xem học viên.');
          }
          const { rows, total } = await readNeedCollection(
            database,
            studentPolicy,
            { limit: input.limit, offset: 0 },
          );
          return {
            authorized: true,
            total,
            students: rows.map((r) => ({
              id: Number(r.id),
              ma: asText(r.ma),
              hoTen: asText(r.hoTen),
              coSoId: Number(r.coSoId),
              lopId: r.lopId == null ? null : Number(r.lopId),
              soBuoiConLai: Number(r.soBuoiConLai ?? 0),
            })),
          };
        }),
    },

    {
      name: 'edu_bao_cao_tong_hop',
      description:
        'Chạy báo cáo tổng hợp NocoEdu (siSo, chuyenCan, sapHetBuoi, soDuAm, thieuDongY, nghiDai, doanhThu, loHongKienThuc) theo đúng quyền của người dùng.',
      inputSchema: ReportSummaryInput,
      execute: (rawInput, context) =>
        runAuthorized(async () => {
          const { maxRows, ...reportInput } =
            ReportSummaryInput.parse(rawInput);
          const report = await generateEduReport(
            database,
            context.authorization,
            reportInput,
          );
          return {
            authorized: true,
            loai: reportInput.loai,
            totalRows: report.rows.length,
            truncated: report.rows.length > maxRows,
            columns: report.columns.map((col) => ({
              key: col.key,
              label: col.label,
            })),
            rows: report.rows.slice(0, maxRows),
          };
        }),
    },
  ];
}
