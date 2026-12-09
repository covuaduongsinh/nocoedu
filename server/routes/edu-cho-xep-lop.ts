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

import {
  WAITING,
  WAITING_SOURCES,
  addToWaitingList,
  placeFromWaitingList,
} from '../edu/cho-xep-lop.js';
import { cleanText } from '../edu/kien-thuc.js';
import { asText } from '../edu/names.js';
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
 * The waiting list (L4-3 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): "Chờ xếp lớp" is the waiting
 * list. `/choXepLop/danhSach` lists the students with that status and no class, by branch and level, with where each one
 * came from and since when; `/choXepLop/them` puts a student on it (`edu.choXepLop` `manage`); `/choXepLop/xepLop` places
 * one in a class of his branch through the status history. Nothing here touches money. Every write needs an
 * `Idempotency-Key`.
 */
const Id = z.coerce.number().int().positive();

const ListInput = z.object({
  coSoId: Id.optional(),
  levelKey: z.string().trim().min(1).max(16).optional(),
  trang: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

const AddInput = z.object({
  hocVienId: Id,
  nguon: z.enum(WAITING_SOURCES).default('nhap_tay'),
  ghiChu: z.string().trim().max(500).optional(),
});

const PlaceInput = z.object({ hocVienId: Id, lopId: Id });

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
      '/choXepLop/*',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 8 * 1024 }),
    );

    router.post(
      '/choXepLop/danhSach',
      declare('List the students waiting for a class', 'listWaiting'),
      needs('edu.choXepLop', 'view'),
      apiValidator('json', ListInput),
      async (c) => {
        const input = c.req.valid('json');
        const studentPolicy = await requiredPolicy(
          c,
          'edu.hocVien',
          'view',
          'eduHocVien',
        );
        const repository = database
          .repository('eduHocVien')
          .withPolicy(studentPolicy) as unknown as {
          findMany(arg: unknown): Promise<unknown>;
          count(arg: unknown): Promise<number>;
        };
        const filter = buildFilter((f) => {
          const parts = [
            f.string('trangThai').eq('cho_xep_lop'),
            f.number('lopId').empty(),
            ...(input.coSoId ? [f.number('coSoId').eq(input.coSoId)] : []),
            ...(input.levelKey
              ? [f.string('levelKey').eq(input.levelKey)]
              : []),
          ];
          return f.and(parts);
        });
        const [list, total] = await Promise.all([
          repository.findMany({
            filter,
            sort: buildSort((s) => s.field('id').asc()),
            limit: input.limit,
            offset: (input.trang - 1) * input.limit,
          }),
          repository.count({ filter }),
        ]);
        const students = (Array.isArray(list) ? list : []) as Record<
          string,
          unknown
        >[];
        const entries =
          students.length === 0
            ? []
            : await database
                .connection()
                .query.selectFrom('eduChoXepLop')
                .select(['hocVienId', 'nguon', 'ngayVaoCho', 'ghiChu'])
                .where(
                  'hocVienId',
                  'in',
                  students.map((row) => Number(row.id)),
                )
                .where('trangThai', '=', WAITING)
                .orderBy('id')
                .execute();
        const byStudent = new Map(
          entries.map((row) => [Number(row.hocVienId), row]),
        );
        return c.json({
          data: {
            tong: Number(total) || 0,
            rows: students.map((row) => {
              const entry = byStudent.get(Number(row.id));
              return {
                id: Number(row.id),
                ma: asText(row.ma),
                hoTen: asText(row.hoTen),
                levelKey: asText(row.levelKey),
                coSoId: Number(row.coSoId),
                // A student who was already waiting before this list existed has no row: the source is unknown.
                nguon: entry ? asText(entry.nguon) : null,
                ngayVaoCho: entry ? asText(entry.ngayVaoCho) : null,
                ghiChu: entry && entry.ghiChu ? asText(entry.ghiChu) : null,
              };
            }),
          },
        });
      },
    );

    router.post(
      '/choXepLop/them',
      declare('Put a student on the waiting list', 'addWaiting'),
      describeAudit({
        resource: 'eduChoXepLop',
        action: 'create',
        resolveTargets: auditedTargets,
      }),
      needs('edu.choXepLop', 'manage'),
      apiValidator('json', AddInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        const studentPolicy = await requiredPolicy(
          c,
          'edu.hocVien',
          'view',
          'eduHocVien',
        );
        const result = await executeIdempotentMutation<{
          id: number;
          hocVienId: number;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'choXepLop/them',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.choXepLop', 'manage', 'eduChoXepLop');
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
            const added = await addToWaitingList(transaction, {
              student: {
                id: input.hocVienId,
                coSoId: Number(student.coSoId),
                lopId:
                  student.lopId === null || student.lopId === undefined
                    ? null
                    : Number(student.lopId),
                trangThai: asText(student.trangThai),
              },
              nguon: input.nguon,
              ghiChu: input.ghiChu ? cleanText(input.ghiChu, 500) : undefined,
              userId,
            });
            return { id: added.id, hocVienId: input.hocVienId };
          },
        });
        noteAudit(c, 'eduChoXepLop', result.data.id);
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data }, result.replayed ? 200 : 201);
      },
    );

    router.post(
      '/choXepLop/xepLop',
      declare('Place a waiting student in a class', 'placeWaiting'),
      describeAudit({
        resource: 'eduChoXepLop',
        action: 'place',
        resolveTargets: auditedTargets,
      }),
      needs('edu.choXepLop', 'manage'),
      apiValidator('json', PlaceInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = idempotencyKey(c.req.header('idempotency-key'));
        const studentPolicy = await requiredPolicy(
          c,
          'edu.hocVien',
          'view',
          'eduHocVien',
        );
        const result = await executeIdempotentMutation<{
          hocVienId: number;
          lopId: number;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'choXepLop/xepLop',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.choXepLop', 'manage', 'eduChoXepLop');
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
            await placeFromWaitingList(transaction, {
              student: {
                id: input.hocVienId,
                coSoId: Number(student.coSoId),
                trangThai: asText(student.trangThai),
              },
              lopId: input.lopId,
              userId,
            });
            return { hocVienId: input.hocVienId, lopId: input.lopId };
          },
        });
        noteAudit(c, 'eduHocVien', result.data.hocVienId, 'trangThai');
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data });
      },
    );

    return new Hono().route('/', router);
  }),
];
