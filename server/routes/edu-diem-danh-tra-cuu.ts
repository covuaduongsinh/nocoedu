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
import { buildFilter, type FilterBuilder } from '@nocobase/repository-input';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { freeCoaches } from '../edu/ban-lich.js';
import { coachIds } from '../edu/coach.js';
import { anyOfNode, anyOfText, inRanges } from '../edu/filters.js';
import { asText } from '../edu/names.js';
import { chunksOf, PAGE } from '../edu/read-all.js';
import {
  addMarks,
  daysOf,
  emptyCounts,
  keepsSession,
  rangeProblem,
  runsOf,
  rateOf,
  REGISTER_MODES,
  totalOf,
  type Counts,
} from '../edu/so-diem-danh.js';
import { ATTENDANCE_STATUSES, addDays, todayVn } from '../edu/so-du.js';
import { readMarks } from '../edu/vang-lien-tiep-doc.js';
import {
  ATTENDANCE_LOOK_BACK_DAYS,
  recentDays,
} from '../edu/vang-lien-tiep.js';
import {
  eduError,
  needs,
  optionalPolicy,
  policiesOf,
  policyOf,
  type EduEnv,
} from './edu-support.js';

/**
 * The attendance register (`POST /diemDanh/traCuu`, DS-62 phase 2): who attended which session of a period, seen by
 * session, by student or by teacher, with filters and pages read on the server.
 *
 * Every read goes through the policy of its own composite action, so a coach sees only their classes and a branch
 * manager only their branches: attendance rows through `edu.diemDanh` `view`, sessions through `edu.buoiHoc` `view`,
 * classes through `edu.lop` `view`, student names through `edu.hocVien` `view`. A branch, class or student outside the
 * caller's scope is not an error: it simply matches nothing (no probing). Filtering by date, class or teacher happens on
 * the sessions; the attendance rows are then counted per chunk of those sessions (`groupBy`, counts only travel).
 */
type Row = Record<string, unknown>;
interface Reader {
  findMany(input: unknown): Promise<Row[]>;
  groupBy(input: unknown): Promise<Row[]>;
}

const Id = z.coerce.number().int().positive();
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);

const Input = z
  .object({
    tuNgay: Day,
    denNgay: Day,
    coSoId: Id.optional(),
    lopId: Id.optional(),
    hlvId: z.string().trim().min(1).max(64).optional(),
    hocVienId: Id.optional(),
    nhomId: Id.optional(),
    trangThai: z.enum(ATTENDANCE_STATUSES).optional(),
    cheDo: z.enum(REGISTER_MODES),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    offset: z.coerce.number().int().min(0).max(100_000).default(0),
  })
  .superRefine((input, ctx) => {
    const problem = rangeProblem(input.tuNgay, input.denNgay);
    if (problem)
      ctx.addIssue({ code: 'custom', path: ['denNgay'], message: problem });
  });
type InputType = z.infer<typeof Input>;

/** Sessions whose attendance is counted in one query. */
const SESSION_CHUNK = 2000;
/** Sessions read in one request to the repository. */
const SESSION_PAGE = 1000;
/** The most sessions one lookup covers; a bigger period must be narrowed to a class or a branch. */
const MAX_SESSIONS = 20_000;
/** The most classes read for the filters (a club has far fewer). */
const MAX_CLASSES = 5_000;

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

const num = (value: unknown): number => Number(value);

interface Session {
  readonly id: number;
  readonly lopId: number;
  readonly ngay: string;
  readonly gioBatDau: string;
  readonly gioKetThuc: string;
  readonly hlvId: string | null;
  readonly loai: string;
  readonly trangThai: string;
}

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of [
      '/diemDanh/traCuu',
      '/diemDanh/ganDay',
      '/diemDanh/giaoVien',
      '/diemDanh/nhatKy',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 16 * 1024 }),
      );
    }

    const reader = (collection: string, policy: unknown): Reader =>
      database
        .repository(collection)
        .withPolicy(policy as never) as unknown as Reader;

    const byId = (s: { field: (n: string) => { asc: () => unknown } }) =>
      s.field('id').asc();

    /** Every row the policy lets through, page by page, ordered by id. Throws when there are more than `cap`. */
    async function readAll(
      repository: Reader,
      filter: unknown,
      cap: number,
      pageSize = PAGE,
    ): Promise<Row[]> {
      const rows: Row[] = [];
      for (let offset = 0; ; offset += pageSize) {
        const page = await repository.findMany({
          ...(filter ? { filter } : {}),
          sort: byId,
          limit: pageSize,
          offset,
        });
        rows.push(...page);
        if (page.length < pageSize) break;
        if (rows.length >= cap) {
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_RANGE_TOO_LARGE',
            'The period covers too many records. Narrow it to a branch, a class or fewer days.',
          );
        }
      }
      return rows;
    }

    async function policyFor(
      c: Parameters<typeof policiesOf>[0],
      resource: string,
      collection: string,
    ): Promise<unknown> {
      const policy = (await policiesOf(c, resource, 'view'))[collection];
      if (!policy) {
        throw eduError(
          'PERMISSION_DENIED',
          'EDU_PERMISSION_DENIED',
          'This action is not allowed.',
        );
      }
      return policy;
    }

    /** The classes the caller may see, narrowed by the branch and class filters. */
    async function visibleClasses(
      c: Parameters<typeof policiesOf>[0],
      input: Pick<InputType, 'coSoId' | 'lopId'>,
    ): Promise<Row[]> {
      const classes = reader('eduLop', await policyFor(c, 'edu.lop', 'eduLop'));
      const conditions = (f: FilterBuilder) => [
        ...(input.coSoId ? [f.number('coSoId').eq(input.coSoId)] : []),
        ...(input.lopId ? [f.number('id').eq(input.lopId)] : []),
      ];
      const filter =
        input.coSoId || input.lopId
          ? buildFilter((f) => f.and(conditions(f)))
          : undefined;
      return readAll(classes, filter, MAX_CLASSES);
    }

    /** `id` and `name` of staff accounts: nothing else of a user is read. */
    async function staffNames(
      ids: readonly string[],
    ): Promise<Map<string, string>> {
      const names = new Map<string, string>();
      for (const part of chunksOf([...new Set(ids)], 200)) {
        const users = await database
          .connection()
          .query.selectFrom('user')
          .select(['id', 'name'])
          .where('id', 'in', part)
          .execute();
        for (const user of users) names.set(asText(user.id), asText(user.name));
      }
      return names;
    }

    // The last days of class of some students (V-11), by the same rule as the care queue. Only the marks the caller
    // may read in the register are used.
    router.post(
      '/diemDanh/ganDay',
      declare('The last lessons of some students', 'recentAttendance'),
      needs('edu.diemDanh', 'view'),
      apiValidator(
        'json',
        z.object({ hocVienIds: z.array(Id).min(1).max(100) }),
      ),
      async (c) => {
        const { hocVienIds } = c.req.valid('json');
        const attendance = reader('eduDiemDanh', policyOf(c, 'eduDiemDanh'));
        const today = todayVn();
        const marks = await readMarks(
          database.connection().query,
          hocVienIds,
          addDays(today, -ATTENDANCE_LOOK_BACK_DAYS),
          today,
        );
        const ids = [...marks.values()].flat().map((mark) => mark.id);
        const visible = new Set<number>();
        for (const part of chunksOf(ids, 400)) {
          const rows = await readAll(
            attendance,
            buildFilter((f) => anyOfNode(f, 'id', part)),
            part.length + PAGE,
          );
          for (const row of rows) visible.add(num(row.id));
        }
        return c.json({
          data: [...marks].map(([hocVienId, list]) => ({
            hocVienId,
            buoi: recentDays(
              list.filter((mark) => visible.has(mark.id)),
              5,
            ),
          })),
        });
      },
    );

    router.post(
      '/diemDanh/traCuu',
      declare(
        'Attendance register: sessions, students or teachers of a period',
        'lookUpAttendance',
      ),
      needs('edu.diemDanh', 'view'),
      apiValidator('json', Input),
      async (c) => {
        const input = c.req.valid('json');
        const attendance = reader('eduDiemDanh', policyOf(c, 'eduDiemDanh'));
        const sessionsPolicy = await policyFor(c, 'edu.buoiHoc', 'eduBuoiHoc');
        const hasAttendanceFilter = Boolean(
          input.hocVienId || input.trangThai || input.nhomId,
        );

        const classes = await visibleClasses(c, input);
        const empty = {
          data: [] as unknown[],
          meta: {
            count: 0,
            cheDo: input.cheDo,
            tuNgay: input.tuNgay,
            denNgay: input.denNgay,
            tongHop: summary(0, emptyCounts()),
          },
        };
        // A branch or class that is not visible matches nothing; with neither filter the session policy alone decides.
        if ((input.coSoId || input.lopId) && classes.length === 0)
          return c.json(empty);

        // A group is a set of students: the marks counted are those of the students the caller sees in that group. A
        // group that is not visible, or has nobody in it, matches nothing.
        let groupStudentIds: number[] | undefined;
        if (input.nhomId) {
          groupStudentIds = (
            await readAll(
              reader(
                'eduHocVien',
                await policyFor(c, 'edu.hocVien', 'eduHocVien'),
              ),
              buildFilter((f) => f.number('nhomId').eq(input.nhomId as number)),
              MAX_CLASSES,
            )
          ).map((row) => num(row.id));
          if (groupStudentIds.length === 0) return c.json(empty);
        }

        const classIds = classes.map((row) => num(row.id));
        // A teacher filter also matches the sessions where that teacher assisted or co-taught (D3-01b).
        const helped = input.hlvId
          ? (
              await database
                .connection()
                .query.selectFrom('eduBuoiHocGiaoVien')
                .select('buoiHocId')
                .where('userId', '=', input.hlvId)
                .where('ngay', '>=', input.tuNgay)
                .where('ngay', '<=', input.denNgay)
                .execute()
            ).map((row) => num(row.buoiHocId))
          : [];
        const sessions: Session[] = (
          await readAll(
            reader('eduBuoiHoc', sessionsPolicy),
            buildFilter((f) =>
              f.and([
                anyOfText(f, 'ngay', daysOf(input.tuNgay, input.denNgay)),
                ...(input.coSoId || input.lopId
                  ? [anyOfNode(f, 'lopId', classIds)]
                  : []),
                ...(input.hlvId
                  ? [
                      f.or([
                        f.string('hlvId').eq(input.hlvId),
                        ...(helped.length ? [anyOfNode(f, 'id', helped)] : []),
                      ]),
                    ]
                  : []),
              ]),
            ),
            MAX_SESSIONS,
            SESSION_PAGE,
          )
        ).map((row) => ({
          id: num(row.id),
          lopId: num(row.lopId),
          ngay: asText(row.ngay),
          gioBatDau: asText(row.gioBatDau),
          gioKetThuc: asText(row.gioKetThuc),
          hlvId: row.hlvId == null ? null : asText(row.hlvId),
          loai: asText(row.loai),
          trangThai: asText(row.trangThai),
        }));
        if (sessions.length === 0) return c.json(empty);

        // Marks of those sessions, counted by the database: per session, or per student for the student view.
        const by = input.cheDo === 'hocVien' ? 'hocVienId' : 'buoiHocId';
        const marks = new Map<number, Counts>();
        for (const part of chunksOf(sessions, SESSION_CHUNK)) {
          const filter = buildFilter((f) =>
            f.and([
              // Sessions that follow each other become one range, so the database reads an index, not one id at a time.
              inRanges(
                f,
                'buoiHocId',
                runsOf(part.map((session) => session.id)),
              ),
              ...(input.hocVienId
                ? [f.number('hocVienId').eq(input.hocVienId)]
                : []),
              ...(groupStudentIds
                ? [anyOfNode(f, 'hocVienId', groupStudentIds)]
                : []),
              ...(input.trangThai
                ? [f.string('trangThai').eq(input.trangThai)]
                : []),
            ]),
          );
          const groups = await attendance.groupBy({
            by: [by, 'trangThai'],
            aggregate: (a: { count: () => unknown }) => ({ n: a.count() }),
            filter,
          });
          for (const group of groups) {
            const key = num(group[by]);
            const counts = marks.get(key) ?? emptyCounts();
            addMarks(counts, asText(group.trangThai), num(group.n));
            marks.set(key, counts);
          }
        }

        const kept = sessions.filter((session) =>
          input.cheDo === 'hocVien'
            ? true
            : keepsSession(hasAttendanceFilter, marks.get(session.id)),
        );
        const all = emptyCounts();
        for (const counts of marks.values()) {
          all.coMat += counts.coMat;
          all.vangCoPhep += counts.vangCoPhep;
          all.vangKhongPhep += counts.vangKhongPhep;
          all.vangKhongBu += counts.vangKhongBu;
          all.hocBu += counts.hocBu;
        }
        const tongHop = summary(kept.length, all);

        if (input.cheDo === 'buoi') {
          const ordered = [...kept].sort(
            (a, b) =>
              b.ngay.localeCompare(a.ngay) ||
              a.gioBatDau.localeCompare(b.gioBatDau) ||
              a.id - b.id,
          );
          const page = ordered.slice(input.offset, input.offset + input.limit);
          return c.json({
            data: page.map((session) => {
              const counts = marks.get(session.id) ?? emptyCounts();
              return {
                buoiHocId: session.id,
                lopId: session.lopId,
                ngay: session.ngay,
                gioBatDau: session.gioBatDau,
                gioKetThuc: session.gioKetThuc,
                hlvId: session.hlvId,
                loai: session.loai,
                trangThai: session.trangThai,
                ...counts,
                tong: totalOf(counts),
              };
            }),
            meta: meta(input, ordered.length, tongHop),
          });
        }

        if (input.cheDo === 'giaoVien') {
          const perTeacher = new Map<
            string,
            {
              soCa: number;
              soCaChinh: number;
              soCaTroGiang: number;
              soCaDaDiemDanh: number;
              counts: Counts;
            }
          >();
          const entryOf = (key: string) => {
            const entry = perTeacher.get(key) ?? {
              soCa: 0,
              soCaChinh: 0,
              soCaTroGiang: 0,
              soCaDaDiemDanh: 0,
              counts: emptyCounts(),
            };
            perTeacher.set(key, entry);
            return entry;
          };
          for (const session of kept) {
            if (input.hlvId && session.hlvId !== input.hlvId) continue;
            const entry = entryOf(session.hlvId ?? '');
            entry.soCa += 1;
            entry.soCaChinh += 1;
            if (session.trangThai === 'da_diem_danh') entry.soCaDaDiemDanh += 1;
            const counts = marks.get(session.id);
            if (counts) {
              entry.counts.coMat += counts.coMat;
              entry.counts.vangCoPhep += counts.vangCoPhep;
              entry.counts.vangKhongPhep += counts.vangKhongPhep;
              entry.counts.vangKhongBu += counts.vangKhongBu;
              entry.counts.hocBu += counts.hocBu;
            }
          }
          // Assistants and co-teachers of those sessions (D3-01b): they count the session under their own role, and the
          // marks stay with the main teacher. The sessions were found through the caller's own policy.
          const keptById = new Map(
            kept.map((session) => [session.id, session]),
          );
          const hasTeacherFilter = Boolean(input.hlvId);
          for (const part of chunksOf([...keptById.keys()], SESSION_CHUNK)) {
            const helpers = await database
              .connection()
              .query.selectFrom('eduBuoiHocGiaoVien')
              .select(['buoiHocId', 'userId', 'vaiTro'])
              .where('buoiHocId', 'in', part)
              .execute();
            for (const helper of helpers) {
              const session = keptById.get(num(helper.buoiHocId));
              if (!session) continue;
              if (hasTeacherFilter && asText(helper.userId) !== input.hlvId)
                continue;
              const entry = entryOf(asText(helper.userId));
              entry.soCa += 1;
              if (helper.vaiTro === 'chinh') entry.soCaChinh += 1;
              else entry.soCaTroGiang += 1;
              if (session.trangThai === 'da_diem_danh')
                entry.soCaDaDiemDanh += 1;
            }
          }
          const ordered = [...perTeacher.entries()].sort(
            (a, b) => b[1].soCa - a[1].soCa || a[0].localeCompare(b[0]),
          );
          const page = ordered.slice(input.offset, input.offset + input.limit);
          const names = await staffNames(
            page.map(([id]) => id).filter(Boolean),
          );
          return c.json({
            data: page.map(([id, entry]) => ({
              hlvId: id || null,
              hlvTen: id ? (names.get(id) ?? '') : '',
              soCa: entry.soCa,
              soCaChinh: entry.soCaChinh,
              soCaTroGiang: entry.soCaTroGiang,
              soCaDaDiemDanh: entry.soCaDaDiemDanh,
              soLuot: totalOf(entry.counts),
              ...entry.counts,
              tyLe: rateOf(entry.counts),
            })),
            meta: meta(input, ordered.length, tongHop),
          });
        }

        // By student: one row per student who has a mark in the period.
        const students = [...marks.entries()]
          .filter(([, counts]) => totalOf(counts) > 0)
          .sort((a, b) => a[0] - b[0]);
        const page = students.slice(input.offset, input.offset + input.limit);
        const named = new Map<number, Row>();
        if (page.length > 0) {
          const rows = await reader(
            'eduHocVien',
            await policyFor(c, 'edu.hocVien', 'eduHocVien'),
          ).findMany({
            filter: buildFilter((f) =>
              anyOfNode(
                f,
                'id',
                page.map(([id]) => id),
              ),
            ),
            limit: PAGE,
          });
          for (const row of rows) named.set(num(row.id), row);
        }
        return c.json({
          data: page.map(([id, counts]) => ({
            hocVienId: id,
            ma: asText(named.get(id)?.ma),
            hoTen: asText(named.get(id)?.hoTen),
            lopId:
              named.get(id)?.lopId == null ? null : num(named.get(id)?.lopId),
            ...counts,
            tong: totalOf(counts),
            tyLe: rateOf(counts),
          })),
          meta: meta(input, students.length, {
            ...tongHop,
            soHocVien: students.length,
          }),
        });
      },
    );

    // The teachers a caller may filter by: those of the classes the caller sees (a coach: themselves).
    router.post(
      '/diemDanh/giaoVien',
      declare(
        'Teachers of the classes the caller may see',
        'listAttendanceTeachers',
      ),
      needs('edu.diemDanh', 'view'),
      apiValidator(
        'query',
        z.object({
          ungVien: z.enum(['1']).optional(),
          buoiHocId: z.coerce.number().int().positive().optional(),
        }),
      ),
      async (c) => {
        const classes = await visibleClasses(c, {});
        const ids = [
          ...new Set(
            classes
              .map((row) => (row.hlvId == null ? '' : asText(row.hlvId)))
              .filter(Boolean),
          ),
        ];
        // `?ungVien=1`: the choices for "change the teacher of a session", every coach, only for a person who holds
        // that action (D3-01a). Otherwise the list is the teachers of the classes the caller sees.
        const { ungVien, buoiHocId } = c.req.valid('query');
        const assignPolicy =
          ungVien === '1'
            ? await optionalPolicy(
                c,
                'edu.buoiHoc',
                'assignTeacher',
                'eduBuoiHoc',
              )
            : undefined;
        if (assignPolicy) ids.push(...(await coachIds(database)));
        let listed = [...new Set(ids)];
        // E-02 PR2: `&buoiHocId=` offers only the coaches free at that session (the session itself is no clash), and counts the
        // others without naming them.
        let soBan: number | undefined;
        if (assignPolicy && buoiHocId !== undefined) {
          const session = await database
            .repository('eduBuoiHoc')
            .withPolicy(assignPolicy)
            .findOne({ filter: { id: buoiHocId } });
          if (!session)
            throw eduError(
              'NOT_FOUND',
              'EDU_SESSION_NOT_FOUND',
              'Session not found.',
            );
          const found = await freeCoaches(database.connection().query, listed, {
            ngay: asText(session.ngay).slice(0, 10),
            gioBatDau: asText(session.gioBatDau),
            gioKetThuc: asText(session.gioKetThuc),
            lopId: Number(session.lopId),
            buoiHocId,
          });
          listed = found.free;
          soBan = found.busy;
        }
        const names = await staffNames(listed);
        return c.json({
          data: listed
            .map((id) => ({ id, ten: names.get(id) ?? '' }))
            .sort((a, b) => a.ten.localeCompare(b.ten, 'vi')),
          ...(soBan === undefined ? {} : { meta: { soBan } }),
        });
      },
    );

    // The corrections made to the register of one session, newest first, for the rows the caller may see.
    router.post(
      '/diemDanh/nhatKy',
      declare(
        'History of attendance corrections of a session',
        'attendanceLog',
      ),
      needs('edu.diemDanh', 'view'),
      apiValidator('json', z.object({ buoiHocId: Id })),
      async (c) => {
        const { buoiHocId } = c.req.valid('json');
        const attendance = reader('eduDiemDanh', policyOf(c, 'eduDiemDanh'));
        const visible = await readAll(
          attendance,
          buildFilter((f) => f.number('buoiHocId').eq(buoiHocId)),
          MAX_SESSIONS,
        );
        if (visible.length === 0) return c.json({ data: [] });
        const rows = await database
          .connection()
          .query.selectFrom('eduDiemDanhNhatKy')
          .select([
            'id',
            'hocVienId',
            'trangThaiCu',
            'trangThaiMoi',
            'daLamBtvnCu',
            'daLamBtvnMoi',
            'nhanXetCu',
            'nhanXetMoi',
            'nguoiSuaId',
            'luc',
          ])
          .where(
            'diemDanhId',
            'in',
            visible.map((row) => num(row.id)),
          )
          .orderBy('id', 'desc')
          .execute();
        const names = await staffNames(
          rows.map((row) => asText(row.nguoiSuaId)),
        );
        return c.json({
          data: rows.map((row) => ({
            ...row,
            id: num(row.id),
            hocVienId: num(row.hocVienId),
            daLamBtvnCu: Boolean(row.daLamBtvnCu),
            daLamBtvnMoi: Boolean(row.daLamBtvnMoi),
            nguoiSua: names.get(asText(row.nguoiSuaId)) ?? null,
          })),
        });
      },
    );

    return new Hono().route('/', router);
  }),
];

function summary(soCa: number, counts: Counts) {
  return {
    soCa,
    soLuot: totalOf(counts),
    ...counts,
    tyLe: rateOf(counts),
  };
}

function meta(
  input: InputType,
  count: number,
  tongHop: ReturnType<typeof summary> & { soHocVien?: number },
) {
  return {
    count,
    cheDo: input.cheDo,
    tuNgay: input.tuNgay,
    denNgay: input.denNgay,
    tongHop,
  };
}
