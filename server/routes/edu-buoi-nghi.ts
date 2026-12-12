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
import { chunksOf, readAllRows } from '../edu/read-all.js';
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
 * Calling off one session (`POST /buoiHoc/hoanHuy`): postponed (`hoan`, "có bù") or cancelled (`huy`, "không bù"),
 * always with a reason. A marked session cannot be called off, and a called-off session takes no attendance
 * (`lockSessionRule`), so nothing is deducted and no coach pay is counted for it, whichever of the two is chosen.
 *
 * E-03 PR2: a postponement must say how it is made up, either a make-up session at once (`buoiBu`) or "later" with a
 * deadline (`buSauHan`); neither is refused (`EDU_MAKEUP_REQUIRED`). A postponed session with no make-up yet is on
 * `/buoiHoc/choBu` until it gets one (the same route with `buoiBu`), or is switched to `huy` (the same route with
 * `loai: 'huy'`). Calling the route again on a postponed session with only `buSauHan` moves its deadline.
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
  /** "Make up later": the deadline, a Vietnam day. */
  buSauHan: z.iso.date().optional(),
});

const MakeUpListInput = z.object({}).passthrough();
/** Rows shown at most on the home page; `tong` counts all of them. */
const MAKEUP_LIST_LIMIT = 50;

const refused = (reason: string, message: string) =>
  eduError('FAILED_PRECONDITION', reason, message);

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of ['/buoiHoc/hoanHuy', '/buoiHoc/choBu']) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 16 * 1024 }),
      );
    }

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
        if (input.loai === 'huy' && input.buSauHan) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_MAKEUP_NOT_ALLOWED',
            'A cancelled session has no make-up; postpone it instead.',
            'buSauHan',
          );
        }
        if (input.loai === 'hoan' && input.buoiBu && input.buSauHan) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_MAKEUP_ONE_CHOICE',
            'Either a make-up session now or a deadline for a later one, not both.',
            'buSauHan',
          );
        }
        if (input.loai === 'hoan' && !input.buoiBu && !input.buSauHan) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_MAKEUP_REQUIRED',
            'A postponed session needs a make-up session now or a deadline for a later one.',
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
        if (input.buSauHan && input.buSauHan < todayVn()) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_MAKEUP_IN_PAST',
            'The make-up deadline is today or later.',
            'buSauHan',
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
          if (session.trangThai === 'hoan') {
            // A postponed session gets its make-up, a new deadline, or is switched to "no make-up"; its first reason,
            // who and when stay. Every case writes the row first: the write locks it, so a second make-up or a switch
            // made at the same moment waits and then sees the first; guarded by the state, a session switched to
            // `huy` in between matches no row.
            const locked = await connection.query
              .updateTable('eduBuoiHoc')
              .set(
                input.loai === 'huy'
                  ? { trangThai: 'huy', buSauHan: null }
                  : input.buSauHan
                    ? { buSauHan: input.buSauHan }
                    : { trangThai: 'hoan' },
              )
              .where('id', '=', input.buoiHocId)
              .where('trangThai', '=', 'hoan')
              .execute();
            if (locked.updatedCount !== 1) {
              throw refused(
                'EDU_SESSION_CALLED_OFF',
                'This session is already postponed or cancelled.',
              );
            }
            if (!input.buoiBu) {
              const madeUp = await connection.query
                .selectFrom('eduBuoiHoc')
                .select('id')
                .where('buoiBuChoId', '=', input.buoiHocId)
                .limit(1)
                .execute();
              if (madeUp.length > 0) {
                throw refused(
                  'EDU_MAKEUP_EXISTS',
                  'This session already has a make-up session.',
                );
              }
            }
          } else {
            // Guarded by the state: a register saved at the same moment makes this match no row.
            const updated = await connection.query
              .updateTable('eduBuoiHoc')
              .set({
                trangThai: input.loai,
                lyDoNghi: input.lyDo,
                nguoiNghiId: userId,
                nghiLuc: new Date().toISOString(),
                buSauHan:
                  input.loai === 'hoan' && !input.buoiBu
                    ? (input.buSauHan ?? null)
                    : null,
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

    router.post(
      '/buoiHoc/choBu',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Postponed sessions still waiting for a make-up',
        description:
          'Sessions postponed ("có bù") that have no make-up session yet, in the branches where the caller may call sessions off; nearest deadline first, sessions with no deadline last. At most 50 rows; `tong` counts all of them.',
        operationId: 'postponedWithoutMakeUp',
        responses: {
          '200': dataResponse(
            z.object({
              tong: z.number(),
              buoi: z.array(
                z.object({
                  id: z.number(),
                  lopId: z.number(),
                  lop: z.string(),
                  ngay: z.string(),
                  gioBatDau: z.string(),
                  gioKetThuc: z.string(),
                  lyDoNghi: z.string().nullable(),
                  buSauHan: z.string().nullable(),
                  quaHan: z.boolean(),
                }),
              ),
            }),
          ),
          ...apiErrorResponses,
        },
      }),
      needs('edu.buoiHoc', 'nghi'),
      apiValidator('json', MakeUpListInput),
      async (c) => {
        // The `nghi` policy is the branch scope: whoever may postpone a session there sees what it still owes.
        const policy = policyOf(c, 'eduBuoiHoc');
        const postponed = await readAllRows(
          database,
          'eduBuoiHoc',
          policy,
          (f: { string: (n: string) => { eq: (v: string) => unknown } }) =>
            f.string('trangThai').eq('hoan'),
        );
        const ids = postponed.map((row) => Number(row.id));
        const madeUp = new Set<number>();
        const query = database.connection().query;
        for (const chunk of chunksOf(ids, 500)) {
          const rows = await query
            .selectFrom('eduBuoiHoc')
            .select('buoiBuChoId')
            .where('buoiBuChoId', 'in', chunk)
            .execute();
          for (const row of rows) madeUp.add(Number(row.buoiBuChoId));
        }
        const waiting = postponed.filter((row) => !madeUp.has(Number(row.id)));
        const classIds = [...new Set(waiting.map((row) => Number(row.lopId)))];
        const className = new Map<number, string>();
        for (const chunk of chunksOf(classIds, 500)) {
          const rows = await query
            .selectFrom('eduLop')
            .select(['id', 'ten'])
            .where('id', 'in', chunk)
            .execute();
          for (const row of rows)
            className.set(Number(row.id), asText(row.ten));
        }
        const today = todayVn();
        const deadline = (row: { buSauHan?: unknown }) =>
          row.buSauHan == null || asText(row.buSauHan) === ''
            ? null
            : asText(row.buSauHan);
        const buoi = waiting
          .map((row) => {
            const han = deadline(row);
            return {
              id: Number(row.id),
              lopId: Number(row.lopId),
              lop: className.get(Number(row.lopId)) ?? '',
              ngay: asText(row.ngay),
              gioBatDau: asText(row.gioBatDau),
              gioKetThuc: asText(row.gioKetThuc),
              lyDoNghi: row.lyDoNghi == null ? null : asText(row.lyDoNghi),
              buSauHan: han,
              quaHan: han !== null && han < today,
            };
          })
          .sort(
            (a, b) =>
              (a.buSauHan ?? '9999-99-99').localeCompare(
                b.buSauHan ?? '9999-99-99',
              ) ||
              a.ngay.localeCompare(b.ngay) ||
              a.id - b.id,
          );
        return c.json({
          data: { tong: buoi.length, buoi: buoi.slice(0, MAKEUP_LIST_LIMIT) },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
