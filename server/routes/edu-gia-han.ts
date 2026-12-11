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
import { buildFilter, buildSort } from '@nocobase/repository-input';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { RENEWAL_ANSWERS, RENEWAL_NOTE_MAX } from '../../shared/edu-gia-han.js';
import { balanceBand } from '../edu/can-thu.js';
import { portalLacksTrustedProxies, portalOn } from '../edu/cong-phu-huynh.js';
import { asText } from '../edu/names.js';
import type { Row } from '../edu/read-all.js';
import { todayVn } from '../edu/so-du.js';
import { closedWhenPortalOff } from './edu-cong-phu-huynh.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  policyOf,
  type EduEnv,
} from './edu-support.js';

/**
 * Renewal requests of parents, the staff's side (D4-05). Part of the parent portal: until `EDU_PARENT_PORTAL` is on,
 * these paths are not registered, so no screen shows the queue.
 *
 * Every route has `auth.required()` and the composite action `edu.giaHan` (`view` or `process`: administrator,
 * accountant, branch manager of their branches). A request outside the caller's scope is "not found".
 *
 * **Answering only records the answer.** No package, payment or balance is touched: those are made on the tuition
 * screens.
 */
const Id = z.coerce.number().int().positive();
const ListInput = z.object({
  trangThai: z.enum(['mo', 'da_xu_ly']).default('mo'),
  trang: z.number().int().min(1).max(1000).default(1),
  limit: z.number().int().min(1).max(100).default(25),
});
const ProcessInput = z.strictObject({
  id: Id,
  ketQua: z.enum(RENEWAL_ANSWERS),
  ghiChu: z.string().trim().max(RENEWAL_NOTE_MAX).optional(),
});

const declare = (summary: string, operationId: string) =>
  describeRoute({
    tags: ['NocoEdu'],
    summary,
    operationId,
    description: 'Only when EDU_PARENT_PORTAL is on.',
    responses: {
      '200': dataResponse(z.object({}).passthrough()),
      ...apiErrorResponses,
    },
  });

const iso = (value: unknown): string | null =>
  value == null ? null : new Date(value as string).toISOString();

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    if (!portalOn() || portalLacksTrustedProxies(app)) return new Hono();
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of ['/giaHan/danhSach', '/giaHan/xuLy']) {
      router.use(
        path,
        closedWhenPortalOff,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 8 * 1024 }),
      );
    }

    router.post(
      '/giaHan/danhSach',
      declare(
        'The renewal requests of parents the caller sees',
        'listRenewalRequests',
      ),
      needs('edu.giaHan', 'view'),
      apiValidator('json', ListInput),
      async (c) => {
        const { trangThai, trang, limit } = c.req.valid('json');
        const requests = database
          .repository('eduYeuCauGiaHan')
          .withPolicy(policyOf(c, 'eduYeuCauGiaHan')) as unknown as {
          findMany(input: unknown): Promise<Row[]>;
          count(input: unknown): Promise<number>;
        };
        const filter = buildFilter((f) =>
          trangThai === 'mo'
            ? f.string('trangThai').eq('moi')
            : f.or(
                RENEWAL_ANSWERS.map((answer) =>
                  f.string('trangThai').eq(answer),
                ),
              ),
        );
        // The open queue is answered oldest first; the answered ones are read newest first.
        const sort = buildSort((s) =>
          trangThai === 'mo' ? s.field('id').asc() : s.field('id').desc(),
        );
        const [rows, total] = await Promise.all([
          requests.findMany({
            filter,
            sort,
            limit,
            offset: (trang - 1) * limit,
          }),
          requests.count({ filter }),
        ]);
        // Only the students of the rows the caller's scope let through.
        const ids = [...new Set(rows.map((row) => Number(row.hocVienId)))];
        const students = ids.length
          ? await database
              .connection()
              .query.selectFrom('eduHocVien')
              .select(['id', 'ma', 'hoTen', 'soBuoiConLai'])
              .where('id', 'in', ids)
              .execute()
          : [];
        const byId = new Map(students.map((row) => [Number(row.id), row]));
        return c.json({
          data: {
            tong: Number(total) || 0,
            yeuCau: rows.map((row) => {
              const student = byId.get(Number(row.hocVienId));
              const soBuoiConLai = Number(student?.soBuoiConLai ?? 0);
              return {
                id: Number(row.id),
                hocVienId: Number(row.hocVienId),
                ma: asText(student?.ma),
                hoTen: asText(student?.hoTen),
                soBuoiConLai,
                dai: balanceBand(soBuoiConLai),
                trangThai: asText(row.trangThai),
                // The day in Vietnam it was sent.
                ngayGui: todayVn(new Date(row.createdAt as string)),
                xuLyLuc: iso(row.xuLyLuc),
                ghiChuXuLy: asText(row.ghiChuXuLy) || null,
              };
            }),
          },
        });
      },
    );

    router.post(
      '/giaHan/xuLy',
      declare(
        'Record the answer to a renewal request; sells nothing and records no payment',
        'processRenewalRequest',
      ),
      describeAudit({
        resource: 'eduYeuCauGiaHan',
        action: 'processRenewalRequest',
        resolveTargets: auditedTargets,
      }),
      needs('edu.giaHan', 'process'),
      apiValidator('json', ProcessInput),
      async (c) => {
        const { id, ketQua, ghiChu } = c.req.valid('json');
        const userId = currentUserId(c);
        const policy = policyOf(c, 'eduYeuCauGiaHan');
        await database.transaction(async (connection) => {
          const found = await connection
            .repository('eduYeuCauGiaHan')
            .withPolicy(policy)
            .findOne({ filter: { id } });
          if (!found)
            throw eduError(
              'NOT_FOUND',
              'EDU_RENEWAL_NOT_FOUND',
              'Request not found.',
            );
          // Conditional, so of two answers at the same moment only the first is kept.
          const { updatedCount } = await connection.query
            .updateTable('eduYeuCauGiaHan')
            .set({
              trangThai: ketQua,
              khoaMo: null,
              nguoiXuLyId: userId,
              ghiChuXuLy: ghiChu || null,
              xuLyLuc: new Date(),
            })
            .where('id', '=', id)
            .where('trangThai', '=', 'moi')
            .execute();
          if (Number(updatedCount) !== 1)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_RENEWAL_ALREADY_PROCESSED',
              'This request was answered already.',
            );
        });
        noteAudit(c, 'eduYeuCauGiaHan', id);
        return c.json({ data: { id, trangThai: ketQua } });
      },
    );

    return new Hono().route('/', router);
  }),
];
