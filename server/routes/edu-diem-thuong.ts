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
import { databaseManagerToken, type DatabaseConnection } from '@nocobase/db';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { lessonRef, rosterOf } from '../edu/danh-sach-buoi.js';
import {
  addPoints,
  LEVEL_KINDS,
  pointsOnFor,
  PRAISE_MAX_PER_SESSION,
  PRAISE_REASONS,
  readLevels,
} from '../edu/diem-thuong.js';
import { asText } from '../edu/names.js';
import { isCalendarDay, todayVn } from '../edu/so-du.js';
import {
  currentUserId,
  eduError,
  needs,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * Reward points (V-26, part 1). A branch has them off until an administrator gives the first day.
 *
 * - `POST /diemThuong/xem {hocVienId}` the points of a student and the rows behind them.
 * - `POST /diemThuong/buoi {buoiHocId}` for the register: whether the lesson earns points and who was praised.
 * - `POST /diemThuong/khen {buoiHocId, hocVienId, diem, lyDo}` a praise during a lesson, at most 3 points per lesson.
 * - `POST /diemThuong/suKien {hocVienId, ghiChu}` points for a tournament or an event, written by the branch.
 * - `POST /diemThuong/dao {id, ghiChu}` takes back a praise or an event row. Attendance points follow the register.
 * - `POST /diemThuong/caiDat/xem` and `/luu {muc?, coSo?}` the numbers and the first day of each branch.
 */
const Id = z.coerce.number().int().positive();
const StudentInput = z.object({ hocVienId: Id });
const LessonInput = z.object({ buoiHocId: Id });
const PraiseInput = z.object({
  buoiHocId: Id,
  hocVienId: Id,
  diem: z.number().int().min(1).max(PRAISE_MAX_PER_SESSION),
  lyDo: z.enum(PRAISE_REASONS),
});
const EventInput = StudentInput.extend({
  ghiChu: z.string().trim().min(1).max(255),
});
const ReverseInput = z.object({
  id: Id,
  ghiChu: z.string().trim().min(1).max(255),
});
const SettingsInput = z.object({
  muc: z
    .array(
      z.object({
        loai: z.enum(LEVEL_KINDS),
        diem: z.number().int().min(0).max(100),
      }),
    )
    .max(LEVEL_KINDS.length)
    .optional(),
  coSo: z
    .array(z.object({ id: Id, tuNgay: z.iso.date().nullable() }))
    .max(100)
    .optional(),
});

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

const studentNotFound = () =>
  eduError('NOT_FOUND', 'EDU_STUDENT_NOT_FOUND', 'Student not found.');
const pointsOff = () =>
  eduError(
    'FAILED_PRECONDITION',
    'EDU_POINTS_OFF',
    'This branch has no reward points yet.',
  );

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();
    const query = () => database.connection().query;

    for (const path of [
      '/diemThuong/xem',
      '/diemThuong/buoi',
      '/diemThuong/khen',
      '/diemThuong/suKien',
      '/diemThuong/dao',
      '/diemThuong/caiDat/xem',
      '/diemThuong/caiDat/luu',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 16 * 1024 }),
      );
    }

    /** The student, among those the caller may read or edit. */
    const openStudent = async (
      c: Context<EduEnv>,
      hocVienId: number,
      action: 'view' | 'manage',
    ) => {
      const student = await database
        .repository('eduHocVien')
        .withPolicy(
          await requiredPolicy(c, 'edu.hocVien', action, 'eduHocVien'),
        )
        .findOne({ filter: { id: hocVienId } });
      if (!student) throw studentNotFound();
      return student;
    };

    /** The lesson, read inside the caller's scope, with the branch of its class. */
    const openLesson = async (c: Context<EduEnv>, buoiHocId: number) => {
      const row = await database
        .repository('eduBuoiHoc')
        .withPolicy(
          await requiredPolicy(c, 'edu.buoiHoc', 'view', 'eduBuoiHoc'),
        )
        .findOne({ filter: { id: buoiHocId } });
      if (!row)
        throw eduError(
          'NOT_FOUND',
          'EDU_SESSION_NOT_FOUND',
          'Session not found.',
        );
      const lesson = lessonRef(row);
      const branch = await query()
        .selectFrom('eduLop as lop')
        .innerJoin('eduCoSo as coSo', 'coSo.id', 'lop.coSoId')
        .select(['coSo.id as id', 'coSo.diemThuongTuNgay as tuNgay'])
        .where('lop.id', '=', lesson.lopId)
        .executeTakeFirstOrThrow();
      return {
        lesson,
        coSoId: Number(branch.id),
        on: pointsOnFor(lesson.ngay, branch.tuNgay),
      };
    };

    /** Holds the student until the transaction ends: two people giving points at once are taken one after the other. */
    const holdStudent = async (
      connection: DatabaseConnection,
      hocVienId: number,
    ) => {
      const row = await connection.query
        .selectFrom('eduHocVien')
        .select(['coSoId', 'trangThai'])
        .where('id', '=', hocVienId)
        .executeTakeFirst();
      if (!row) throw studentNotFound();
      await connection.query
        .updateTable('eduHocVien')
        .set({ coSoId: Number(row.coSoId) })
        .where('id', '=', hocVienId)
        .execute();
      return { coSoId: Number(row.coSoId), trial: row.trangThai === 'hoc_thu' };
    };

    router.post(
      '/diemThuong/xem',
      declare('The reward points of a student', 'studentPoints'),
      needs('edu.hocVien', 'view'),
      apiValidator('json', StudentInput),
      async (c) => {
        const student = await openStudent(
          c,
          c.req.valid('json').hocVienId,
          'view',
        );
        const branch = await query()
          .selectFrom('eduCoSo')
          .select('diemThuongTuNgay')
          .where('id', '=', Number(student.coSoId))
          .executeTakeFirst();
        const rows = await query()
          .selectFrom('eduSoDiem as so')
          .leftJoin('eduBuoiHoc as buoi', 'buoi.id', 'so.buoiHocId')
          .select([
            'so.id as id',
            'so.diem as diem',
            'so.loai as loai',
            'so.lyDo as lyDo',
            'so.ghiChu as ghiChu',
            'so.daoCuaId as daoCuaId',
            'so.createdAt as createdAt',
            'buoi.ngay as ngay',
          ])
          .where('so.hocVienId', '=', Number(student.id))
          .orderBy('so.id', 'desc')
          .execute();
        const reversed = new Set(
          rows.flatMap((row) =>
            row.daoCuaId == null ? [] : [Number(row.daoCuaId)],
          ),
        );
        const from = branch?.diemThuongTuNgay;
        return c.json({
          data: {
            tuNgay: isCalendarDay(from) ? from : null,
            tong: rows.reduce((sum, row) => sum + Number(row.diem), 0),
            dong: rows.slice(0, 200).map((row) => ({
              id: Number(row.id),
              diem: Number(row.diem),
              loai: asText(row.loai),
              lyDo: row.lyDo == null ? null : asText(row.lyDo),
              ghiChu: row.ghiChu == null ? null : asText(row.ghiChu),
              ngayBuoiHoc: row.ngay == null ? null : asText(row.ngay),
              createdAt: new Date(row.createdAt as string).toISOString(),
              daDao: reversed.has(Number(row.id)),
              coTheDao:
                row.daoCuaId == null &&
                !reversed.has(Number(row.id)) &&
                (row.loai === 'khen' || row.loai === 'su_kien'),
            })),
          },
        });
      },
    );

    router.post(
      '/diemThuong/buoi',
      declare('The praise of one lesson', 'lessonPoints'),
      needs('edu.diemDanh', 'view'),
      apiValidator('json', LessonInput),
      async (c) => {
        const { lesson, on } = await openLesson(
          c,
          c.req.valid('json').buoiHocId,
        );
        const rows = on
          ? await query()
              .selectFrom('eduSoDiem')
              .select(['hocVienId', 'diem'])
              .where('buoiHocId', '=', lesson.id)
              .where('loai', '=', 'khen')
              .execute()
          : [];
        const praised: Record<string, number> = {};
        for (const row of rows) {
          const id = String(Number(row.hocVienId));
          praised[id] = (praised[id] ?? 0) + Number(row.diem);
        }
        return c.json({
          data: { bat: on, toiDa: PRAISE_MAX_PER_SESSION, daKhen: praised },
        });
      },
    );

    router.post(
      '/diemThuong/khen',
      declare('Praise a student during a lesson', 'praiseStudent'),
      describeAudit({ resource: 'eduSoDiem', action: 'praiseStudent' }),
      needs('edu.diemDanh', 'record'),
      apiValidator('json', PraiseInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const { lesson, coSoId, on } = await openLesson(c, input.buoiHocId);
        if (!on) throw pointsOff();
        if (lesson.ngay > todayVn())
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_POINTS_LESSON_NOT_YET',
            'This lesson has not taken place.',
          );
        const roster = await rosterOf(query(), lesson);
        if (!roster.has(input.hocVienId)) throw studentNotFound();
        const total = await database.transaction(async (connection) => {
          const student = await holdStudent(connection, input.hocVienId);
          if (student.trial)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_POINTS_TRIAL',
              'A child who is trying a lesson earns no points.',
            );
          const mark = await connection.query
            .selectFrom('eduDiemDanh')
            .select('trangThai')
            .where('buoiHocId', '=', lesson.id)
            .where('hocVienId', '=', input.hocVienId)
            .executeTakeFirst();
          if (mark && asText(mark.trangThai).startsWith('vang'))
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_POINTS_ABSENT',
              'The student is marked absent.',
            );
          const before = (
            await connection.query
              .selectFrom('eduSoDiem')
              .select('diem')
              .where('hocVienId', '=', input.hocVienId)
              .where('buoiHocId', '=', lesson.id)
              .where('loai', '=', 'khen')
              .execute()
          ).reduce((sum, row) => sum + Number(row.diem), 0);
          if (before + input.diem > PRAISE_MAX_PER_SESSION)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_PRAISE_LIMIT',
              'A student is praised with at most 3 points in a lesson.',
              'diem',
            );
          await addPoints(connection, {
            hocVienId: input.hocVienId,
            coSoId,
            diem: input.diem,
            loai: 'khen',
            lyDo: input.lyDo,
            buoiHocId: lesson.id,
            nguoiTaoId: userId,
          });
          return before + input.diem;
        });
        return c.json({ data: { daKhen: total } });
      },
    );

    router.post(
      '/diemThuong/suKien',
      declare('Give points for an event', 'addEventPoints'),
      describeAudit({
        resource: 'eduSoDiem',
        action: 'addEventPoints',
        // Free text about a child stays on the row.
        redact: { fields: ['ghiChu'] },
      }),
      needs('edu.hocVien', 'manage'),
      apiValidator('json', EventInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        await openStudent(c, input.hocVienId, 'manage');
        const write = async (connection: DatabaseConnection) => {
          const student = await holdStudent(connection, input.hocVienId);
          const branch = await connection.query
            .selectFrom('eduCoSo')
            .select('diemThuongTuNgay')
            .where('id', '=', student.coSoId)
            .executeTakeFirst();
          if (!pointsOnFor(todayVn(), branch?.diemThuongTuNgay))
            throw pointsOff();
          if (student.trial)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_POINTS_TRIAL',
              'A child who is trying a lesson earns no points.',
            );
          const diem = (await readLevels(connection)).su_kien;
          if (diem > 0)
            await addPoints(connection, {
              hocVienId: input.hocVienId,
              coSoId: student.coSoId,
              diem,
              loai: 'su_kien',
              ghiChu: input.ghiChu,
              nguoiTaoId: userId,
            });
          return { diem };
        };
        const key = c.req.header('idempotency-key');
        if (!key) return c.json({ data: await database.transaction(write) });
        const result = await executeIdempotentMutation<{ diem: number }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'edu.diemThuong.suKien',
          input,
          authorize: async () => {
            await openStudent(c, input.hocVienId, 'manage');
          },
          authorizeReplay: async () => {
            await openStudent(c, input.hocVienId, 'manage');
          },
          execute: write,
        });
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/diemThuong/dao',
      declare('Take back points', 'reversePoints'),
      describeAudit({
        resource: 'eduSoDiem',
        action: 'reversePoints',
        redact: { fields: ['ghiChu'] },
      }),
      needs('edu.hocVien', 'manage'),
      apiValidator('json', ReverseInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const row = await query()
          .selectFrom('eduSoDiem')
          .selectAll()
          .where('id', '=', input.id)
          .executeTakeFirst();
        const notFound = () =>
          eduError('NOT_FOUND', 'EDU_POINTS_NOT_FOUND', 'Points not found.');
        if (!row) throw notFound();
        // The row is reachable only through a student the caller may edit.
        await openStudent(c, Number(row.hocVienId), 'manage');
        await database.transaction(async (connection) => {
          await holdStudent(connection, Number(row.hocVienId));
          const done = await connection.query
            .selectFrom('eduSoDiem')
            .select('id')
            .where('daoCuaId', '=', input.id)
            .executeTakeFirst();
          if (
            done ||
            row.daoCuaId != null ||
            (row.loai !== 'khen' && row.loai !== 'su_kien')
          )
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_POINTS_NOT_REVERSIBLE',
              'These points cannot be taken back here.',
            );
          await addPoints(connection, {
            hocVienId: Number(row.hocVienId),
            coSoId: Number(row.coSoId),
            diem: -Number(row.diem),
            loai: asText(row.loai),
            lyDo: row.lyDo == null ? null : asText(row.lyDo),
            ghiChu: input.ghiChu,
            buoiHocId: row.buoiHocId == null ? null : Number(row.buoiHocId),
            daoCuaId: input.id,
            nguoiTaoId: userId,
          });
        });
        return c.json({ data: { id: input.id } });
      },
    );

    const settings = async () => {
      const levels = await readLevels(database.connection());
      const branches = await query()
        .selectFrom('eduCoSo')
        .select(['id', 'ten', 'diemThuongTuNgay'])
        .orderBy('id', 'asc')
        .execute();
      return {
        muc: LEVEL_KINDS.map((loai) => ({ loai, diem: levels[loai] })),
        coSo: branches.map((row) => ({
          id: Number(row.id),
          ten: asText(row.ten),
          tuNgay: isCalendarDay(row.diemThuongTuNgay)
            ? row.diemThuongTuNgay
            : null,
        })),
      };
    };

    router.post(
      '/diemThuong/caiDat/xem',
      declare('The settings of reward points', 'pointSettings'),
      // The administrator: only that set may cancel a payment.
      needs('edu.thanhToanHuy', 'void'),
      async (c) => c.json({ data: await settings() }),
    );

    router.post(
      '/diemThuong/caiDat/luu',
      declare('Change the settings of reward points', 'savePointSettings'),
      describeAudit({ resource: 'eduMucDiem', action: 'savePointSettings' }),
      needs('edu.thanhToanHuy', 'void'),
      apiValidator('json', SettingsInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        await database.transaction(async (connection) => {
          const q = connection.query;
          for (const level of input.muc ?? []) {
            const values = {
              diem: level.diem,
              nguoiSuaId: userId,
              updatedAt: new Date().toISOString(),
            };
            const updated = await q
              .updateTable('eduMucDiem')
              .set(values)
              .where('loai', '=', level.loai)
              .execute();
            if (updated.updatedCount === 0)
              await q
                .insertInto('eduMucDiem')
                .values({ loai: level.loai, ...values })
                .execute();
          }
          for (const branch of input.coSo ?? []) {
            const current = await q
              .selectFrom('eduCoSo')
              .select('diemThuongTuNgay')
              .where('id', '=', branch.id)
              .executeTakeFirst();
            if (!current)
              throw eduError(
                'NOT_FOUND',
                'EDU_BRANCH_NOT_FOUND',
                'Branch not found.',
              );
            const before = isCalendarDay(current.diemThuongTuNgay)
              ? current.diemThuongTuNgay
              : null;
            if (branch.tuNgay === before) continue;
            // Points are never added for days already gone.
            if (branch.tuNgay !== null && branch.tuNgay < todayVn())
              throw eduError(
                'INVALID_ARGUMENT',
                'EDU_DATE_IN_PAST',
                'The date cannot be before today.',
                'tuNgay',
              );
            await q
              .updateTable('eduCoSo')
              .set({ diemThuongTuNgay: branch.tuNgay })
              .where('id', '=', branch.id)
              .execute();
          }
        });
        return c.json({ data: await settings() });
      },
    );

    return new Hono().route('/', router);
  }),
];
