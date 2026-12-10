import { randomUUID } from 'node:crypto';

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
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  PHAN_ANH_CACH_GIAI_QUYET_MAX,
  PHAN_ANH_KENH,
  PHAN_ANH_MUC_DO,
  PHAN_ANH_NGUYEN_NHAN,
  PHAN_ANH_NOI_DUNG_MAX,
  PHAN_ANH_TRANG_THAI,
} from '../../shared/edu-phan-anh.js';
import { refuseMergedParent } from '../edu/gop-trung-db.js';
import { asText, codeFromId } from '../edu/names.js';
import {
  complaintStats,
  deadline,
  isDowngrade,
  isOpen,
  isOverdue,
} from '../edu/phan-anh.js';
import { readAllRows, type Row } from '../edu/read-all.js';
import { todayVn } from '../edu/so-du.js';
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
 * Complaints of the families (D2-07). A complaint is opened by `/phanAnh/tao` (the number `PA00001` and the deadline are
 * worked out here), moved on by `/phanAnh/capNhat`, asked about by `/phanAnh/hoiHaiLong` and counted by
 * `/phanAnh/thongKe`. Every row is read through the policy of `edu.phanAnh`; a coach has none.
 */
const Id = z.coerce.number().int().positive();
const ResultSchema = z.object({}).passthrough();
const READ_MAX = 20_000;
const num = (value: unknown): number => Number(value);

const CreateInput = z.object({
  coSoId: Id,
  phuHuynhId: Id.nullish(),
  hocVienId: Id.nullish(),
  lopId: Id.nullish(),
  kenh: z.enum(PHAN_ANH_KENH),
  noiDung: z.string().trim().min(1).max(PHAN_ANH_NOI_DUNG_MAX),
  mucDo: z.enum(PHAN_ANH_MUC_DO).default('trung_binh'),
});

const UpdateInput = z.object({
  id: Id,
  trangThai: z.enum(PHAN_ANH_TRANG_THAI).optional(),
  mucDo: z.enum(PHAN_ANH_MUC_DO).optional(),
  nguyenNhan: z.enum(PHAN_ANH_NGUYEN_NHAN).nullish(),
  nguoiPhuTrachId: z.string().trim().min(1).max(64).nullish(),
  cachGiaiQuyet: z.string().trim().max(PHAN_ANH_CACH_GIAI_QUYET_MAX).nullish(),
});

const ListInput = z.object({
  trangThai: z.enum(['mo', ...PHAN_ANH_TRANG_THAI]).default('mo'),
  quaHan: z.boolean().optional(),
  coSoId: Id.optional(),
  /** Only the complaints about this student (the label on the student file). */
  hocVienId: Id.optional(),
  trang: z.number().int().min(1).max(1000).default(1),
  limit: z.number().int().min(1).max(100).default(25),
});

const SatisfactionInput = z.object({
  id: Id,
  diem: z.number().int().min(1).max(5),
});

const StatsInput = z.object({
  tu: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/u)
    .optional(),
  den: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/u)
    .optional(),
  coSoId: Id.optional(),
});

const asDate = (value: unknown): Date | null =>
  value == null ? null : new Date(value as string | number | Date);

/** One complaint as the page reads it, with the flag of the deadline. */
function present(row: Row, now: Date): Record<string, unknown> {
  const han = asDate(row.hanXuLy) ?? now;
  return {
    ...row,
    quaHan: isOverdue(
      {
        trangThai: asText(row.trangThai),
        hanXuLy: han,
        giaiQuyetLuc: asDate(row.giaiQuyetLuc),
      },
      now,
    ),
  };
}

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of [
      '/phanAnh/tao',
      '/phanAnh/capNhat',
      '/phanAnh/danhSach',
      '/phanAnh/chiTiet',
      '/phanAnh/hoiHaiLong',
      '/phanAnh/thongKe',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 16 * 1024 }),
      );
    }

    /** The complaint with this id, if the caller's scope shows it; 404 otherwise (a hidden one does not exist). */
    const find = async (c: Parameters<typeof policyOf>[0], id: number) => {
      const repository = database
        .repository('eduPhanAnh')
        .withPolicy(policyOf(c, 'eduPhanAnh')) as unknown as {
        findOne(arg: unknown): Promise<Row | null>;
      };
      const row = await repository.findOne({ filter: { id } });
      if (!row) {
        throw eduError('NOT_FOUND', 'EDU_COMPLAINT_NOT_FOUND', 'Not found.');
      }
      return row;
    };

    router.post(
      '/phanAnh/tao',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Open a complaint of a family',
        operationId: 'createComplaint',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      describeAudit({
        resource: 'eduPhanAnh',
        action: 'createComplaint',
        resolveTargets: auditedTargets,
      }),
      needs('edu.phanAnh', 'record'),
      apiValidator('json', CreateInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        // Resolved before the transaction opens: a policy lookup inside it would wait for a lock the transaction holds.
        const studentPolicy = input.hocVienId
          ? await requiredPolicy(c, 'edu.hocVien', 'view', 'eduHocVien')
          : undefined;
        const parentPolicy = input.phuHuynhId
          ? await requiredPolicy(c, 'edu.phuHuynh', 'view', 'eduPhuHuynh')
          : undefined;
        const complaintPolicy = policyOf(c, 'eduPhanAnh');
        const now = new Date();
        const placeholder = `PA${randomUUID().replace(/-/gu, '').slice(0, 12)}`;

        const id = await database.transaction(async (connection) => {
          if (studentPolicy && input.hocVienId) {
            const student = (await connection
              .repository('eduHocVien')
              .withPolicy(studentPolicy)
              .findOne({ filter: { id: input.hocVienId } })) as Row | null;
            if (!student || num(student.coSoId) !== input.coSoId) {
              throw eduError(
                'NOT_FOUND',
                'EDU_COMPLAINT_STUDENT_NOT_FOUND',
                'The student was not found in this branch.',
                'hocVienId',
              );
            }
          }
          if (parentPolicy && input.phuHuynhId) {
            const parent = await connection
              .repository('eduPhuHuynh')
              .withPolicy(parentPolicy)
              .findOne({ filter: { id: input.phuHuynhId } });
            if (!parent) {
              throw eduError(
                'NOT_FOUND',
                'EDU_COMPLAINT_PARENT_NOT_FOUND',
                'The parent was not found.',
                'phuHuynhId',
              );
            }
            await refuseMergedParent(connection, input.phuHuynhId);
          }
          const q = connection.query;
          await q
            .insertInto('eduPhanAnh')
            .values({
              ma: placeholder,
              coSoId: input.coSoId,
              phuHuynhId: input.phuHuynhId ?? null,
              hocVienId: input.hocVienId ?? null,
              lopId: input.lopId ?? null,
              kenh: input.kenh,
              noiDung: input.noiDung,
              mucDo: input.mucDo,
              trangThai: 'moi',
              ngay: todayVn(now),
              hanXuLy: deadline(now, input.mucDo),
              nguoiGhiId: userId,
              createdAt: now,
            })
            .execute();
          const made = await q
            .selectFrom('eduPhanAnh')
            .select('id')
            .where('ma', '=', placeholder)
            .executeTakeFirstOrThrow();
          const newId = num(made.id);
          await q
            .updateTable('eduPhanAnh')
            .set({ ma: codeFromId('PA', newId) })
            .where('id', '=', newId)
            .execute();
          // The branch must be one the caller may work in: a row out of scope is not visible to them.
          const visible = await connection
            .repository('eduPhanAnh')
            .withPolicy(complaintPolicy)
            .findOne({ filter: { id: newId } });
          if (!visible) {
            throw eduError(
              'PERMISSION_DENIED',
              'EDU_OUT_OF_SCOPE',
              'You may not record a complaint here.',
            );
          }
          return newId;
        });
        noteAudit(c, 'eduPhanAnh', id);
        return c.json({ data: { id, ma: codeFromId('PA', id) } }, 201);
      },
    );

    router.post(
      '/phanAnh/capNhat',
      describeRoute({
        tags: ['NocoEdu'],
        summary:
          'Move a complaint on: status, severity, cause, owner, resolution',
        operationId: 'updateComplaint',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      describeAudit({
        resource: 'eduPhanAnh',
        action: 'updateComplaint',
        resolveTargets: auditedTargets,
      }),
      needs('edu.phanAnh', 'record'),
      apiValidator('json', UpdateInput),
      async (c) => {
        const input = c.req.valid('json');
        const row = await find(c, input.id);
        const now = new Date();
        const patch: Record<string, unknown> = {};

        if (input.mucDo && input.mucDo !== asText(row.mucDo)) {
          // Only a person who holds `downgrade` lowers the severity (the administrator and the branch manager).
          if (isDowngrade(asText(row.mucDo), input.mucDo)) {
            await requiredPolicy(c, 'edu.phanAnh', 'downgrade', 'eduPhanAnh');
          } else {
            patch.nangCapLuc = now;
          }
          patch.mucDo = input.mucDo;
          patch.hanXuLy = deadline(asDate(row.createdAt) ?? now, input.mucDo);
        }
        if (input.nguyenNhan !== undefined) patch.nguyenNhan = input.nguyenNhan;
        if (input.nguoiPhuTrachId !== undefined)
          patch.nguoiPhuTrachId = input.nguoiPhuTrachId;
        if (input.cachGiaiQuyet !== undefined)
          patch.cachGiaiQuyet = input.cachGiaiQuyet || null;

        if (input.trangThai && input.trangThai !== asText(row.trangThai)) {
          const resolution =
            input.cachGiaiQuyet !== undefined
              ? input.cachGiaiQuyet
              : asText(row.cachGiaiQuyet);
          if (input.trangThai === 'da_giai_quyet') {
            if (!resolution) {
              throw eduError(
                'INVALID_ARGUMENT',
                'EDU_RESOLUTION_REQUIRED',
                'Say how the complaint was resolved.',
                'cachGiaiQuyet',
              );
            }
            patch.giaiQuyetLuc = now;
          } else if (input.trangThai === 'dong') {
            if (isOpen(asText(row.trangThai))) {
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_COMPLAINT_NOT_RESOLVED',
                'Resolve the complaint before closing it.',
                'trangThai',
              );
            }
          } else {
            // Reopened: it is being worked again, so it has no resolution time.
            patch.giaiQuyetLuc = null;
          }
          patch.trangThai = input.trangThai;
        }

        if (Object.keys(patch).length > 0) {
          await database
            .connection()
            .query.updateTable('eduPhanAnh')
            .set(patch)
            .where('id', '=', input.id)
            .execute();
        }
        noteAudit(c, 'eduPhanAnh', input.id);
        return c.json({ data: { id: input.id } });
      },
    );

    router.post(
      '/phanAnh/danhSach',
      describeRoute({
        tags: ['NocoEdu'],
        summary:
          "The complaints of the caller's branches, the most urgent first",
        operationId: 'listComplaints',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      needs('edu.phanAnh', 'view'),
      apiValidator('json', ListInput),
      async (c) => {
        const input = c.req.valid('json');
        const now = new Date();
        const all = (
          await readAllRows(
            database,
            'eduPhanAnh',
            policyOf(c, 'eduPhanAnh'),
            undefined,
            READ_MAX,
          )
        ).filter(
          (row) =>
            (!input.coSoId || num(row.coSoId) === input.coSoId) &&
            (!input.hocVienId || num(row.hocVienId) === input.hocVienId),
        );
        const shown = all
          .map((row) => present(row, now))
          .filter((row) =>
            input.trangThai === 'mo'
              ? isOpen(asText(row.trangThai))
              : row.trangThai === input.trangThai,
          )
          .filter(
            (row) => input.quaHan === undefined || row.quaHan === input.quaHan,
          )
          .sort(
            (a, b) =>
              (asDate(a.hanXuLy)?.getTime() ?? 0) -
              (asDate(b.hanXuLy)?.getTime() ?? 0),
          );
        const start = (input.trang - 1) * input.limit;
        return c.json({
          data: {
            rows: shown.slice(start, start + input.limit),
            total: shown.length,
            quaHan: all.filter(
              (row) =>
                isOpen(asText(row.trangThai)) && present(row, now).quaHan,
            ).length,
          },
        });
      },
    );

    router.post(
      '/phanAnh/chiTiet',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'One complaint with its timeline of talks',
        operationId: 'complaintDetail',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      needs('edu.phanAnh', 'view'),
      apiValidator('json', z.object({ id: Id })),
      async (c) => {
        const { id } = c.req.valid('json');
        const row = await find(c, id);
        const talks = await database
          .connection()
          .query.selectFrom('eduTuongTac')
          .select([
            'id',
            'kenh',
            'chieu',
            'ketQua',
            'loai',
            'diemHaiLong',
            'ngay',
            'createdAt',
          ])
          .where('phanAnhId', '=', id)
          .orderBy('id', 'asc')
          .execute();
        return c.json({
          data: { phanAnh: present(row, new Date()), tuongTac: talks },
        });
      },
    );

    router.post(
      '/phanAnh/hoiHaiLong',
      describeRoute({
        tags: ['NocoEdu'],
        summary: "Record the family's satisfaction with a resolved complaint",
        operationId: 'complaintSatisfaction',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      describeAudit({
        resource: 'eduPhanAnh',
        action: 'complaintSatisfaction',
        resolveTargets: auditedTargets,
      }),
      needs('edu.phanAnh', 'record'),
      apiValidator('json', SatisfactionInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const row = await find(c, input.id);
        if (isOpen(asText(row.trangThai))) {
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_COMPLAINT_NOT_RESOLVED',
            'Ask after the complaint is resolved.',
            'id',
          );
        }
        const now = new Date();
        await database.transaction(async (connection) => {
          const q = connection.query;
          await q
            .updateTable('eduPhanAnh')
            .set({ diemHaiLong: input.diem })
            .where('id', '=', input.id)
            .execute();
          await q
            .insertInto('eduTuongTac')
            .values({
              coSoId: num(row.coSoId),
              lienHeId: null,
              phuHuynhId: row.phuHuynhId == null ? null : num(row.phuHuynhId),
              hocVienId: row.hocVienId == null ? null : num(row.hocVienId),
              phanAnhId: input.id,
              kenh: 'goi',
              chieu: 'di',
              ketQua: 'lien_lac_duoc',
              loai: 'khao_sat',
              diemHaiLong: input.diem,
              noiDung: null,
              ngay: todayVn(now),
              gio: null,
              henLai: null,
              nguoiGhiId: userId,
              createdAt: now,
            })
            .execute();
        });
        noteAudit(c, 'eduPhanAnh', input.id);
        return c.json({ data: { id: input.id } });
      },
    );

    router.post(
      '/phanAnh/thongKe',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Complaints by cause, the share on time and the satisfaction',
        operationId: 'complaintStats',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      needs('edu.phanAnh', 'view'),
      apiValidator('json', StatsInput),
      async (c) => {
        const input = c.req.valid('json');
        const rows = (
          await readAllRows(
            database,
            'eduPhanAnh',
            policyOf(c, 'eduPhanAnh'),
            undefined,
            READ_MAX,
          )
        ).filter(
          (row) =>
            (!input.coSoId || num(row.coSoId) === input.coSoId) &&
            (!input.tu || asText(row.ngay) >= input.tu) &&
            (!input.den || asText(row.ngay) <= input.den),
        );
        return c.json({
          data: complaintStats(
            rows.map((row) => ({
              trangThai: asText(row.trangThai),
              nguyenNhan: asText(row.nguyenNhan) || null,
              hanXuLy: asDate(row.hanXuLy) ?? new Date(0),
              giaiQuyetLuc: asDate(row.giaiQuyetLuc),
              diemHaiLong:
                row.diemHaiLong == null ? null : num(row.diemHaiLong),
            })),
          ),
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
