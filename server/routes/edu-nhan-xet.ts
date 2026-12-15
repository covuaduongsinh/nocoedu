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
import {
  databaseManagerToken,
  isUniqueConstraintViolation,
} from '@nocobase/db';
import { buildFilter, buildSort } from '@nocobase/repository-input';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { anyOf } from '../edu/filters.js';
import { asText, shortName } from '../edu/names.js';
import { suggestComment } from '../edu/nhan-xet-goi-y.js';
import { chunksOf, PAGE, readAllRows, type Row } from '../edu/read-all.js';
import {
  COMMENT_DRAFT,
  COMMENT_PUBLISHED,
  eduMessage,
  PERIOD_PATTERN,
  sessionsOfPeriod,
} from '../edu/nhan-xet.js';
import { ABSENT_STATUSES, asBoolean, isPresentStatus } from '../edu/so-du.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  optionalPolicy,
  policiesOf,
  policyOf,
  type EduEnv,
} from './edu-support.js';

/**
 * Monthly comments. A coach writes one comment per student and month for the classes they teach; the text is built
 * for the coach to paste into Zalo (no Zalo integration). Writing is authorized by `edu.nhanXet.write` over the
 * `edu.myClasses` scope, and the student must be one the caller sees, so a coach cannot comment on another class.
 *
 * A comment is a draft until somebody who holds `edu.nhanXet.publish` (administrator, branch manager over their
 * branches) publishes it; a published comment cannot be edited until it is withdrawn. Only the routes here write the
 * collection: the generic record writes are refused.
 */
const Id = z.coerce.number().int().positive();
const Month = z.string().regex(PERIOD_PATTERN);

const SaveInput = z.object({
  hocVienId: Id,
  thang: Month,
  noiDung: z.string().trim().min(1).max(3000),
});

const ExportInput = z.object({
  thang: Month,
  lopId: Id.optional(),
  hocVienId: Id.optional(),
});

/** The most comments one request lists, publishes or withdraws. */
const PUBLISH_MAX = 200;

const PendingInput = z.object({
  thang: Month.optional(),
  lopId: Id.optional(),
});

const PublishInput = z.object({
  ids: z.array(Id).min(1).max(PUBLISH_MAX),
  xacNhan: z.literal(true),
});

const HistoryInput = z.object({
  hocVienId: Id,
  thang: z.string().optional(),
});

const AiPromptInput = z.object({
  hocVienId: Id,
  thang: z.string(),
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

interface HistoryRow {
  diemDanhId: number;
  buoiHocId: number;
  trangThai: string;
  daLamBtvn: boolean;
  nhanXet: string;
  yThucDiem: number | null;
  soBuoiDaTru: number;
  ngay: string;
  gioBatDau: string;
  lopTen: string;
}

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    /**
     * The student, only when the caller's `edu.hocVien` scope covers them (anything else is "not found"), and the
     * attendance of that student the caller may see, newest first, with the session behind each row. Attendance and
     * sessions are read through the policies of `edu.diemDanh` and `edu.buoiHoc`; the awareness score is not a
     * permission field, so it is read directly for the rows the policy already returned. A period key (month, `Kn`
     * or `CN`) keeps the sessions of that period only; without one, every session, or the newest `fallbackLimit`.
     */
    async function studentHistory(
      c: Parameters<typeof policiesOf>[0],
      hocVienId: number,
      thang: string | undefined,
      fallbackLimit?: number,
    ): Promise<{ student: Row; rows: HistoryRow[] }> {
      const studentPolicy = (await policiesOf(c, 'edu.hocVien', 'view'))
        .eduHocVien;
      const student = studentPolicy
        ? await database
            .repository('eduHocVien')
            .withPolicy(studentPolicy)
            .findOne({ filter: { id: hocVienId } })
        : null;
      if (!student) {
        throw eduError(
          'NOT_FOUND',
          'EDU_STUDENT_NOT_FOUND',
          'Student not found.',
        );
      }
      const attendancePolicy = (await policiesOf(c, 'edu.diemDanh', 'view'))
        .eduDiemDanh;
      const sessionPolicy = (await policiesOf(c, 'edu.buoiHoc', 'view'))
        .eduBuoiHoc;
      if (!attendancePolicy || !sessionPolicy) {
        throw eduError(
          'PERMISSION_DENIED',
          'EDU_PERMISSION_DENIED',
          'This action is not allowed.',
        );
      }
      const marks = await readAllRows(
        database,
        'eduDiemDanh',
        attendancePolicy,
        anyOf('hocVienId', [hocVienId]),
        5000,
      );
      const sessions = new Map<number, Row>();
      for (const part of chunksOf(
        [...new Set(marks.map((m) => Number(m.buoiHocId)))],
        PAGE,
      )) {
        for (const session of await readAllRows(
          database,
          'eduBuoiHoc',
          sessionPolicy,
          anyOf('id', part),
          PAGE,
        )) {
          sessions.set(Number(session.id), session);
        }
      }
      let joined = marks.flatMap((mark) => {
        const session = sessions.get(Number(mark.buoiHocId));
        return session
          ? [
              {
                mark,
                session,
                ngay: asText(session.ngay),
                gioBatDau: asText(session.gioBatDau),
                trangThai: asText(mark.trangThai),
              },
            ]
          : [];
      });
      const period = thang && PERIOD_PATTERN.test(thang) ? thang : undefined;
      if (period) joined = sessionsOfPeriod(joined, period);
      joined.sort(
        (a, b) =>
          asText(b.session.ngay).localeCompare(asText(a.session.ngay)) ||
          asText(b.session.gioBatDau).localeCompare(
            asText(a.session.gioBatDau),
          ),
      );
      if (!period && fallbackLimit) joined = joined.slice(0, fallbackLimit);

      const classPolicy = await (async () => {
        try {
          return (await policiesOf(c, 'edu.lop', 'view')).eduLop;
        } catch {
          return undefined;
        }
      })();
      const classNames = new Map<number, string>();
      if (classPolicy) {
        for (const part of chunksOf(
          [...new Set(joined.map(({ session }) => Number(session.lopId)))],
          PAGE,
        )) {
          for (const lop of await readAllRows(
            database,
            'eduLop',
            classPolicy,
            anyOf('id', part),
            PAGE,
          )) {
            classNames.set(Number(lop.id), asText(lop.ten));
          }
        }
      }
      const scores = new Map<number, number>();
      const q = database.connection().query;
      for (const part of chunksOf(
        joined.map(({ mark }) => Number(mark.id)),
        200,
      )) {
        for (const row of await q
          .selectFrom('eduDiemDanh')
          .select(['id', 'yThucDiem'])
          .where('id', 'in', part)
          .execute()) {
          if (row.yThucDiem != null) {
            scores.set(Number(row.id), Number(row.yThucDiem));
          }
        }
      }
      return {
        student,
        rows: joined.map(({ mark, session }) => ({
          diemDanhId: Number(mark.id),
          buoiHocId: Number(mark.buoiHocId),
          trangThai: asText(mark.trangThai),
          daLamBtvn: asBoolean(mark.daLamBtvn),
          nhanXet: mark.nhanXet ? asText(mark.nhanXet) : '',
          yThucDiem: scores.get(Number(mark.id)) ?? null,
          soBuoiDaTru: Number(mark.soBuoiDaTru),
          ngay: asText(session.ngay),
          gioBatDau: asText(session.gioBatDau),
          lopTen: classNames.get(Number(session.lopId)) ?? '',
        })),
      };
    }

    const published = () =>
      eduError(
        'FAILED_PRECONDITION',
        'EDU_COMMENT_PUBLISHED',
        'This comment is published. Withdraw it before editing.',
      );

    // The record API only reads this collection; these answer a write attempt with 403 instead of "no such path". The
    // text is written by `/nhanXet/luu` and the status by the publish routes. The generic MCP tools, which write
    // through the repository, are shut out by `mcp-blocklist.ts`.
    for (const method of ['createOne', 'updateOne', 'deleteOne']) {
      // Hidden from the API document: these answer a write attempt with 403, they are not a contract to call.
      router.use(
        `/nhanXetThang/${method}`,
        describeRoute({ hide: true }),
        auth.required(),
        () => {
          throw eduError(
            'PERMISSION_DENIED',
            'EDU_PERMISSION_DENIED',
            'This action is not allowed.',
          );
        },
      );
    }

    for (const path of [
      '/nhanXet/choPhatHanh',
      '/nhanXet/phatHanh',
      '/nhanXet/thuHoiPhatHanh',
      '/nhanXet/luu',
      '/nhanXet/xuatVanBan',
      '/nhanXet/lichSuBuoiHoc',
      '/nhanXet/aiGoiY',
      '/nhanXet/nhapCaLop',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 32 * 1024 }),
      );
    }

    router.post(
      '/nhanXet/luu',
      declare(
        'Write or replace the monthly comment of a student',
        'saveComment',
      ),
      needs('edu.nhanXet', 'write'),
      apiValidator('json', SaveInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const policy = policyOf(c, 'eduNhanXetThang');
        const studentPolicy = (await policiesOf(c, 'edu.hocVien', 'view'))
          .eduHocVien;
        const result = await database.transaction(async (connection) => {
          const student = studentPolicy
            ? await connection
                .repository('eduHocVien')
                .withPolicy(studentPolicy)
                .findOne({ filter: { id: input.hocVienId } })
            : null;
          if (!student || student.lopId == null) {
            throw eduError(
              'NOT_FOUND',
              'EDU_STUDENT_NOT_FOUND',
              'Student not found.',
            );
          }
          const comments = connection
            .repository('eduNhanXetThang')
            .withPolicy(policy);
          const existing = await comments.findOne({
            filter: (f) =>
              f.and([
                f.number('hocVienId').eq(input.hocVienId),
                f.string('thang').eq(input.thang),
                f.string('hlvId').eq(userId),
              ]),
          });
          if (existing) {
            // The status is part of the predicate: a comment published while this request ran is not changed.
            const updated = await comments.updateMany({
              filter: (f) =>
                f.and([
                  f.number('id').eq(Number(existing.id)),
                  f.string('trangThai').eq(COMMENT_DRAFT),
                ]),
              values: { noiDung: input.noiDung },
            });
            if (updated.updatedCount !== 1) throw published();
            return { id: Number(existing.id) };
          }
          const created = await comments.createOne({
            values: {
              hocVienId: input.hocVienId,
              lopId: Number(student.lopId),
              hlvId: userId,
              thang: input.thang,
              noiDung: input.noiDung,
            },
          });
          const id = Number(created.record.id);
          // The class of the new comment must be one the caller teaches (or manages).
          if (!(await comments.findOne({ filter: { id } }))) {
            throw eduError(
              'PERMISSION_DENIED',
              'EDU_OUT_OF_SCOPE',
              'You may not write a comment here.',
            );
          }
          return { id };
        });
        return c.json({ data: result }, 201);
      },
    );

    router.post(
      '/nhanXet/choPhatHanh',
      declare('The draft comments waiting to be published', 'pendingComments'),
      needs('edu.nhanXet', 'publish'),
      apiValidator('json', PendingInput),
      async (c) => {
        const input = c.req.valid('json');
        const comments = database
          .repository('eduNhanXetThang')
          .withPolicy(policyOf(c, 'eduNhanXetThang'));
        const filter = buildFilter((f) =>
          f.and([
            f.string('trangThai').eq(COMMENT_DRAFT),
            ...(input.thang ? [f.string('thang').eq(input.thang)] : []),
            ...(input.lopId ? [f.number('lopId').eq(input.lopId)] : []),
          ]),
        );
        const tong = await comments.count({ filter });
        const rows = await comments.findMany({
          filter,
          sort: buildSort((s) => [
            s.field('thang').desc(),
            s.field('lopId').asc(),
            s.field('id').asc(),
          ]),
          limit: PUBLISH_MAX,
        });
        // Names come through the caller's own scopes; a row whose student or class is outside them has none.
        const byId = async (
          resource: string,
          collection: string,
          ids: number[],
        ): Promise<Map<number, Row>> => {
          const policy = await optionalPolicy(c, resource, 'view', collection);
          const found = new Map<number, Row>();
          if (!policy) return found;
          for (const part of chunksOf([...new Set(ids)], PAGE)) {
            for (const row of await readAllRows(
              database,
              collection,
              policy,
              anyOf('id', part),
              PAGE,
            )) {
              found.set(Number(row.id), row);
            }
          }
          return found;
        };
        const students = await byId(
          'edu.hocVien',
          'eduHocVien',
          rows.map((row) => Number(row.hocVienId)),
        );
        const classes = await byId(
          'edu.lop',
          'eduLop',
          rows.map((row) => Number(row.lopId)),
        );
        return c.json({
          data: {
            tong,
            danhSach: rows.map((row) => {
              const student = students.get(Number(row.hocVienId));
              return {
                id: Number(row.id),
                hocVienId: Number(row.hocVienId),
                ma: student ? asText(student.ma) : '',
                hoTen: student ? asText(student.hoTen) : '',
                lopId: Number(row.lopId),
                lopTen: asText(classes.get(Number(row.lopId))?.ten ?? ''),
                thang: asText(row.thang),
                noiDung: asText(row.noiDung),
              };
            }),
          },
        });
      },
    );

    /**
     * Publishes (or withdraws) the comments of `ids` that are in the caller's publish scope. Asking twice changes
     * nothing the second time: only a comment in the other state is written, so the first publisher and time stay.
     * An id outside the scope is answered like one that does not exist.
     */
    for (const route of [
      {
        path: '/nhanXet/phatHanh',
        summary: 'Publish monthly comments to the parents',
        operationId: 'publishComments',
        from: COMMENT_DRAFT,
        to: COMMENT_PUBLISHED,
      },
      {
        path: '/nhanXet/thuHoiPhatHanh',
        summary: 'Withdraw published monthly comments',
        operationId: 'unpublishComments',
        from: COMMENT_PUBLISHED,
        to: COMMENT_DRAFT,
      },
    ]) {
      router.post(
        route.path,
        declare(route.summary, route.operationId),
        describeAudit({
          resource: 'eduNhanXetThang',
          action: route.operationId,
          captureBody: false,
          resolveTargets: auditedTargets,
        }),
        needs('edu.nhanXet', 'publish'),
        apiValidator('json', PublishInput),
        async (c) => {
          const ids = [...new Set(c.req.valid('json').ids)];
          const userId = currentUserId(c);
          const policy = policyOf(c, 'eduNhanXetThang');
          const publishing = route.to === COMMENT_PUBLISHED;
          const values = {
            trangThai: route.to,
            phatHanhLuc: publishing ? new Date().toISOString() : null,
            nguoiPhatHanhId: publishing ? userId : null,
          };
          const result = await database.transaction(async (connection) => {
            const comments = connection
              .repository('eduNhanXetThang')
              .withPolicy(policy);
            const visible = new Set(
              (
                await comments.findMany({
                  filter: anyOf('id', ids),
                  limit: ids.length,
                })
              ).map((row) => Number(row.id)),
            );
            const daDoi: number[] = [];
            const khongDoi: number[] = [];
            const khongThay: number[] = [];
            for (const id of ids) {
              if (!visible.has(id)) {
                khongThay.push(id);
                continue;
              }
              const updated = await comments.updateMany({
                filter: (f) =>
                  f.and([
                    f.number('id').eq(id),
                    f.string('trangThai').eq(route.from),
                  ]),
                values,
              });
              (updated.updatedCount === 1 ? daDoi : khongDoi).push(id);
            }
            return { daDoi, khongDoi, khongThay };
          });
          c.set(
            'eduAuditTargets',
            result.daDoi.map((key) => ({
              collection: 'eduNhanXetThang',
              key,
            })),
          );
          return c.json({ data: result });
        },
      );
    }

    router.post(
      '/nhanXet/xuatVanBan',
      declare(
        'Plain text of the monthly comments, to paste into Zalo',
        'exportComments',
      ),
      needs('edu.nhanXet', 'view'),
      apiValidator('json', ExportInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const comments = await database
          .repository('eduNhanXetThang')
          .withPolicy(policyOf(c, 'eduNhanXetThang'))
          .findMany({
            filter: (f) =>
              f.and([
                f.string('thang').eq(input.thang),
                ...(input.lopId ? [f.number('lopId').eq(input.lopId)] : []),
                ...(input.hocVienId
                  ? [f.number('hocVienId').eq(input.hocVienId)]
                  : []),
              ]),
            sort: (s) => s.field('id').asc(),
            limit: 100,
          });
        const items: { hocVienId: number; ma: string; vanBan: string }[] = [];
        for (const comment of comments) {
          const student = await database
            .connection()
            .query.selectFrom('eduHocVien')
            .select(['id', 'ma', 'hoTen'])
            .where('id', '=', Number(comment.hocVienId))
            .executeTakeFirst();
          if (!student) continue;
          items.push({
            hocVienId: Number(student.id),
            ma: asText(student.ma),
            vanBan: eduMessage({
              studentName: shortName(asText(student.hoTen)),
              month: input.thang,
              comment: asText(comment.noiDung),
            }),
          });
        }
        // Who exported what, when and how many rows — never the names (knowledge document 05).
        await database
          .connection()
          .query.insertInto('eduXuatDuLieuNhatKy')
          .values({
            userId,
            loai: 'nhan_xet',
            boLoc: { thang: input.thang, lopId: input.lopId ?? null },
            soDong: items.length,
            createdAt: new Date(),
          })
          .execute();
        return c.json({ data: { soDong: items.length, danhSach: items } });
      },
    );

    // V-17: a draft for every student of a class who has no comment of the month, by anybody. The words come from the
    // register (V-16); nothing is overwritten and nothing is published.
    router.post(
      '/nhanXet/nhapCaLop',
      declare(
        'Draft the missing monthly comments of a class',
        'draftClassComments',
      ),
      needs('edu.nhanXet', 'write'),
      apiValidator(
        'json',
        z.object({
          lopId: Id,
          thang: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/u),
        }),
      ),
      async (c) => {
        const { lopId, thang } = c.req.valid('json');
        const userId = currentUserId(c);
        const policy = policyOf(c, 'eduNhanXetThang');
        const classPolicy = (await policiesOf(c, 'edu.lop', 'view')).eduLop;
        const studentPolicy = (await policiesOf(c, 'edu.hocVien', 'view'))
          .eduHocVien;
        const lop = classPolicy
          ? await database
              .repository('eduLop')
              .withPolicy(classPolicy)
              .findOne({ filter: { id: lopId } })
          : null;
        if (!lop || !studentPolicy) {
          throw eduError(
            'NOT_FOUND',
            'EDU_CLASS_NOT_FOUND',
            'Class not found.',
          );
        }
        const students = (
          await readAllRows(
            database,
            'eduHocVien',
            studentPolicy,
            anyOf('lopId', [lopId]),
            500,
          )
        ).filter((row) => asText(row.trangThai) === 'dang_hoc');
        const done = new Set<number>();
        for (const part of chunksOf(
          students.map((row) => Number(row.id)),
          400,
        )) {
          // Whoever wrote it: a second comment by another coach would be a duplicate to the family.
          const rows = await database
            .connection()
            .query.selectFrom('eduNhanXetThang')
            .select('hocVienId')
            .where('hocVienId', 'in', part)
            .where('thang', '=', thang)
            .execute();
          for (const row of rows) done.add(Number(row.hocVienId));
        }
        const result = { taoMoi: 0, daCo: 0, thieuDuLieu: 0 };
        for (const student of students) {
          const hocVienId = Number(student.id);
          if (done.has(hocVienId)) {
            result.daCo += 1;
            continue;
          }
          const { rows } = await studentHistory(c, hocVienId, thang);
          const noiDung = suggestComment({
            name: shortName(asText(student.hoTen)),
            period: thang,
            lessons: rows.length,
            attended: rows.filter((r) => isPresentStatus(String(r.trangThai)))
              .length,
            homeworkDone: rows.filter((r) => Boolean(r.daLamBtvn)).length,
          });
          if (!noiDung) {
            result.thieuDuLieu += 1;
            continue;
          }
          try {
            await database.transaction(async (connection) => {
              const comments = connection
                .repository('eduNhanXetThang')
                .withPolicy(policy);
              const created = await comments.createOne({
                values: { hocVienId, lopId, hlvId: userId, thang, noiDung },
              });
              const id = Number(created.record.id);
              if (!(await comments.findOne({ filter: { id } }))) {
                throw eduError(
                  'PERMISSION_DENIED',
                  'EDU_OUT_OF_SCOPE',
                  'You may not write a comment here.',
                );
              }
            });
            result.taoMoi += 1;
          } catch (error) {
            // Pressed twice at once: the first press already made it.
            if (!isUniqueConstraintViolation(error)) throw error;
            result.daCo += 1;
          }
        }
        return c.json({ data: result });
      },
    );

    router.post(
      '/nhanXet/lichSuBuoiHoc',
      declare(
        'Session remarks and attendance history of a student',
        'studentSessionHistory',
      ),
      needs('edu.nhanXet', 'view'),
      apiValidator('json', HistoryInput),
      async (c) => {
        const input = c.req.valid('json');
        const { rows } = await studentHistory(c, input.hocVienId, input.thang);
        const tongBuoi = rows.length;
        const soBuoiCoMat = rows.filter((r) =>
          isPresentStatus(String(r.trangThai)),
        ).length;
        const soBuoiVang = rows.filter((r) =>
          (ABSENT_STATUSES as readonly string[]).includes(String(r.trangThai)),
        ).length;
        const soLamBtvn = rows.filter((r) => Boolean(r.daLamBtvn)).length;
        const tyLeLamBtvn =
          tongBuoi > 0 ? Math.round((soLamBtvn / tongBuoi) * 100) : 0;
        const scores = rows
          .map((r) => r.yThucDiem)
          .filter((s): s is number => s != null);
        const diemYThucTb =
          scores.length > 0
            ? Number(
                (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1),
              )
            : null;
        const cacNhanXet = rows
          .map((r) => r.nhanXet.trim())
          .filter((t) => t.length > 0);

        return c.json({
          data: {
            danhSach: rows,
            thongKe: {
              tongBuoi,
              soBuoiCoMat,
              soBuoiVang,
              tyLeLamBtvn,
              diemYThucTb,
              cacNhanXet,
            },
          },
        });
      },
    );

    router.post(
      '/nhanXet/aiGoiY',
      declare(
        'Suggest the text of a periodic comment from the register of the period',
        'aiReviewRecommendation',
      ),
      needs('edu.nhanXet', 'write'),
      apiValidator('json', AiPromptInput),
      async (c) => {
        const input = c.req.valid('json');
        // The student must be one the caller sees; the sessions of the period, through the same policies.
        const { student, rows } = await studentHistory(
          c,
          input.hocVienId,
          input.thang,
          20,
        );
        const name = shortName(asText(student.hoTen));
        const coMat = rows.filter((r) =>
          isPresentStatus(String(r.trangThai)),
        ).length;
        const tongBuoi = rows.length;
        const vang = tongBuoi - coMat;
        const btvn = rows.filter((r) => Boolean(r.daLamBtvn)).length;
        const notes = rows
          .map((r) => r.nhanXet.trim())
          .filter((t) => t.length > 0);
        const scores = rows
          .map((r) => r.yThucDiem)
          .filter((s): s is number => s != null);
        const avgScore =
          scores.length > 0
            ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)
            : null;

        const banNhanXet = suggestComment({
          name,
          period: input.thang,
          lessons: tongBuoi,
          attended: coMat,
          homeworkDone: btvn,
        });

        return c.json({
          data: {
            goiY: banNhanXet,
            thongKe: {
              tongBuoi,
              coMat,
              vang,
              btvn,
              avgScore,
              ghiChuBuoiHoc: notes,
            },
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
