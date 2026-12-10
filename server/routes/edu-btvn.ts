import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { concurrencyServiceToken } from '@nocobase/app-plugin-concurrency/server';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponses,
  apiNotFoundHandler,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { MAX_SET_ITEMS, TEN_MAX, canSee } from '../edu/bai-tap-co.js';
import {
  LINK_DAYS_DEFAULT,
  LINK_DAYS_MAX,
  MAX_LINKS_PER_REQUEST,
  btvnOn,
  commonWrongMoves,
  freezeExercise,
  hashToken,
  linkState,
  newToken,
  readFrozen,
  readTries,
  remainingSolution,
  startFenOf,
  type FrozenExercise,
} from '../edu/btvn.js';
import { cleanText } from '../edu/kien-thuc.js';
import { asText } from '../edu/names.js';
import { readAllRows, readRowsByIds, type Row } from '../edu/read-all.js';
import { asBoolean } from '../edu/so-du.js';
import {
  currentUserId,
  eduError,
  needs,
  optionalPolicy,
  policyOf,
  type EduEnv,
} from './edu-support.js';

/**
 * Homework by link, the coach's side (D3-06 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * **Off by default** with the public side: until `EDU_BTVN_PUBLIC_PAGE` is on, these paths are not even registered (and
 * answer the router's own 404 if the switch goes off while the process runs).
 *
 * Every route has `auth.required()` and the composite action `edu.btvn` (`view` or `manage`). The homework tables have
 * no permission of their own (the pattern of `eduPhieuBao` and `eduBaiKiemTraKyNang`): a homework is read only when its
 * class is one the caller's `edu.btvn` policy returns, and its links and work only by the id of such a homework; the
 * students are read through the same action's student policy. A homework of a class out of scope is "not found".
 */
export const BTVN_LOCK = 'edu:btvn';

const Id = z.coerce.number().int().positive();
const OneInput = z.object({ id: Id });
const ListInput = z.object({
  lopId: Id.optional(),
  trang: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
const CreateInput = z.object({
  ten: z.string().max(400),
  boBaiTapId: Id,
  lopId: Id,
  hanNop: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/u)
    .nullish(),
  choXemLoiGiai: z.boolean().default(false),
});
const LinkInput = z.object({
  id: Id,
  hocVienIds: z.array(Id).min(1).max(MAX_LINKS_PER_REQUEST).optional(),
  soNgay: z.coerce
    .number()
    .int()
    .min(1)
    .max(LINK_DAYS_MAX)
    .default(LINK_DAYS_DEFAULT),
  // Also clear what these students did on this homework (a link that was shared and played by someone else).
  datLai: z.boolean().default(false),
});
const RevokeInput = z.object({ id: Id, hocVienId: Id.optional() });

const PATHS = [
  '/btvn/danhSach',
  '/btvn/chiTiet',
  '/btvn/tao',
  '/btvn/taoLink',
  '/btvn/thuHoi',
  '/btvn/dong',
];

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
const iso = (value: unknown): string | null =>
  value == null ? null : new Date(value as string).toISOString();

const notFound = () =>
  eduError('NOT_FOUND', 'EDU_BTVN_NOT_FOUND', 'Homework not found.');

/** The application's own answer to an unknown path while the switch is off, so these paths look like paths that do not exist. */
export const closedWhenOff: MiddlewareHandler = async (c, next) => {
  if (!btvnOn()) return apiNotFoundHandler(c);
  await next();
};

function presentHomework(row: Row, lopTen: string) {
  return {
    id: num(row.id),
    ten: asText(row.ten),
    lopId: num(row.lopId),
    lopTen,
    boBaiTapId: num(row.boBaiTapId),
    soBai: num(row.soBai),
    choXemLoiGiai: asBoolean(row.choXemLoiGiai),
    hanNop: row.hanNop == null ? null : asText(row.hanNop),
    trangThai: asText(row.trangThai),
    createdAt: iso(row.createdAt),
  };
}

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    // Off at start: nothing is registered, so the paths do not exist (nor appear in the API document).
    if (!btvnOn()) return new Hono();
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const concurrency = app.container.resolve(concurrencyServiceToken);
    const router = new Hono<EduEnv>();

    for (const path of PATHS) {
      router.use(
        path,
        closedWhenOff,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 32 * 1024 }),
      );
    }

    /** A homework whose class the caller's `edu.btvn` policy returns, or 404. */
    async function homeworkOf(c: Context<EduEnv>, id: number) {
      const row = await database
        .connection()
        .query.selectFrom('eduBtvn')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();
      if (!row) throw notFound();
      const lop = await database
        .repository('eduLop')
        .withPolicy(policyOf(c, 'eduLop'))
        .findOne({ filter: { id: num(row.lopId) } });
      if (!lop) throw notFound();
      return { row, lop };
    }

    /** The students of a class the caller sees through `edu.btvn`. */
    const studentsOf = (c: Context<EduEnv>, lopId: number) =>
      readAllRows(
        database,
        'eduHocVien',
        policyOf(c, 'eduHocVien'),
        { lopId },
        1000,
      );

    router.post(
      '/btvn/danhSach',
      declare(
        'List the homework of the classes the caller sees',
        'listHomework',
      ),
      needs('edu.btvn', 'view'),
      apiValidator('json', ListInput),
      async (c) => {
        const input = c.req.valid('json');
        const classes = await readAllRows(
          database,
          'eduLop',
          policyOf(c, 'eduLop'),
          input.lopId === undefined ? undefined : { id: input.lopId },
          2000,
        );
        const names = new Map(
          classes.map((row) => [num(row.id), asText(row.ten)]),
        );
        const ids = [...names.keys()];
        if (ids.length === 0)
          return c.json({
            data: { tong: 0, trang: input.trang, limit: input.limit, btvn: [] },
          });
        const query = database.connection().query;
        const all = await query
          .selectFrom('eduBtvn')
          .select('id')
          .where('lopId', 'in', ids)
          .execute();
        const rows = await query
          .selectFrom('eduBtvn')
          .selectAll()
          .where('lopId', 'in', ids)
          .orderBy('id', 'desc')
          .limit(input.limit)
          .offset((input.trang - 1) * input.limit)
          .execute();
        return c.json({
          data: {
            tong: all.length,
            trang: input.trang,
            limit: input.limit,
            btvn: rows.map((row) =>
              presentHomework(row, names.get(num(row.lopId)) ?? ''),
            ),
          },
        });
      },
    );

    router.post(
      '/btvn/tao',
      declare(
        'Give a set of exercises to a class as homework',
        'createHomework',
      ),
      needs('edu.btvn', 'manage'),
      apiValidator('json', CreateInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const ten = cleanText(input.ten, TEN_MAX);
        if (!ten)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_INVALID_NAME',
            'The name is empty or too long.',
            'ten',
          );
        const lop = await database
          .repository('eduLop')
          .withPolicy(policyOf(c, 'eduLop'))
          .findOne({ filter: { id: input.lopId } });
        if (!lop)
          throw eduError(
            'NOT_FOUND',
            'EDU_CLASS_NOT_FOUND',
            'Class not found.',
            'lopId',
          );
        const exercises = await setExercises(c, input.boBaiTapId, userId);
        if (exercises.length === 0)
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_BTVN_EMPTY',
            'The set has no exercise that can be given.',
            'boBaiTapId',
          );
        const now = new Date();
        const id = await database.transaction(async (connection) => {
          await connection.query
            .insertInto('eduBtvn')
            .values({
              ten,
              lopId: input.lopId,
              coSoId: num(lop.coSoId),
              boBaiTapId: input.boBaiTapId,
              baiTap: JSON.stringify(exercises),
              soBai: exercises.length,
              choXemLoiGiai: input.choXemLoiGiai,
              hanNop: input.hanNop ?? null,
              trangThai: 'mo',
              nguoiTaoId: userId,
              createdAt: now,
              updatedAt: now,
            })
            .execute();
          const made = await connection.query
            .selectFrom('eduBtvn')
            .select('id')
            .where('nguoiTaoId', '=', userId)
            .orderBy('id', 'desc')
            .limit(1)
            .executeTakeFirstOrThrow();
          return num(made.id);
        });
        return c.json({ data: { id, soBai: exercises.length } });
      },
    );

    /**
     * The exercises of a set the caller may use, frozen: the set must be shared or the caller's own and active (the
     * rule of `/boBaiTap/chiTiet`), read through the caller's own `edu.baiTapCo` `view`.
     */
    async function setExercises(
      c: Context<EduEnv>,
      boBaiTapId: number,
      userId: string,
    ): Promise<FrozenExercise[]> {
      const [setPolicy, itemPolicy, exercisePolicy] = await Promise.all([
        optionalPolicy(c, 'edu.baiTapCo', 'view', 'eduBoBaiTap'),
        optionalPolicy(c, 'edu.baiTapCo', 'view', 'eduBoBaiTapMuc'),
        optionalPolicy(c, 'edu.baiTapCo', 'view', 'eduBaiTapCo'),
      ]);
      const missing = () =>
        eduError(
          'NOT_FOUND',
          'EDU_SET_NOT_FOUND',
          'Exercise set not found.',
          'boBaiTapId',
        );
      if (!setPolicy || !itemPolicy || !exercisePolicy) throw missing();
      const set = await database
        .repository('eduBoBaiTap')
        .withPolicy(setPolicy)
        .findOne({ filter: { id: boBaiTapId } });
      if (
        !set ||
        asText(set.trangThai) !== 'hoat_dong' ||
        !canSee(
          { chiaSe: asBoolean(set.chiaSe), nguoiTaoId: asText(set.nguoiTaoId) },
          userId,
        )
      )
        throw missing();
      const author = asText(set.nguoiTaoId);
      const items = await readAllRows(
        database,
        'eduBoBaiTapMuc',
        itemPolicy,
        { boBaiTapId },
        MAX_SET_ITEMS,
      );
      const rows = await readRowsByIds(
        database,
        'eduBaiTapCo',
        exercisePolicy,
        items.map((item) => num(item.baiTapCoId)),
      );
      return items
        .sort((a, b) => num(a.thuTu) - num(b.thuTu) || num(a.id) - num(b.id))
        .flatMap((item) => {
          const row = rows.get(num(item.baiTapCoId));
          if (
            !row ||
            asText(row.trangThai) === 'an' ||
            (asText(row.nguoiTaoId) !== author && !asBoolean(row.chiaSe))
          )
            return [];
          const frozen = freezeExercise({
            ten: asText(row.ten),
            fen: asText(row.fen),
            nuocMoDau: row.nuocMoDau ? asText(row.nuocMoDau) : null,
            loiGiai: asText(row.loiGiai),
            goiY: row.goiY ? asText(row.goiY) : null,
          });
          return frozen ? [frozen] : [];
        });
    }

    router.post(
      '/btvn/chiTiet',
      declare(
        'One homework: its students, their links and results, and the common wrong moves',
        'getHomework',
      ),
      needs('edu.btvn', 'view'),
      apiValidator('json', OneInput),
      async (c) => {
        const { id } = c.req.valid('json');
        const { row, lop } = await homeworkOf(c, id);
        const exercises = readFrozen(row.baiTap);
        const students = await studentsOf(c, num(row.lopId));
        const visible = new Set(students.map((s) => num(s.id)));
        const query = database.connection().query;
        const links = await query
          .selectFrom('eduBtvnLink')
          .select(['id', 'hocVienId', 'hetHan', 'thuHoiLuc', 'createdAt'])
          .where('btvnId', '=', id)
          .orderBy('id', 'desc')
          .execute();
        const works = (
          await query
            .selectFrom('eduBtvnLuotLam')
            .selectAll()
            .where('btvnId', '=', id)
            .execute()
        ).filter((work) => visible.has(num(work.hocVienId)));
        const latestLink = new Map<number, Row>();
        for (const link of links)
          if (!latestLink.has(num(link.hocVienId)))
            latestLink.set(num(link.hocVienId), link);
        const now = Date.now();
        const hocVien = students
          .filter(
            (student) =>
              asText(student.trangThai) === 'dang_hoc' ||
              latestLink.has(num(student.id)) ||
              // Their link may have been cleaned up while their work is still kept.
              works.some(
                (work) =>
                  num(work.hocVienId) === num(student.id) &&
                  num(work.soLanThu) > 0,
              ),
          )
          .map((student) => {
            const sid = num(student.id);
            const own = works.filter((work) => num(work.hocVienId) === sid);
            const link = latestLink.get(sid);
            const touched = own
              .map((work) => work.capNhatLuc)
              .filter((value) => value != null)
              .map((value) => new Date(value as string).getTime());
            return {
              hocVienId: sid,
              hoTen: asText(student.hoTen),
              link: link
                ? {
                    trangThai: linkState(link, now),
                    hetHan: iso(link.hetHan),
                  }
                : null,
              soDung: own.filter((work) => work.trangThai === 'dung').length,
              soXemLoiGiai: own.filter(
                (work) => work.trangThai === 'xem_loi_giai',
              ).length,
              soLanSai: own.reduce((sum, work) => sum + num(work.soLanSai), 0),
              daLam: own.some((work) => num(work.soLanThu) > 0),
              capNhatLuc: touched.length
                ? new Date(Math.max(...touched)).toISOString()
                : null,
            };
          });
        // A student who has left or changed class but still holds a live link: no name (the caller may no longer see
        // them), only what the coach needs to revoke it.
        const roiLop = [...latestLink.entries()]
          .filter(
            ([sid, link]) =>
              !visible.has(sid) && linkState(link, now) === 'hoat_dong',
          )
          .map(([sid, link]) => ({
            hocVienId: sid,
            hetHan: iso(link.hetHan),
          }));
        const baiTap = exercises.map((exercise, index) => {
          const mine = works.filter((work) => num(work.baiSo) === index);
          return {
            so: index,
            ten: exercise.ten,
            startFen: startFenOf(exercise),
            nuocSan: remainingSolution(exercise, 0).map((move) => move.san),
            soDung: mine.filter((work) => work.trangThai === 'dung').length,
            soXemLoiGiai: mine.filter(
              (work) => work.trangThai === 'xem_loi_giai',
            ).length,
            nuocSaiPhoBien: commonWrongMoves(
              exercise,
              mine.map((work) => ({
                hocVienId: num(work.hocVienId),
                nuocThu: readTries(work.nuocThu),
              })),
            ),
          };
        });
        return c.json({
          data: {
            ...presentHomework(row, asText(lop.ten)),
            hocVien,
            roiLop,
            baiTap,
          },
        });
      },
    );

    router.post(
      '/btvn/taoLink',
      declare(
        'Make a new link for students of the homework; each token is shown once',
        'createHomeworkLinks',
      ),
      needs('edu.btvn', 'manage'),
      apiValidator('json', LinkInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const { row } = await homeworkOf(c, input.id);
        if (asText(row.trangThai) !== 'mo')
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_BTVN_CLOSED',
            'The homework is closed.',
          );
        if (input.datLai && !input.hocVienIds)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_BTVN_RESET_NEEDS_STUDENT',
            'Name the students whose work is reset.',
            'hocVienIds',
          );
        const students = await studentsOf(c, num(row.lopId));
        const chosen = input.hocVienIds
          ? input.hocVienIds.map((hocVienId) => {
              const found = students.find((s) => num(s.id) === hocVienId);
              if (!found)
                throw eduError(
                  'NOT_FOUND',
                  'EDU_STUDENT_NOT_FOUND',
                  'Student not found.',
                  'hocVienIds',
                );
              return hocVienId;
            })
          : students
              .filter((s) => asText(s.trangThai) === 'dang_hoc')
              .map((s) => num(s.id));
        const unique = [...new Set(chosen)].slice(0, MAX_LINKS_PER_REQUEST);
        const exercises = readFrozen(row.baiTap);
        const now = new Date();
        const hetHan = new Date(now.getTime() + input.soNgay * 86_400_000);
        const made: { hocVienId: number; token: string; hetHan: string }[] = [];
        const executor = await (
          await concurrency.getManager()
        ).createSynchronous(BTVN_LOCK);
        await executor.run(() =>
          database.transaction(async (connection) => {
            const q = connection.query;
            for (const hocVienId of unique) {
              // One live link per student: a new one revokes the one before.
              await q
                .updateTable('eduBtvnLink')
                .set({ thuHoiLuc: now })
                .where('btvnId', '=', input.id)
                .where('hocVienId', '=', hocVienId)
                .where('thuHoiLuc', 'is', null)
                .execute();
              const token = newToken();
              await q
                .insertInto('eduBtvnLink')
                .values({
                  btvnId: input.id,
                  hocVienId,
                  tokenHash: hashToken(token),
                  hetHan,
                  thuHoiLuc: null,
                  nguoiTaoId: userId,
                  createdAt: now,
                })
                .execute();
              if (input.datLai)
                for (const [baiSo, exercise] of exercises.entries())
                  await q
                    .updateTable('eduBtvnLuotLam')
                    .set({
                      trangThai: 'dang_lam',
                      buoc: 0,
                      soLanSai: 0,
                      soLanThu: 0,
                      fen: startFenOf(exercise),
                      nuocThu: null,
                      capNhatLuc: null,
                    })
                    .where('btvnId', '=', input.id)
                    .where('hocVienId', '=', hocVienId)
                    .where('baiSo', '=', baiSo)
                    .execute();
              // The work rows exist before the first move, so a move only ever updates (guarded by `soLanThu`).
              const existing = new Set(
                (
                  await q
                    .selectFrom('eduBtvnLuotLam')
                    .select('baiSo')
                    .where('btvnId', '=', input.id)
                    .where('hocVienId', '=', hocVienId)
                    .execute()
                ).map((work) => num(work.baiSo)),
              );
              for (const [baiSo, exercise] of exercises.entries()) {
                if (existing.has(baiSo)) continue;
                await q
                  .insertInto('eduBtvnLuotLam')
                  .values({
                    btvnId: input.id,
                    hocVienId,
                    baiSo,
                    trangThai: 'dang_lam',
                    buoc: 0,
                    soLanSai: 0,
                    soLanThu: 0,
                    fen: startFenOf(exercise),
                    nuocThu: null,
                    capNhatLuc: null,
                  })
                  .execute();
              }
              made.push({ hocVienId, token, hetHan: hetHan.toISOString() });
            }
          }),
        );
        // The tokens are in this answer only: never cached anywhere.
        c.header('cache-control', 'no-store');
        return c.json({ data: { link: made } });
      },
    );

    router.post(
      '/btvn/thuHoi',
      declare(
        'Revoke the live link of one student, or of every student, of a homework',
        'revokeHomeworkLinks',
      ),
      needs('edu.btvn', 'manage'),
      apiValidator('json', RevokeInput),
      async (c) => {
        const input = c.req.valid('json');
        // The caller's right is the homework's class (`homeworkOf`). The links to revoke are the homework's own, so a
        // student who has since left or changed class loses theirs too.
        await homeworkOf(c, input.id);
        const query = database.connection().query;
        if (input.hocVienId !== undefined) {
          const holds = await query
            .selectFrom('eduBtvnLink')
            .select('id')
            .where('btvnId', '=', input.id)
            .where('hocVienId', '=', input.hocVienId)
            .executeTakeFirst();
          if (!holds)
            throw eduError(
              'NOT_FOUND',
              'EDU_STUDENT_NOT_FOUND',
              'Student not found.',
              'hocVienId',
            );
        }
        let revoke = query
          .updateTable('eduBtvnLink')
          .set({ thuHoiLuc: new Date() })
          .where('btvnId', '=', input.id)
          .where('thuHoiLuc', 'is', null);
        if (input.hocVienId !== undefined)
          revoke = revoke.where('hocVienId', '=', input.hocVienId);
        const result = await revoke.execute();
        return c.json({ data: { soLink: Number(result.updatedCount) } });
      },
    );

    router.post(
      '/btvn/dong',
      declare('Close a homework: every link stops working', 'closeHomework'),
      needs('edu.btvn', 'manage'),
      apiValidator('json', OneInput),
      async (c) => {
        const { id } = c.req.valid('json');
        await homeworkOf(c, id);
        const now = new Date();
        await database.transaction(async (connection) => {
          await connection.query
            .updateTable('eduBtvn')
            .set({ trangThai: 'dong', updatedAt: now })
            .where('id', '=', id)
            .execute();
          await connection.query
            .updateTable('eduBtvnLink')
            .set({ thuHoiLuc: now })
            .where('btvnId', '=', id)
            .where('thuHoiLuc', 'is', null)
            .execute();
        });
        return c.json({ data: { id, trangThai: 'dong' } });
      },
    );

    return new Hono().route('/', router);
  }),
];
