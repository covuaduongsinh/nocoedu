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

import { assertCoachFree, assertStudentFree } from '../edu/ban-lich.js';
import { asText } from '../edu/names.js';
import { assertScheduleChangesOpen, isHoliday } from '../edu/ngay-nghi.js';
import { todayVn } from '../edu/so-du.js';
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
 * Calling off one session (`POST /buoiHoc/hoanHuy`): postponed (`hoan`, a make-up may be added at once or later) or
 * cancelled (`huy`, no make-up), always with a reason. A marked session cannot be called off, and a called-off session
 * takes no attendance (`lockSessionRule`), so nothing is deducted and no coach pay is counted for it.
 */
const Time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/u);
const Input = z.object({
  buoiHocId: z.coerce.number().int().positive(),
  loai: z.enum(['hoan', 'huy']),
  lyDo: z.string().trim().min(1).max(500),
  buoiBu: z
    .object({ ngay: z.iso.date(), gioBatDau: Time, gioKetThuc: Time })
    .refine((value) => value.gioKetThuc > value.gioBatDau, {
      path: ['gioKetThuc'],
      message: 'The end must be after the start.',
    })
    .optional(),
});

const refused = (reason: string, message: string) =>
  eduError('FAILED_PRECONDITION', reason, message);

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use(
      '/buoiHoc/hoanHuy',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 16 * 1024 }),
    );

    router.post(
      '/buoiHoc/hoanHuy',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Postpone or cancel a session',
        operationId: 'callOffSession',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      describeAudit({
        resource: 'eduBuoiHoc',
        action: 'callOffSession',
        captureBody: false,
        resolveTargets: auditedTargets,
      }),
      needs('edu.buoiHoc', 'nghi'),
      apiValidator('json', Input),
      async (c) => {
        assertScheduleChangesOpen();
        const input = c.req.valid('json');
        if (input.loai === 'huy' && input.buoiBu) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_MAKEUP_NOT_ALLOWED',
            'A cancelled session has no make-up; postpone it instead.',
            'buoiBu',
          );
        }
        if (input.buoiBu && input.buoiBu.ngay < todayVn()) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_MAKEUP_IN_PAST',
            'A make-up session is today or later.',
            'buoiBu',
          );
        }
        const policy = policyOf(c, 'eduBuoiHoc');
        const userId = currentUserId(c);
        const result = await database.transaction(async (connection) => {
          const sessions = connection
            .repository('eduBuoiHoc')
            .withPolicy(policy);
          const session = await sessions.findOne({
            filter: { id: input.buoiHocId },
          });
          if (!session) {
            throw eduError(
              'NOT_FOUND',
              'EDU_SESSION_NOT_FOUND',
              'Session not found.',
            );
          }
          // A postponed session may get its make-up later; its first reason stays.
          const addingMakeUp =
            session.trangThai === 'hoan' &&
            input.loai === 'hoan' &&
            Boolean(input.buoiBu);
          if (addingMakeUp) {
            // A write that changes nothing locks the row, so a second make-up waits and then sees the first.
            await connection.query
              .updateTable('eduBuoiHoc')
              .set({ trangThai: 'hoan' })
              .where('id', '=', input.buoiHocId)
              .where('trangThai', '=', 'hoan')
              .execute();
          } else {
            // Guarded by the state: a register saved at the same moment makes this match no row.
            const updated = await connection.query
              .updateTable('eduBuoiHoc')
              .set({
                trangThai: input.loai,
                lyDoNghi: input.lyDo,
                nguoiNghiId: userId,
                nghiLuc: new Date().toISOString(),
              })
              .where('id', '=', input.buoiHocId)
              .where('trangThai', '=', 'du_kien')
              .execute();
            const marked = await connection.query
              .selectFrom('eduDiemDanh')
              .select('id')
              .where('buoiHocId', '=', input.buoiHocId)
              .limit(1)
              .execute();
            if (marked.length > 0 || session.trangThai === 'da_diem_danh') {
              throw refused(
                'EDU_SESSION_ALREADY_MARKED',
                'Attendance of this session was taken; it cannot be called off.',
              );
            }
            if (updated.updatedCount !== 1) {
              throw refused(
                'EDU_SESSION_CALLED_OFF',
                'This session is already postponed or cancelled.',
              );
            }
          }
          let buoiBuId: number | null = null;
          if (input.buoiBu) {
            const lopId = Number(session.lopId);
            const lop = await connection.query
              .selectFrom('eduLop')
              .select('coSoId')
              .where('id', '=', lopId)
              .executeTakeFirstOrThrow();
            if (
              await isHoliday(
                connection.query,
                input.buoiBu.ngay,
                Number(lop.coSoId),
              )
            ) {
              throw refused(
                'EDU_SESSION_ON_HOLIDAY',
                'The make-up day is a holiday.',
              );
            }
            const existing = await connection.query
              .selectFrom('eduBuoiHoc')
              .select(['ngay', 'gioBatDau', 'buoiBuChoId'])
              .where('lopId', '=', lopId)
              .execute();
            if (
              existing.some(
                (row) => Number(row.buoiBuChoId) === input.buoiHocId,
              )
            ) {
              throw refused(
                'EDU_MAKEUP_EXISTS',
                'This session already has a make-up session.',
              );
            }
            if (
              existing.some(
                (row) =>
                  asText(row.ngay) === input.buoiBu!.ngay &&
                  asText(row.gioBatDau) === input.buoiBu!.gioBatDau,
              )
            ) {
              throw eduError(
                'ALREADY_EXISTS',
                'EDU_SESSION_EXISTS',
                'The class already has a session at that day and time.',
                'buoiBu',
              );
            }
            // E-02: the make-up takes neither the coach nor a student of the class away from another lesson.
            const teacher = await connection.query
              .selectFrom('eduLop')
              .select('hlvId')
              .where('id', '=', lopId)
              .executeTakeFirstOrThrow();
            const coach =
              (session.hlvId as string | null | undefined) ??
              (teacher.hlvId == null ? null : asText(teacher.hlvId));
            const target = { ...input.buoiBu, lopId };
            if (coach)
              await assertCoachFree(connection.query, coach, target, 'buoiBu');
            const students = await connection.query
              .selectFrom('eduHocVien')
              .select('id')
              .where('lopId', '=', lopId)
              .where('trangThai', '=', 'dang_hoc')
              .execute();
            for (const student of students)
              await assertStudentFree(
                connection.query,
                Number(student.id),
                target,
                'buoiBu',
              );
            const created = await sessions.createOne({
              values: {
                lopId,
                ...input.buoiBu,
                hlvId: session.hlvId ?? null,
                loai: 'bu',
                trangThai: 'du_kien',
                buoiBuChoId: input.buoiHocId,
              },
            });
            buoiBuId = Number(created.record.id);
          }
          return { buoiHocId: input.buoiHocId, buoiBuId };
        });
        noteAudit(c, 'eduBuoiHoc', input.buoiHocId);
        return c.json({ data: result });
      },
    );

    return new Hono().route('/', router);
  }),
];
