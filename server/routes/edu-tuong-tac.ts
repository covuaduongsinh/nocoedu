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

import { refuseMergedParent } from '../edu/gop-trung-db.js';
import { recordContactStatus } from '../edu/lien-he-lich-su.js';
import { asText } from '../edu/names.js';
import { todayVn } from '../edu/so-du.js';
import {
  checkTuongTac,
  nextContactStatus,
  TuongTacGhiInput,
} from '../edu/tuong-tac.js';
import { readRenewalCycles } from '../edu/chu-ky-tai-tuc.js';
import { isOpenLienHe } from '../../shared/edu-lien-he-status.js';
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

const Id = z.coerce.number().int().positive();

const ListInput = z.object({
  lienHeId: Id.optional(),
  phuHuynhId: Id.optional(),
  trang: z.number().int().min(1).max(1000).default(1),
  limit: z.number().int().min(1).max(50).default(20),
});

const ResultSchema = z.object({}).passthrough();

const rows = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? (value as Record<string, unknown>[]) : [];

/**
 * The care log of D2-01. A talk with a prospect or a parent is added by `/tuongTac/ghi` (the only way in: the branch is
 * worked out here and the author is the signed-in user) and read by `/tuongTac/danhSach`. The log only grows.
 */
export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of ['/tuongTac/ghi', '/tuongTac/danhSach']) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 16 * 1024 }),
      );
    }

    router.post(
      '/tuongTac/ghi',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Record a care interaction with a prospect or a parent',
        operationId: 'recordInteraction',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      describeAudit({
        resource: 'eduTuongTac',
        action: 'recordInteraction',
        resolveTargets: auditedTargets,
      }),
      needs('edu.chamSoc', 'record'),
      apiValidator('json', TuongTacGhiInput),
      async (c) => {
        const input = c.req.valid('json');
        const today = todayVn();
        const failure = checkTuongTac(input, today);
        if (failure) {
          throw eduError(
            'INVALID_ARGUMENT',
            failure.reason,
            'The interaction is not valid.',
            failure.field,
          );
        }
        const userId = currentUserId(c);
        const logPolicy = policyOf(c, 'eduTuongTac');
        // Resolved before the transaction opens: a policy lookup inside it would wait for a lock the transaction holds.
        const contactPolicy = input.lienHeId
          ? await requiredPolicy(c, 'edu.tuyenSinh', 'view', 'eduLienHe')
          : undefined;
        const parentPolicy = input.phuHuynhId
          ? await requiredPolicy(c, 'edu.phuHuynh', 'view', 'eduPhuHuynh')
          : undefined;
        const studentPolicy = input.hocVienId
          ? await requiredPolicy(c, 'edu.hocVien', 'view', 'eduHocVien')
          : undefined;
        const id = await database.transaction(async (connection) => {
          const notFound = (reason: string) =>
            eduError('NOT_FOUND', reason, 'Record not found.');
          let coSoId: number | null = null;
          let status: string | null = null;
          let contactId: number | null = null;

          if (input.lienHeId) {
            if (input.hocVienId) {
              throw eduError(
                'INVALID_ARGUMENT',
                'EDU_INTERACTION_CONTACT_HAS_NO_STUDENT',
                'A prospect has no student yet.',
                'hocVienId',
              );
            }
            const contact = await connection
              .repository('eduLienHe')
              .withPolicy(contactPolicy!)
              .findOne({ filter: { id: input.lienHeId } });
            if (!contact) throw notFound('EDU_CONTACT_NOT_FOUND');
            contactId = Number(contact.id);
            coSoId = Number(contact.coSoId);
            status = asText(contact.trangThai);
          }

          let phuHuynhId: number | null = null;
          if (input.phuHuynhId) {
            const parent = await connection
              .repository('eduPhuHuynh')
              .withPolicy(parentPolicy!)
              .findOne({ filter: { id: input.phuHuynhId } });
            if (!parent) throw notFound('EDU_PARENT_NOT_FOUND');
            phuHuynhId = Number(parent.id);
            await refuseMergedParent(connection, phuHuynhId);
          }

          if (input.hocVienId) {
            const student = await connection
              .repository('eduHocVien')
              .withPolicy(studentPolicy!)
              .findOne({ filter: { id: input.hocVienId } });
            if (!student) throw notFound('EDU_STUDENT_NOT_FOUND');
            if (phuHuynhId) {
              const link = await connection.query
                .selectFrom('eduHocVienPhuHuynh')
                .select('id')
                .where('hocVienId', '=', input.hocVienId)
                .where('phuHuynhId', '=', phuHuynhId)
                .executeTakeFirst();
              if (!link) {
                throw eduError(
                  'INVALID_ARGUMENT',
                  'EDU_PARENT_NOT_LINKED',
                  'The parent is not linked to this student.',
                  'phuHuynhId',
                );
              }
            }
            coSoId = Number(student.coSoId);
          }

          if (coSoId == null && phuHuynhId) {
            const branches = await connection.query
              .selectFrom('eduHocVienPhuHuynh as link')
              .innerJoin(
                'eduHocVien as student',
                'student.id',
                'link.hocVienId',
              )
              .select('student.coSoId as coSoId')
              .where('link.phuHuynhId', '=', phuHuynhId)
              .distinct()
              .execute();
            const options = branches.map((row) => Number(row.coSoId));
            if (input.coSoId) {
              if (!options.includes(input.coSoId)) {
                throw eduError(
                  'INVALID_ARGUMENT',
                  'EDU_INTERACTION_BRANCH_NOT_OF_PARENT',
                  'The parent has no student in this branch.',
                  'coSoId',
                );
              }
              coSoId = input.coSoId;
            } else if (options.length === 1) {
              coSoId = options[0] ?? null;
            } else {
              throw eduError(
                'INVALID_ARGUMENT',
                options.length === 0
                  ? 'EDU_INTERACTION_PARENT_HAS_NO_BRANCH'
                  : 'EDU_INTERACTION_BRANCH_REQUIRED',
                'Choose the branch this talk belongs to.',
                'coSoId',
              );
            }
          }
          if (coSoId == null) {
            throw eduError(
              'INVALID_ARGUMENT',
              'EDU_INTERACTION_NO_SUBJECT',
              'The interaction is not valid.',
              'lienHeId',
            );
          }

          const repository = connection
            .repository('eduTuongTac')
            .withPolicy(logPolicy);
          const created = await repository.createOne({
            values: {
              coSoId,
              lienHeId: contactId,
              phuHuynhId,
              hocVienId: input.hocVienId ?? null,
              kenh: input.kenh,
              chieu: input.chieu,
              ketQua: input.ketQua,
              loai: input.loai,
              diemHaiLong: input.diemHaiLong ?? null,
              noiDung: input.noiDung ? input.noiDung : null,
              ngay: input.ngay ?? today,
              gio: input.gio ?? null,
              henLai: input.henLai ?? null,
              nguoiGhiId: userId,
              createdAt: new Date(),
            },
          });
          const newId = Number(created.record.id);
          // The intention belongs to the term the student is on. Written with the structural query, like the prospect
          // below: these columns are not part of the log a person edits.
          if (input.yDinh && input.hocVienId) {
            const cycles = await readRenewalCycles(connection, [
              input.hocVienId,
            ]);
            await connection.query
              .updateTable('eduTuongTac')
              .set({
                yDinh: input.yDinh,
                lyDoNghi:
                  input.yDinh === 'khong_hoc_tiep' ? input.lyDoNghi : null,
                goiHocId: cycles.get(input.hocVienId)?.goiHocId ?? null,
              })
              .where('id', '=', newId)
              .execute();
          }
          if (!(await repository.findOne({ filter: { id: newId } }))) {
            throw eduError(
              'PERMISSION_DENIED',
              'EDU_OUT_OF_SCOPE',
              'You may not record an interaction here.',
            );
          }

          // The prospect moves on with the talk: a first outgoing talk starts the care, a call-back day becomes the
          // reminder. Written with the structural query: the caller's rights to the log decided this was allowed.
          if (contactId != null) {
            const patch: Record<string, unknown> = {};
            const next = nextContactStatus(
              status ?? '',
              input.chieu,
              input.ketQua,
            );
            if (next) patch.trangThai = next;
            if (input.henLai) patch.ngayNhac = input.henLai;
            // A refusal closes a prospect that is still open, with the reason (V-10).
            if (input.ketQua === 'tu_choi' && isOpenLienHe(status)) {
              patch.trangThai = 'khong_chot';
              patch.lyDoKhongChot = input.lyDoKhongChot;
              patch.ngayNhac = null;
            }
            if (typeof patch.trangThai === 'string' && coSoId != null) {
              await recordContactStatus(connection.query, {
                lienHeId: contactId,
                coSoId,
                tuTrangThai: status,
                denTrangThai: patch.trangThai,
                lyDoKhongChot:
                  patch.trangThai === 'khong_chot'
                    ? (input.lyDoKhongChot ?? null)
                    : null,
                nguon: 'cham_soc',
                nguoiThucHienId: userId,
              });
            }
            if (Object.keys(patch).length > 0) {
              await connection.query
                .updateTable('eduLienHe')
                .set(patch)
                .where('id', '=', contactId)
                .execute();
            }
          }
          return newId;
        });
        noteAudit(c, 'eduTuongTac', id);
        return c.json({ data: { id } }, 201);
      },
    );

    router.post(
      '/tuongTac/danhSach',
      describeRoute({
        tags: ['NocoEdu'],
        summary:
          'The care interactions of a prospect or a parent, newest first',
        operationId: 'listInteractions',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      needs('edu.chamSoc', 'view'),
      apiValidator('json', ListInput),
      async (c) => {
        const input = c.req.valid('json');
        if (!input.lienHeId && !input.phuHuynhId) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_INTERACTION_NO_SUBJECT',
            'Name a prospect or a parent.',
            'lienHeId',
          );
        }
        const repository = database
          .repository('eduTuongTac')
          .withPolicy(policyOf(c, 'eduTuongTac')) as unknown as {
          findMany(arg: unknown): Promise<unknown>;
          count(arg: unknown): Promise<number>;
        };
        const filter = buildFilter((f) =>
          input.lienHeId
            ? f.number('lienHeId').eq(input.lienHeId)
            : f.number('phuHuynhId').eq(input.phuHuynhId as number),
        );
        const [list, total] = await Promise.all([
          repository.findMany({
            filter,
            sort: buildSort((s) => s.field('id').desc()),
            limit: input.limit,
            offset: (input.trang - 1) * input.limit,
          }),
          repository.count({ filter }),
        ]);
        return c.json({
          data: { rows: rows(list), total: Number(total) || 0 },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
