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
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { assertScheduleChangesOpen } from '../edu/ngay-nghi.js';
import { asText } from '../edu/names.js';
import { todayVn } from '../edu/so-du.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  optionalPolicy,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * The holiday calendar (`/lichNghi/*`). Whoever sees sessions reads the holidays of the center and of the branches they
 * see. Creating and cancelling need `edu.buoiHoc` `nghi`; a holiday of the whole center also needs the right to manage
 * branches (administrator). Holidays are made and cancelled from today on, and never over a register already taken.
 */
const Create = z
  .object({
    tuNgay: z.iso.date(),
    denNgay: z.iso.date(),
    coSoId: z.number().int().positive().nullable(),
    lyDo: z.string().trim().min(1).max(500),
    xemTruoc: z.boolean().optional(),
  })
  .refine((value) => value.denNgay >= value.tuNgay, {
    path: ['denNgay'],
    message: 'The last day must not be before the first.',
  })
  .refine(
    (value) =>
      Date.parse(value.denNgay) - Date.parse(value.tuNgay) <= 60 * 86_400_000,
    { path: ['denNgay'], message: 'A holiday is at most 61 days.' },
  );
const Cancel = z.object({ id: z.number().int().positive() });

async function visibleBranches(
  c: Context<EduEnv>,
  database: DatabaseManager,
): Promise<Set<number>> {
  const policy = await requiredPolicy(c, 'edu.coSo', 'view', 'eduCoSo');
  const rows = (await database
    .connection()
    .repository('eduCoSo')
    .withPolicy(policy)
    .findMany({})) as { id: unknown }[];
  return new Set(rows.map((row) => Number(row.id)));
}

/** A branch the caller may close, or the whole center (`null`). */
async function assertScope(
  c: Context<EduEnv>,
  database: DatabaseManager,
  coSoId: number | null,
): Promise<void> {
  if (coSoId === null) {
    if (!(await optionalPolicy(c, 'edu.coSo', 'manage', 'eduCoSo'))) {
      throw eduError(
        'PERMISSION_DENIED',
        'EDU_PERMISSION_DENIED',
        'Only an administrator closes the whole center.',
      );
    }
  } else if (!(await visibleBranches(c, database)).has(coSoId)) {
    throw eduError('NOT_FOUND', 'EDU_BRANCH_NOT_FOUND', 'Branch not found.');
  }
}

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use(
      '/lichNghi/*',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 16 * 1024 }),
    );

    const documented = (summary: string, operationId: string) =>
      describeRoute({
        tags: ['NocoEdu'],
        summary,
        operationId,
        responses: {
          '200': dataResponse(z.unknown()),
          ...apiErrorResponses,
        },
      });
    const audited = (action: string) =>
      describeAudit({
        resource: 'eduNgayNghi',
        action,
        captureBody: false,
        resolveTargets: auditedTargets,
      });

    router.post(
      '/lichNghi/danhSach',
      documented('List holidays', 'listHolidays'),
      needs('edu.buoiHoc', 'view'),
      async (c) => {
        const branches = await visibleBranches(c, database);
        const rows = await database
          .connection()
          .query.selectFrom('eduNgayNghi')
          .select(['id', 'tuNgay', 'denNgay', 'coSoId', 'lyDo', 'trangThai'])
          .orderBy('tuNgay', 'desc')
          .execute();
        return c.json({
          data: rows
            .map((row) => ({
              ...row,
              id: Number(row.id),
              coSoId: row.coSoId === null ? null : Number(row.coSoId),
            }))
            .filter((row) => row.coSoId === null || branches.has(row.coSoId)),
        });
      },
    );

    router.post(
      '/lichNghi/tao',
      documented('Create a holiday, or preview it', 'createHoliday'),
      audited('createHoliday'),
      needs('edu.buoiHoc', 'nghi'),
      apiValidator('json', Create),
      async (c) => {
        assertScheduleChangesOpen();
        const { xemTruoc, ...input } = c.req.valid('json');
        await assertScope(c, database, input.coSoId);
        if (input.tuNgay < todayVn()) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_HOLIDAY_IN_PAST',
            'A holiday starts today or later.',
            'tuNgay',
          );
        }
        const userId = currentUserId(c);
        const result = await database.transaction(async (connection) => {
          let classes = connection.query.selectFrom('eduLop').select('id');
          if (input.coSoId !== null) {
            classes = classes.where('coSoId', '=', input.coSoId);
          }
          const lopIds = (await classes.execute()).map((row) => Number(row.id));
          const sessions = lopIds.length
            ? await connection.query
                .selectFrom('eduBuoiHoc')
                .select(['id', 'lopId', 'ngay', 'gioBatDau', 'trangThai'])
                .where('lopId', 'in', lopIds)
                .where('ngay', '>=', input.tuNgay)
                .where('ngay', '<=', input.denNgay)
                .execute()
            : [];
          const affected = sessions.filter(
            (row) => row.trangThai !== 'hoan' && row.trangThai !== 'huy',
          );
          const ids = affected.map((row) => Number(row.id));
          if (ids.length && !xemTruoc) {
            // A write that changes nothing locks the open sessions against a register saved at the same moment.
            await connection.query
              .updateTable('eduBuoiHoc')
              .set({ trangThai: 'du_kien' })
              .where('id', 'in', ids)
              .where('trangThai', '=', 'du_kien')
              .execute();
          }
          const marks = ids.length
            ? await connection.query
                .selectFrom('eduDiemDanh')
                .select('buoiHocId')
                .where('buoiHocId', 'in', ids)
                .execute()
            : [];
          const markedIds = new Set(marks.map((row) => Number(row.buoiHocId)));
          const marked = affected.filter(
            (row) =>
              row.trangThai === 'da_diem_danh' || markedIds.has(Number(row.id)),
          );
          // The preview lists the sessions in the way, so the manager sees which ones they are.
          if (marked.length && !xemTruoc) {
            const named = marked
              .slice(0, 10)
              .map(
                (row) =>
                  `#${Number(row.id)} ${asText(row.ngay)} ${asText(row.gioBatDau)}`,
              )
              .join(', ');
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_HOLIDAY_SESSIONS_MARKED',
              `Attendance was already taken: ${named}.`,
            );
          }
          const counts = {
            soBuoi: affected.length,
            soLop: new Set(affected.map((row) => Number(row.lopId))).size,
          };
          if (xemTruoc) {
            const names = marked.length
              ? await connection.query
                  .selectFrom('eduLop')
                  .select(['id', 'ten'])
                  .where(
                    'id',
                    'in',
                    marked.map((row) => Number(row.lopId)),
                  )
                  .execute()
              : [];
            const daDiemDanh = marked.map((row) => ({
              ngay: asText(row.ngay),
              gioBatDau: asText(row.gioBatDau),
              tenLop: asText(
                names.find((lop) => Number(lop.id) === Number(row.lopId))?.ten,
              ),
            }));
            return { id: null, ...counts, daDiemDanh };
          }
          await connection.query
            .insertInto('eduNgayNghi')
            .values({
              ...input,
              trangThai: 'hieu_luc',
              nguoiTaoId: userId,
              taoLuc: new Date().toISOString(),
            })
            .execute();
          const created = await connection.query
            .selectFrom('eduNgayNghi')
            .select('id')
            .orderBy('id', 'desc')
            .limit(1)
            .executeTakeFirstOrThrow();
          return { id: Number(created.id), ...counts };
        });
        if (result.id !== null) noteAudit(c, 'eduNgayNghi', result.id);
        return c.json({ data: result });
      },
    );

    router.post(
      '/lichNghi/huy',
      documented('Cancel a holiday', 'cancelHoliday'),
      audited('cancelHoliday'),
      needs('edu.buoiHoc', 'nghi'),
      apiValidator('json', Cancel),
      async (c) => {
        assertScheduleChangesOpen();
        const { id } = c.req.valid('json');
        const holiday = await database
          .connection()
          .query.selectFrom('eduNgayNghi')
          .select(['tuNgay', 'coSoId'])
          .where('id', '=', id)
          .executeTakeFirst();
        if (!holiday) {
          throw eduError(
            'NOT_FOUND',
            'EDU_HOLIDAY_NOT_FOUND',
            'Holiday not found.',
          );
        }
        await assertScope(
          c,
          database,
          holiday.coSoId === null ? null : Number(holiday.coSoId),
        );
        if (asText(holiday.tuNgay) < todayVn()) {
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_HOLIDAY_IN_PAST',
            'A holiday that has begun is not cancelled.',
          );
        }
        const updated = await database
          .connection()
          .query.updateTable('eduNgayNghi')
          .set({
            trangThai: 'da_huy',
            nguoiHuyId: currentUserId(c),
            huyLuc: new Date().toISOString(),
          })
          .where('id', '=', id)
          .where('trangThai', '=', 'hieu_luc')
          .execute();
        if (updated.updatedCount !== 1) {
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_HOLIDAY_CANCELLED',
            'This holiday is already cancelled.',
          );
        }
        noteAudit(c, 'eduNgayNghi', id);
        return c.json({ data: { id } });
      },
    );

    return new Hono().route('/', router);
  }),
];
