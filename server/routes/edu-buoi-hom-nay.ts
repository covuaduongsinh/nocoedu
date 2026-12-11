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
import { buildFilter } from '@nocobase/repository-input';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { extraStudentsOfLesson } from '../edu/ca-them.js';
import { AHEAD_DAYS, isForgotten, oldestFirst } from '../edu/buoi-quen.js';
import { anyOf, anyOfNode, anyOfText } from '../edu/filters.js';
import {
  assertEachStudentOnce,
  AwarenessList,
  RegisterList,
  SessionContent,
  TaughtChoice,
  writeRegister,
  writeSessionContent,
  writeTaughtSkills,
} from '../edu/luu-buoi.js';
import { asText } from '../edu/names.js';
import { isHoliday } from '../edu/ngay-nghi.js';
import { readAllRows, type Row } from '../edu/read-all.js';
import { addDays, todayVn } from '../edu/so-du.js';
import { checkTaughtChoice } from './edu-kien-thuc-chung.js';
import {
  currentUserId,
  eduError,
  needs,
  optionalPolicy,
  policyOf,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * "Hôm nay của tôi", the phone screen of a coach (L7).
 *
 * - `POST /homNay/cuaToi` lists the sessions of today that the signed-in person teaches (as the teacher of the session,
 *   as an assistant, or as the coach of the class when the session names no teacher), inside their own scope. It also
 *   lists, the same way, the sessions they forgot to take and those of the next 14 days (V-08).
 * - `POST /buoiHoc/soanGhi {buoiHocId}` suggests what to type: the plan written in the previous session of the class and
 *   the latest remark about each student. It writes nothing and reads only sessions and marks the caller may read.
 * - `POST /buoiHoc/luuTron` saves the register, the content, the awareness scores and the skills of a session in one
 *   transaction, with the same functions as the three routes that save them one by one (`server/edu/luu-buoi.ts`), so
 *   the balances and the ledger come out the same. Sending it again changes no balance (only a difference is ever
 *   deducted); an `Idempotency-Key` is optional and replays the first answer.
 */
const Id = z.coerce.number().int().positive();
const SaveAllInput = z.object({
  buoiHocId: Id,
  danhSach: RegisterList,
  noiDung: SessionContent.optional(),
  yThuc: AwarenessList.optional(),
  kyNang: z.array(TaughtChoice).max(20).optional(),
});

/** How many of the oldest forgotten sessions the phone screen lists; the total is always the real one. */
const MY_FORGOTTEN = 20;

/** How many earlier sessions of a class the draft looks through for the latest remark of each student. */
const DRAFT_SESSIONS = 20;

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

const sessionNotFound = () =>
  eduError('NOT_FOUND', 'EDU_SESSION_NOT_FOUND', 'Session not found.');

const timeKey = (row: { ngay?: unknown; gioBatDau?: unknown }): string =>
  `${asText(row.ngay).slice(0, 10)} ${asText(row.gioBatDau)}`;

type Query = DatabaseConnection['query'];

/**
 * Of the sessions the caller already sees, those they teach: as the teacher of the session, as an assistant, or as the
 * coach of the class when the session names no teacher. Oldest first.
 */
async function ownSessions(q: Query, userId: string, rows: readonly Row[]) {
  if (rows.length === 0) return [];
  const assisting = new Map(
    (
      await q
        .selectFrom('eduBuoiHocGiaoVien')
        .select(['buoiHocId', 'vaiTro'])
        .where('userId', '=', userId)
        .execute()
    ).map((row) => [Number(row.buoiHocId), asText(row.vaiTro)]),
  );
  const classes = new Map(
    (
      await q
        .selectFrom('eduLop')
        .select(['id', 'ten', 'coSoId', 'hlvId'])
        .where('id', 'in', [...new Set(rows.map((row) => Number(row.lopId)))])
        .execute()
    ).map((row) => [Number(row.id), row]),
  );
  const mine = rows.flatMap((row) => {
    const lop = classes.get(Number(row.lopId));
    const teacher = asText(row.hlvId);
    const vaiTro =
      assisting.get(Number(row.id)) ??
      (teacher === userId || (teacher === '' && asText(lop?.hlvId) === userId)
        ? 'chinh'
        : undefined);
    return lop && vaiTro ? [{ row, lop, vaiTro }] : [];
  });
  const result = [];
  for (const item of mine.sort((a, b) => oldestFirst(a.row, b.row)))
    result.push({
      ...item,
      holiday: await isHoliday(
        q,
        asText(item.row.ngay).slice(0, 10),
        Number(item.lop.coSoId),
      ),
    });
  return result;
}

const listed = ({
  row,
  lop,
  vaiTro,
  holiday,
}: Awaited<ReturnType<typeof ownSessions>>[number]) => {
  const calledOff = row.trangThai === 'hoan' || row.trangThai === 'huy';
  return {
    id: Number(row.id),
    lop: asText(lop.ten),
    ngay: asText(row.ngay).slice(0, 10),
    gioBatDau: asText(row.gioBatDau),
    gioKetThuc: asText(row.gioKetThuc),
    vaiTro,
    trangThai: holiday && !calledOff ? 'nghi_le' : asText(row.trangThai),
  };
};

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of [
      '/homNay/cuaToi',
      '/buoiHoc/soanGhi',
      '/buoiHoc/luuTron',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 256 * 1024 }),
      );
    }

    router.post(
      '/homNay/cuaToi',
      declare('The sessions I teach today', 'myTeachingDay'),
      needs('edu.diemDanh', 'view'),
      async (c) => {
        const userId = currentUserId(c);
        const sessionPolicy = await requiredPolicy(
          c,
          'edu.buoiHoc',
          'view',
          'eduBuoiHoc',
        );
        const studentPolicy = await requiredPolicy(
          c,
          'edu.hocVien',
          'view',
          'eduHocVien',
        );
        const classPolicy = await optionalPolicy(
          c,
          'edu.lop',
          'view',
          'eduLop',
        );
        const skillPolicy = await optionalPolicy(
          c,
          'edu.kienThuc',
          'record',
          'eduBuoiHocKyNang',
        );
        const ngay = todayVn();
        const visible = await readAllRows(
          database,
          'eduBuoiHoc',
          sessionPolicy,
          { ngay },
          1000,
        );
        const q = database.connection().query;
        const assisting = new Map(
          (
            await q
              .selectFrom('eduBuoiHocGiaoVien')
              .select(['buoiHocId', 'vaiTro'])
              .where('userId', '=', userId)
              .where('ngay', '=', ngay)
              .execute()
          ).map((row) => [Number(row.buoiHocId), asText(row.vaiTro)]),
        );
        const lopIds = [...new Set(visible.map((row) => Number(row.lopId)))];
        // The name, branch and level of the classes of sessions the caller already sees (a substitute reads the
        // session, not the class).
        const classes = new Map(
          lopIds.length === 0
            ? []
            : (
                await q
                  .selectFrom('eduLop')
                  .select(['id', 'ten', 'coSoId', 'levelKey', 'hlvId'])
                  .where('id', 'in', lopIds)
                  .execute()
              ).map((row) => [Number(row.id), row]),
        );
        const mine = visible
          .flatMap((row) => {
            const lop = classes.get(Number(row.lopId));
            const teacher = asText(row.hlvId);
            const vaiTro =
              assisting.get(Number(row.id)) ??
              (teacher === userId ||
              (teacher === '' && asText(lop?.hlvId) === userId)
                ? 'chinh'
                : undefined);
            return lop && vaiTro ? [{ row, lop, vaiTro }] : [];
          })
          .sort((a, b) => timeKey(a.row).localeCompare(timeKey(b.row)));

        const buoi = [];
        for (const { row, lop, vaiTro } of mine) {
          const lopId = Number(row.lopId);
          const calledOff = row.trangThai === 'hoan' || row.trangThai === 'huy';
          const holiday =
            !calledOff && (await isHoliday(q, ngay, Number(lop.coSoId)));
          const students = await readAllRows(
            database,
            'eduHocVien',
            studentPolicy,
            { lopId, trangThai: 'dang_hoc' },
            1000,
          );
          // Those who come to this lesson besides their class (V-06).
          const extras = await extraStudentsOfLesson(q, {
            lopId,
            ngay,
            gioBatDau: asText(row.gioBatDau),
          });
          const ownClass =
            skillPolicy && classPolicy
              ? await database
                  .repository('eduLop')
                  .withPolicy(classPolicy)
                  .findOne({ filter: { id: lopId } })
              : null;
          buoi.push({
            id: Number(row.id),
            lopId,
            lop: asText(lop.ten),
            levelKey: asText(lop.levelKey),
            gioBatDau: asText(row.gioBatDau),
            gioKetThuc: asText(row.gioKetThuc),
            vaiTro,
            trangThai: holiday ? 'nghi_le' : asText(row.trangThai),
            siSo: new Set([
              ...students.map((student) => Number(student.id)),
              ...extras,
            ]).size,
            chonKyNang: Boolean(ownClass),
          });
        }
        const now = new Date();
        const ahead = Array.from({ length: AHEAD_DAYS }, (_, index) =>
          addDays(ngay, index + 1),
        );
        const [waiting, coming] = await Promise.all([
          readAllRows(database, 'eduBuoiHoc', sessionPolicy, {
            trangThai: 'du_kien',
          }),
          readAllRows(
            database,
            'eduBuoiHoc',
            sessionPolicy,
            buildFilter((f) => anyOfText(f, 'ngay', ahead)),
          ),
        ]);
        const forgotten = (
          await ownSessions(
            q,
            userId,
            waiting.filter((row) => isForgotten(row, now)),
          )
        ).filter((item) => !item.holiday);
        const upcoming = await ownSessions(q, userId, coming);
        return c.json({
          data: {
            ngay,
            buoi,
            quen: {
              tong: forgotten.length,
              buoi: forgotten.slice(0, MY_FORGOTTEN).map(listed),
            },
            sapToi: upcoming.map(listed),
          },
        });
      },
    );

    router.post(
      '/buoiHoc/soanGhi',
      declare(
        'Suggest the plan and the latest remarks from earlier sessions',
        'draftSessionNotes',
      ),
      needs('edu.diemDanh', 'view'),
      apiValidator('json', z.object({ buoiHocId: Id })),
      async (c) => {
        const { buoiHocId } = c.req.valid('json');
        const attendancePolicy = policyOf(c, 'eduDiemDanh');
        const sessionPolicy = await requiredPolicy(
          c,
          'edu.buoiHoc',
          'view',
          'eduBuoiHoc',
        );
        const studentPolicy = await requiredPolicy(
          c,
          'edu.hocVien',
          'view',
          'eduHocVien',
        );
        const sessions = database
          .repository('eduBuoiHoc')
          .withPolicy(sessionPolicy);
        const session = await sessions.findOne({ filter: { id: buoiHocId } });
        if (!session) throw sessionNotFound();
        const lopId = Number(session.lopId);
        const q = database.connection().query;
        const taught = await q
          .selectFrom('eduBuoiHoc')
          .select(['id', 'ngay', 'gioBatDau'])
          .where('lopId', '=', lopId)
          .where('trangThai', '=', 'da_diem_danh')
          .where('ngay', '<=', asText(session.ngay))
          .orderBy('ngay', 'desc')
          .orderBy('id', 'desc')
          .limit(DRAFT_SESSIONS * 2)
          .execute();
        const earlier = taught.filter(
          (row) =>
            Number(row.id) !== buoiHocId && timeKey(row) < timeKey(session),
        );
        // Only the earlier sessions the caller's own scope returns are used.
        const readable = new Set(
          earlier.length === 0
            ? []
            : (
                await readAllRows(
                  database,
                  'eduBuoiHoc',
                  sessionPolicy,
                  anyOf(
                    'id',
                    earlier.map((row) => Number(row.id)),
                  ),
                  DRAFT_SESSIONS * 2,
                )
              ).map((row) => Number(row.id)),
        );
        const previous = earlier
          .filter((row) => readable.has(Number(row.id)))
          .sort((a, b) => timeKey(b).localeCompare(timeKey(a)))
          .slice(0, DRAFT_SESSIONS);
        const order = previous.map((row) => Number(row.id));

        const last = previous[0];
        const plan = last
          ? await q
              .selectFrom('eduBuoiHoc')
              .select('keHoachBuoiSau')
              .where('id', '=', Number(last.id))
              .executeTakeFirst()
          : undefined;

        const students = (
          await readAllRows(
            database,
            'eduHocVien',
            studentPolicy,
            { lopId, trangThai: 'dang_hoc' },
            1000,
          )
        ).map((row) => Number(row.id));
        const marks =
          order.length === 0 || students.length === 0
            ? []
            : await readAllRows(
                database,
                'eduDiemDanh',
                attendancePolicy,
                buildFilter((f) =>
                  f.and([
                    anyOfNode(f, 'buoiHocId', order),
                    anyOfNode(f, 'hocVienId', students),
                  ]),
                ),
                5000,
              );
        const rank = new Map(order.map((id, index) => [id, index]));
        const latest = new Map<number, { rank: number; nhanXet: string }>();
        for (const mark of marks) {
          const nhanXet = asText(mark.nhanXet).trim();
          if (!nhanXet) continue;
          const at = rank.get(Number(mark.buoiHocId)) ?? Infinity;
          const student = Number(mark.hocVienId);
          const seen = latest.get(student);
          if (!seen || at < seen.rank)
            latest.set(student, { rank: at, nhanXet });
        }
        return c.json({
          data: {
            buoiHocId,
            buoiTruoc: last
              ? { id: Number(last.id), ngay: asText(last.ngay) }
              : null,
            keHoachDay: asText(plan?.keHoachBuoiSau),
            nhanXet: [...latest].map(([hocVienId, value]) => ({
              hocVienId,
              ngay: asText(previous[value.rank]?.ngay),
              nhanXet: value.nhanXet,
            })),
          },
        });
      },
    );

    router.post(
      '/buoiHoc/luuTron',
      declare(
        'Save the register, the content and the skills of a session at once',
        'saveWholeSession',
      ),
      describeAudit({
        resource: 'eduDiemDanh',
        action: 'saveSession',
        // The body holds remarks about children: it stays on the rows, never in the audit trail.
        captureBody: false,
      }),
      needs('edu.diemDanh', 'record'),
      apiValidator('json', SaveAllInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        assertEachStudentOnce(input.danhSach, 'danhSach');
        assertEachStudentOnce(input.yThuc ?? [], 'yThuc');
        const choices = input.kyNang ?? [];
        if (new Set(choices.map((x) => x.nhomId)).size !== choices.length)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_DUPLICATE_GROUP',
            'A group appears twice in the list.',
            'kyNang',
          );

        // Every policy and every read-only check comes before the transaction.
        const attendance = policyOf(c, 'eduDiemDanh');
        const session = await requiredPolicy(
          c,
          'edu.buoiHoc',
          'view',
          'eduBuoiHoc',
        );
        const student = await requiredPolicy(
          c,
          'edu.hocVien',
          'view',
          'eduHocVien',
        );
        const visibleSession = async () => {
          const row = await database
            .repository('eduBuoiHoc')
            .withPolicy(session)
            .findOne({ filter: { id: input.buoiHocId } });
          if (!row) throw sessionNotFound();
          return row;
        };
        const lopId = Number((await visibleSession()).lopId);
        const taughtPolicy =
          choices.length > 0
            ? await requiredPolicy(
                c,
                'edu.kienThuc',
                'record',
                'eduBuoiHocKyNang',
              )
            : undefined;
        const skills: { nhomId: number | null; kyNangIds: number[] }[] = [];
        for (const choice of choices)
          skills.push({
            nhomId: choice.nhomId,
            kyNangIds: await checkTaughtChoice(c, database, lopId, choice),
          });

        const write = async (connection: DatabaseConnection) => {
          const danhSach = await writeRegister(
            connection,
            input,
            { attendance, session, student },
            userId,
          );
          // After the register, so a score of a student marked just now has its row.
          await writeSessionContent(connection, input, attendance);
          if (taughtPolicy)
            for (const choice of skills)
              await writeTaughtSkills(
                connection,
                { buoiHocId: input.buoiHocId, lopId, ...choice },
                taughtPolicy,
              );
          return { buoiHocId: input.buoiHocId, danhSach };
        };

        const key = c.req.header('idempotency-key');
        if (!key) return c.json({ data: await database.transaction(write) });
        const result = await executeIdempotentMutation<
          Awaited<ReturnType<typeof write>>
        >({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'buoiHoc/luuTron',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.diemDanh', 'record', 'eduDiemDanh');
          },
          authorizeReplay: async () => {
            await requiredPolicy(c, 'edu.diemDanh', 'record', 'eduDiemDanh');
            await visibleSession();
          },
          execute: write,
        });
        return c.json({ data: result.data });
      },
    );

    return new Hono().route('/', router);
  }),
];
