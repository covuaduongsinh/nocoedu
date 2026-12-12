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

import { assertCoachFree } from '../edu/ban-lich.js';
import { assertPeriodOpen } from '../edu/cham-cong.js';
import { isCoach } from '../edu/coach.js';
import { asText } from '../edu/names.js';
import {
  auditedTargets,
  eduError,
  needs,
  noteAudit,
  optionalPolicy,
  policyOf,
  type EduEnv,
} from './edu-support.js';

/**
 * Who actually teaches one session (`POST /buoiHoc/doiGiaoVien`, D3-01a): the branch manager and the administrator
 * name another coach, who then opens the register through `edu.mySessions` from yesterday to tomorrow. The coach must
 * hold the coach set. A session that is called off cannot change teacher. A session whose register was taken changes
 * only by an administrator, with a reason, because it rewrites who is paid for it.
 */
const Input = z.object({
  buoiHocId: z.coerce.number().int().positive(),
  hlvId: z.string().trim().min(1).max(64),
  lyDo: z.string().trim().min(5).max(500).optional(),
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
      '/buoiHoc/doiGiaoVien',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 4 * 1024 }),
    );

    router.post(
      '/buoiHoc/doiGiaoVien',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Change the coach who teaches a session',
        operationId: 'assignSessionTeacher',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      describeAudit({
        resource: 'eduBuoiHoc',
        action: 'assignTeacher',
        // The reason is free text: it is checked and refused when missing, never kept in the audit trail.
        redact: { fields: ['lyDo'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.buoiHoc', 'assignTeacher'),
      apiValidator('json', Input),
      async (c) => {
        const input = c.req.valid('json');
        if (!(await isCoach(database, input.hlvId))) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_NOT_A_COACH',
            'The coach must be a person who holds the coach role.',
            'hlvId',
          );
        }
        const policy = policyOf(c, 'eduBuoiHoc');
        const markedPolicy = await optionalPolicy(
          c,
          'edu.buoiHoc',
          'assignTeacherMarked',
          'eduBuoiHoc',
        );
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
          if (session.trangThai === 'hoan' || session.trangThai === 'huy') {
            throw refused(
              'EDU_SESSION_CALLED_OFF',
              'A postponed or cancelled session has no teacher to change.',
            );
          }
          // Who teaches a session is what a coach is paid for: not after the pay period of its month was closed (L5-2).
          await assertPeriodOpen(connection.query, asText(session.ngay));
          const marks = await connection.query
            .selectFrom('eduDiemDanh')
            .select('id')
            .where('buoiHocId', '=', input.buoiHocId)
            .limit(1)
            .execute();
          const marked =
            marks.length > 0 || session.trangThai === 'da_diem_danh';
          if (marked) {
            if (!markedPolicy) {
              throw refused(
                'EDU_SESSION_ALREADY_MARKED',
                'Attendance of this session was taken; only an administrator changes its teacher.',
              );
            }
            if (!input.lyDo) {
              throw eduError(
                'INVALID_ARGUMENT',
                'EDU_REASON_REQUIRED',
                'A reason is required to change the teacher of a session whose attendance was taken.',
                'lyDo',
              );
            }
          }
          if ((session.hlvId ?? null) === input.hlvId) {
            return { buoiHocId: input.buoiHocId, hlvId: input.hlvId };
          }
          // E-02: a coach is never put on two lessons at once.
          if (input.hlvId) {
            await assertCoachFree(connection.query, input.hlvId, {
              ngay: asText(session.ngay),
              gioBatDau: asText(session.gioBatDau),
              gioKetThuc: asText(session.gioKetThuc),
              buoiHocId: input.buoiHocId,
            });
          }
          const updated = await connection.query
            .updateTable('eduBuoiHoc')
            .set({ hlvId: input.hlvId })
            .where('id', '=', input.buoiHocId)
            .where('trangThai', '=', session.trangThai as string)
            .execute();
          if (updated.updatedCount !== 1) {
            throw refused(
              'EDU_SESSION_CHANGED',
              'The session changed while you were editing it; open it again.',
            );
          }
          if (!marked) {
            // A register saved at the same moment: the change would have given pay for a marked session unnoticed.
            const late = await connection.query
              .selectFrom('eduDiemDanh')
              .select('id')
              .where('buoiHocId', '=', input.buoiHocId)
              .limit(1)
              .execute();
            if (late.length > 0) {
              throw refused(
                'EDU_SESSION_ALREADY_MARKED',
                'Attendance of this session was taken; only an administrator changes its teacher.',
              );
            }
          }
          return { buoiHocId: input.buoiHocId, hlvId: input.hlvId };
        });
        noteAudit(c, 'eduBuoiHoc', input.buoiHocId, 'hlvId');
        return c.json({ data: result });
      },
    );

    return new Hono().route('/', router);
  }),
];
