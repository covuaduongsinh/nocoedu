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
import { isCoach } from '../edu/coach.js';
import { assertPeriodOpen } from '../edu/cham-cong.js';
import { asText } from '../edu/names.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  optionalPolicy,
  policyOf,
  type EduEnv,
} from './edu-support.js';

/**
 * Assistants and co-teachers of a session (D3-01b of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * - `POST /buoiHoc/troGiang/dat` adds a teacher to a session (`tro_giang`: an assistant; `chinh`: a second main teacher),
 *   `/buoiHoc/troGiang/bo` removes one, `/buoiHoc/troGiang/danhSach` lists them. Adding and removing need the same right as
 *   changing the teacher of a session (`edu.buoiHoc` `assignTeacher`, `assignTeacherMarked` once the register was taken, with
 *   a reason): an assistant is paid per session, so changing who taught a taken register changes pay.
 * - The assistant opens the session through the scope `edu.mySessions` (see `record-access.ts`) and nothing else of the class.
 * - `POST /hoSoGv/thuLaoTroGiang` sets the pay of one session of an assistant (`eduHoSoGv.thuLaoTroGiang`). Pay is private to
 *   the people who hold `edu.hoSoGv` (the administrator): the column is not in the record API, so a coach never reads it.
 *
 * The table `eduBuoiHocGiaoVien` is read and written by raw queries after the session has been found through the caller's
 * own `edu.buoiHoc` policy, so a session outside the caller's scope answers 404.
 */
const SessionInput = z.object({
  buoiHocId: z.coerce.number().int().positive(),
});
const SetInput = SessionInput.extend({
  userId: z.string().trim().min(1).max(64),
  vaiTro: z.enum(['tro_giang', 'chinh']).default('tro_giang'),
  lyDo: z.string().trim().min(5).max(500).optional(),
});
const RemoveInput = SessionInput.extend({
  userId: z.string().trim().min(1).max(64),
  lyDo: z.string().trim().min(5).max(500).optional(),
});
const PayInput = z.object({
  userId: z.string().trim().min(1).max(64),
  thuLaoTroGiang: z.number().int().min(0).max(100_000_000).nullable(),
});

const refused = (reason: string, message: string) =>
  eduError('FAILED_PRECONDITION', reason, message);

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

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of [
      '/buoiHoc/troGiang/dat',
      '/buoiHoc/troGiang/bo',
      '/buoiHoc/troGiang/danhSach',
      '/hoSoGv/thuLaoTroGiang',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );
    }

    /**
     * The session the caller may change, with the rule of D3-01a: a called-off session has no teacher, and a session with a
     * register is changed only by whoever holds `assignTeacherMarked`, with a reason.
     */
    async function editableSession(
      c: Parameters<typeof policyOf>[0],
      markedPolicy: unknown,
      buoiHocId: number,
      lyDo: string | undefined,
    ) {
      const session = await database
        .repository('eduBuoiHoc')
        .withPolicy(policyOf(c, 'eduBuoiHoc'))
        .findOne({ filter: { id: buoiHocId } });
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
      // Who taught a session is what a coach is paid for: not after the pay period of its month was closed (L5-2).
      await assertPeriodOpen(database.connection().query, asText(session.ngay));
      const marks = await database
        .connection()
        .query.selectFrom('eduDiemDanh')
        .select('id')
        .where('buoiHocId', '=', buoiHocId)
        .limit(1)
        .execute();
      if (marks.length > 0 || session.trangThai === 'da_diem_danh') {
        if (!markedPolicy) {
          throw refused(
            'EDU_SESSION_ALREADY_MARKED',
            'Attendance of this session was taken; only an administrator changes who taught it.',
          );
        }
        if (!lyDo) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_REASON_REQUIRED',
            'A reason is required to change who taught a session whose attendance was taken.',
            'lyDo',
          );
        }
      }
      return session;
    }

    router.post(
      '/buoiHoc/troGiang/dat',
      declare(
        'Add an assistant or co-teacher to a session',
        'addSessionTeacher',
      ),
      describeAudit({
        resource: 'eduBuoiHocGiaoVien',
        action: 'add',
        redact: { fields: ['lyDo'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.buoiHoc', 'assignTeacher'),
      apiValidator('json', SetInput),
      async (c) => {
        const input = c.req.valid('json');
        if (!(await isCoach(database, input.userId))) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_NOT_A_COACH',
            'The teacher must be a person who holds the coach role.',
            'userId',
          );
        }
        const markedPolicy = await optionalPolicy(
          c,
          'edu.buoiHoc',
          'assignTeacherMarked',
          'eduBuoiHoc',
        );
        const session = await editableSession(
          c,
          markedPolicy,
          input.buoiHocId,
          input.lyDo,
        );
        if ((session.hlvId ?? null) === input.userId) {
          throw refused(
            'EDU_ALREADY_MAIN_TEACHER',
            'This coach is already the teacher of the session.',
          );
        }
        const actor = currentUserId(c);
        const id = await database.transaction(async (connection) => {
          const found = await connection.query
            .selectFrom('eduBuoiHocGiaoVien')
            .select(['id', 'vaiTro'])
            .where('buoiHocId', '=', input.buoiHocId)
            .where('userId', '=', input.userId)
            .executeTakeFirst();
          if (found) {
            if (found.vaiTro === input.vaiTro) return Number(found.id);
            throw eduError(
              'ALREADY_EXISTS',
              'EDU_TEACHER_ROLE_EXISTS',
              'This coach already has another role in the session; remove it first.',
              'userId',
            );
          }
          // E-02: a coach is never put on two lessons at once.
          await assertCoachFree(
            connection.query,
            input.userId,
            {
              ngay: asText(session.ngay),
              gioBatDau: asText(session.gioBatDau),
              gioKetThuc: asText(session.gioKetThuc),
              buoiHocId: input.buoiHocId,
            },
            'userId',
          );
          await connection.query
            .insertInto('eduBuoiHocGiaoVien')
            .values({
              buoiHocId: input.buoiHocId,
              lopId: Number(session.lopId),
              ngay: asText(session.ngay),
              userId: input.userId,
              vaiTro: input.vaiTro,
              nguon: 'lich',
              nguoiGhiId: actor,
              createdAt: new Date(),
            })
            .execute();
          const row = await connection.query
            .selectFrom('eduBuoiHocGiaoVien')
            .select('id')
            .where('buoiHocId', '=', input.buoiHocId)
            .where('userId', '=', input.userId)
            .executeTakeFirstOrThrow();
          return Number(row.id);
        });
        noteAudit(c, 'eduBuoiHocGiaoVien', id);
        return c.json({
          data: {
            id,
            buoiHocId: input.buoiHocId,
            userId: input.userId,
            vaiTro: input.vaiTro,
          },
        });
      },
    );

    router.post(
      '/buoiHoc/troGiang/bo',
      declare(
        'Remove an assistant or co-teacher of a session',
        'removeSessionTeacher',
      ),
      describeAudit({
        resource: 'eduBuoiHocGiaoVien',
        action: 'remove',
        redact: { fields: ['lyDo'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.buoiHoc', 'assignTeacher'),
      apiValidator('json', RemoveInput),
      async (c) => {
        const input = c.req.valid('json');
        const markedPolicy = await optionalPolicy(
          c,
          'edu.buoiHoc',
          'assignTeacherMarked',
          'eduBuoiHoc',
        );
        await editableSession(c, markedPolicy, input.buoiHocId, input.lyDo);
        const removed = await database
          .connection()
          .query.deleteFrom('eduBuoiHocGiaoVien')
          .where('buoiHocId', '=', input.buoiHocId)
          .where('userId', '=', input.userId)
          .execute();
        if (removed.deletedCount === 0) {
          throw eduError(
            'NOT_FOUND',
            'EDU_SESSION_TEACHER_NOT_FOUND',
            'This coach is not an assistant of the session.',
          );
        }
        noteAudit(c, 'eduBuoiHoc', input.buoiHocId);
        return c.json({
          data: { buoiHocId: input.buoiHocId, userId: input.userId },
        });
      },
    );

    router.post(
      '/buoiHoc/troGiang/danhSach',
      declare('Assistants and co-teachers of a session', 'listSessionTeachers'),
      needs('edu.buoiHoc', 'view'),
      apiValidator('json', SessionInput),
      async (c) => {
        const { buoiHocId } = c.req.valid('json');
        const session = await database
          .repository('eduBuoiHoc')
          .withPolicy(policyOf(c, 'eduBuoiHoc'))
          .findOne({ filter: { id: buoiHocId } });
        if (!session) {
          throw eduError(
            'NOT_FOUND',
            'EDU_SESSION_NOT_FOUND',
            'Session not found.',
          );
        }
        const q = database.connection().query;
        const rows = await q
          .selectFrom('eduBuoiHocGiaoVien')
          .select(['id', 'userId', 'vaiTro', 'nguon'])
          .where('buoiHocId', '=', buoiHocId)
          .orderBy('id')
          .execute();
        const ids = rows.map((row) => asText(row.userId));
        const users = ids.length
          ? await q
              .selectFrom('user')
              .select(['id', 'name'])
              .where('id', 'in', ids)
              .execute()
          : [];
        const names = new Map(users.map((u) => [asText(u.id), asText(u.name)]));
        return c.json({
          data: rows.map((row) => ({
            id: Number(row.id),
            userId: asText(row.userId),
            ten: names.get(asText(row.userId)) ?? '',
            vaiTro: asText(row.vaiTro),
            nguon: asText(row.nguon),
          })),
        });
      },
    );

    router.post(
      '/hoSoGv/thuLaoTroGiang',
      declare('Set the pay of one session of an assistant', 'setAssistantPay'),
      describeAudit({
        resource: 'eduHoSoGv',
        action: 'setAssistantPay',
        resolveTargets: auditedTargets,
      }),
      needs('edu.hoSoGv', 'manage'),
      apiValidator('json', PayInput),
      async (c) => {
        const input = c.req.valid('json');
        const q = database.connection().query;
        const profile = await q
          .selectFrom('eduHoSoGv')
          .select('id')
          .where('userId', '=', input.userId)
          .executeTakeFirst();
        if (!profile) {
          throw eduError(
            'NOT_FOUND',
            'EDU_COACH_PROFILE_NOT_FOUND',
            'The coach has no profile.',
          );
        }
        await q
          .updateTable('eduHoSoGv')
          .set({ thuLaoTroGiang: input.thuLaoTroGiang })
          .where('id', '=', Number(profile.id))
          .execute();
        noteAudit(c, 'eduHoSoGv', Number(profile.id), 'thuLaoTroGiang');
        return c.json({
          data: {
            userId: input.userId,
            thuLaoTroGiang: input.thuLaoTroGiang,
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
