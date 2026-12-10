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
  type DatabaseManager,
  type RepositoryPolicy,
} from '@nocobase/db';
import { buildFilter, buildSort } from '@nocobase/repository-input';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  BAI_TAP_TRANG_THAI,
  DO_KHO_MAX,
  DO_KHO_MIN,
  EXERCISE_CSV_COLUMNS,
  GIAI_THICH_MAX,
  GOI_Y_MAX,
  MAX_EXERCISE_CHARS,
  MAX_EXERCISE_ROWS,
  MAX_SET_ITEMS,
  MO_TA_MAX,
  SAMPLE_EXERCISE_ROWS,
  TEN_MAX,
  checkExercise,
  planExerciseCsv,
} from '../edu/bai-tap-co.js';
import { toCsv } from '../edu/csv.js';
import { cleanText } from '../edu/kien-thuc.js';
import {
  LICHESS_ID,
  MAX_LICHESS_IDS,
  fetchLichessPuzzle,
  type LichessProblem,
  type LichessPuzzle,
} from '../edu/lichess-puzzle.js';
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
 * The chess exercise library (D3-05a of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): exercises
 * (`eduBaiTapCo`), sets of exercises (`eduBoBaiTap`, `eduBoBaiTapMuc`) and the CSV import.
 *
 * Every route has `auth.required()` and the composite action `edu.baiTapCo` (`view` or `manage`) on its own paths.
 * The permission reads every record; the author rule is applied here: a person sees what is shared and what is their
 * own, and edits only their own. What is not visible answers "not found"; what is visible but someone else's answers
 * 403 `EDU_NOT_AUTHOR`. A position and its solution are checked by the rules before anything is written (400).
 */
const Id = z.coerce.number().int().positive();
const Moves = z.union([
  z.string().trim().min(1).max(400),
  z.array(z.string().trim().min(4).max(5)).min(1).max(40),
]);

const ExerciseInput = z.object({
  id: Id.optional(),
  ten: z.string().max(400),
  fen: z.string().trim().min(1).max(120),
  nuocMoDau: z.string().trim().max(5).nullish(),
  loiGiai: Moves,
  goiY: z
    .string()
    .max(GOI_Y_MAX * 2)
    .nullish(),
  giaiThich: z.string().max(GIAI_THICH_MAX).nullish(),
  kyNangId: Id.nullish(),
  doKho: z.number().int().min(DO_KHO_MIN).max(DO_KHO_MAX).nullish(),
  chiaSe: z.boolean().default(false),
  trangThai: z.enum(BAI_TAP_TRANG_THAI).default('hoat_dong'),
  nguon: z.enum(['hlv', 'lichess']).default('hlv'),
  nguonMa: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{1,16}$/u)
    .nullish(),
});

const SetInput = z.object({
  id: Id.optional(),
  ten: z.string().max(400),
  moTa: z
    .string()
    .max(MO_TA_MAX * 2)
    .nullish(),
  kyNangId: Id.nullish(),
  chiaSe: z.boolean().default(false),
  trangThai: z.enum(BAI_TAP_TRANG_THAI).default('hoat_dong'),
  baiTapCoIds: z.array(Id).max(MAX_SET_ITEMS),
});

const ListInput = z.object({
  kyNangId: Id.optional(),
  tim: z.string().trim().max(100).optional(),
  /** Only what the caller wrote. */
  cuaToi: z.boolean().default(false),
  /** The hidden ones instead of the active ones (only the caller's own). */
  an: z.boolean().default(false),
  trang: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

const OneInput = z.object({ id: Id });
const CsvBody = z.object({ csv: z.string().max(MAX_EXERCISE_CHARS) });
const LichessInput = z.object({
  ma: z.array(z.string().trim().regex(LICHESS_ID)).min(1).max(MAX_LICHESS_IDS),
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

const PATHS = [
  '/baiTapCo/danhSach',
  '/baiTapCo/chiTiet',
  '/baiTapCo/luu',
  '/baiTapCo/nhapCsv/mau',
  '/baiTapCo/nhapCsv/xemTruoc',
  '/baiTapCo/nhapCsv/xacNhan',
  '/baiTapCo/lichess',
  '/boBaiTap/danhSach',
  '/boBaiTap/chiTiet',
  '/boBaiTap/luu',
];

const num = (value: unknown): number => Number(value);
const nullableNum = (value: unknown): number | null =>
  value == null ? null : Number(value);
const nullableText = (value: unknown): string | null =>
  value == null || value === '' ? null : asText(value);

type Context = Parameters<typeof policyOf>[0];
type Connection = ReturnType<DatabaseManager['connection']>;

function presentExercise(row: Row, userId: string) {
  const author = asText(row.nguoiTaoId);
  return {
    id: num(row.id),
    ten: asText(row.ten),
    fen: asText(row.fen),
    nuocMoDau: nullableText(row.nuocMoDau),
    loiGiai: asText(row.loiGiai),
    goiY: nullableText(row.goiY),
    giaiThich: nullableText(row.giaiThich),
    kyNangId: nullableNum(row.kyNangId),
    doKho: nullableNum(row.doKho),
    nguon: asText(row.nguon),
    nguonMa: nullableText(row.nguonMa),
    chiaSe: asBoolean(row.chiaSe),
    trangThai: asText(row.trangThai),
    cuaToi: author === userId,
    coTheSua: author === userId,
  };
}

/** The position the student solves and the moves in SAN, worked out from what is stored (never stored twice). */
function withReplay(exercise: ReturnType<typeof presentExercise>) {
  const checked = checkExercise(exercise);
  return {
    ...exercise,
    startFen: checked.ok ? checked.startFen : exercise.fen,
    nguoiGiai: checked.ok ? checked.player : null,
    nuocSan: checked.ok ? checked.sans : [],
  };
}

function presentSet(row: Row, userId: string, soBai: number) {
  const author = asText(row.nguoiTaoId);
  return {
    id: num(row.id),
    ten: asText(row.ten),
    moTa: nullableText(row.moTa),
    kyNangId: nullableNum(row.kyNangId),
    chiaSe: asBoolean(row.chiaSe),
    trangThai: asText(row.trangThai),
    soBai,
    cuaToi: author === userId,
    coTheSua: author === userId,
  };
}

const notFound = (reason: string, message: string) =>
  eduError('NOT_FOUND', reason, message);
const notAuthor = () =>
  eduError(
    'PERMISSION_DENIED',
    'EDU_NOT_AUTHOR',
    'Only the author may change it.',
  );

/** A name as stored, or a 400 on the field. */
function nameOf(value: string, field = 'ten'): string {
  const ten = cleanText(value, TEN_MAX);
  if (!ten)
    throw eduError(
      'INVALID_ARGUMENT',
      'EDU_INVALID_NAME',
      'The name is empty or too long.',
      field,
    );
  return ten;
}

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of PATHS) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({
          maxSize: path.includes('nhapCsv') ? 2 * 1024 * 1024 : 64 * 1024,
        }),
      );
    }

    /**
     * The filter of a list: what a person sees of a library table is what is shared and what is their own, active;
     * the hidden rows (`an`) only their own.
     */
    const listFilter = (input: z.infer<typeof ListInput>, userId: string) =>
      buildFilter((f) =>
        f.and([
          input.an
            ? f.and([
                f.string('trangThai').eq('an'),
                f.string('nguoiTaoId').eq(userId),
              ])
            : f.and([
                f.string('trangThai').eq('hoat_dong'),
                f.or([
                  f.boolean('chiaSe').isTrue(),
                  f.string('nguoiTaoId').eq(userId),
                ]),
              ]),
          ...(input.cuaToi ? [f.string('nguoiTaoId').eq(userId)] : []),
          ...(input.kyNangId === undefined
            ? []
            : [f.number('kyNangId').eq(input.kyNangId)]),
          ...(input.tim
            ? [f.string('ten').includes(input.tim, { mode: 'insensitive' })]
            : []),
        ]),
      );

    /** One exercise the caller sees (a hidden one only when it is theirs), or 404. */
    async function visibleExercise(
      c: Context,
      id: number,
      userId: string,
    ): Promise<Row> {
      const row = await database
        .repository('eduBaiTapCo')
        .withPolicy(policyOf(c, 'eduBaiTapCo'))
        .findOne({ filter: { id } });
      const author = asText(row?.nguoiTaoId);
      if (
        !row ||
        (author !== userId &&
          (!asBoolean(row.chiaSe) || asText(row.trangThai) === 'an'))
      )
        throw notFound('EDU_EXERCISE_NOT_FOUND', 'Exercise not found.');
      return row;
    }

    async function visibleSet(
      c: Context,
      id: number,
      userId: string,
    ): Promise<Row> {
      const row = await database
        .repository('eduBoBaiTap')
        .withPolicy(policyOf(c, 'eduBoBaiTap'))
        .findOne({ filter: { id } });
      const author = asText(row?.nguoiTaoId);
      if (
        !row ||
        (author !== userId &&
          (!asBoolean(row.chiaSe) || asText(row.trangThai) === 'an'))
      )
        throw notFound('EDU_SET_NOT_FOUND', 'Exercise set not found.');
      return row;
    }

    /** The active skills the caller may see in the curriculum, by code, or `undefined` without `edu.chuongTrinh`. */
    async function skillPolicy(c: Context) {
      return optionalPolicy(c, 'edu.chuongTrinh', 'view', 'eduKyNang');
    }

    async function checkSkill(
      policy: RepositoryPolicy | undefined,
      kyNangId: number | null | undefined,
    ): Promise<void> {
      if (kyNangId == null) return;
      const skill = policy
        ? await database
            .repository('eduKyNang')
            .withPolicy(policy)
            .findOne({ filter: { id: kyNangId } })
        : undefined;
      if (!skill || asText(skill.trangThai) !== 'hoat_dong')
        throw eduError(
          'NOT_FOUND',
          'EDU_SKILL_NOT_FOUND',
          'Skill not found.',
          'kyNangId',
        );
    }

    // --- Exercises -------------------------------------------------------------------------------------------------
    router.post(
      '/baiTapCo/danhSach',
      declare('List the chess exercises the caller may see', 'listExercises'),
      needs('edu.baiTapCo', 'view'),
      apiValidator('json', ListInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const repository = database
          .repository('eduBaiTapCo')
          .withPolicy(policyOf(c, 'eduBaiTapCo'));
        const filter = listFilter(input, userId);

        const [rows, tong] = await Promise.all([
          repository.findMany({
            filter,
            sort: buildSort((s) => [s.field('id').desc()]),
            limit: input.limit,
            offset: (input.trang - 1) * input.limit,
          }),
          repository.count({ filter }),
        ]);
        return c.json({
          data: {
            tong,
            trang: input.trang,
            limit: input.limit,
            baiTap: rows.map((row) => presentExercise(row, userId)),
          },
        });
      },
    );

    router.post(
      '/baiTapCo/chiTiet',
      declare('One chess exercise, replayed', 'getExercise'),
      needs('edu.baiTapCo', 'view'),
      apiValidator('json', OneInput),
      async (c) => {
        const { id } = c.req.valid('json');
        const userId = currentUserId(c);
        const row = await visibleExercise(c, id, userId);
        return c.json({ data: withReplay(presentExercise(row, userId)) });
      },
    );

    router.post(
      '/baiTapCo/luu',
      declare(
        'Create a chess exercise or change one of your own',
        'saveExercise',
      ),
      needs('edu.baiTapCo', 'manage'),
      apiValidator('json', ExerciseInput),
      async (c) => {
        const { id, ...input } = c.req.valid('json');
        const userId = currentUserId(c);
        const ten = nameOf(input.ten);
        const goiY = input.goiY?.trim()
          ? cleanText(input.goiY, GOI_Y_MAX)
          : null;
        if (goiY === undefined)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_INVALID_TEXT',
            'The hint is too long.',
            'goiY',
          );
        const checked = checkExercise(input);
        if (!checked.ok)
          throw eduError(
            'INVALID_ARGUMENT',
            checked.reason,
            checked.index === undefined
              ? 'The position or a move is not legal.'
              : `Move ${checked.index + 1} of the solution is not legal.`,
            checked.field,
          );
        const nguonMa =
          input.nguon === 'lichess' ? (input.nguonMa ?? null) : null;
        if (input.nguon === 'lichess' && !nguonMa)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_INVALID_SOURCE',
            'A Lichess exercise names its puzzle id.',
            'nguonMa',
          );
        // Every policy is resolved before the transaction opens (a one-connection pool would deadlock).
        await checkSkill(await skillPolicy(c), input.kyNangId);
        if (id) {
          const row = await visibleExercise(c, id, userId);
          if (asText(row.nguoiTaoId) !== userId) throw notAuthor();
        }
        const values = {
          ten,
          fen: checked.fen,
          nuocMoDau: input.nuocMoDau?.trim().toLowerCase() || null,
          loiGiai: checked.loiGiai,
          goiY,
          giaiThich: input.giaiThich?.trim() ? input.giaiThich.trim() : null,
          kyNangId: input.kyNangId ?? null,
          doKho: input.doKho ?? null,
          chiaSe: input.chiaSe,
          trangThai: input.trangThai,
          updatedAt: new Date(),
        };
        const saved = await database.transaction(async (connection) => {
          const q = connection.query;
          if (nguonMa) {
            const taken = await q
              .selectFrom('eduBaiTapCo')
              .select('id')
              .where('nguoiTaoId', '=', userId)
              .where('nguonMa', '=', nguonMa)
              .executeTakeFirst();
            if (taken && num(taken.id) !== id)
              throw eduError(
                'ALREADY_EXISTS',
                'EDU_EXERCISE_SOURCE_TAKEN',
                'You already have this puzzle in the library.',
                'nguonMa',
              );
          }
          if (id) {
            await q
              .updateTable('eduBaiTapCo')
              .set(values)
              .where('id', '=', id)
              .where('nguoiTaoId', '=', userId)
              .execute();
            return id;
          }
          return insertOwned(connection, 'eduBaiTapCo', {
            ...values,
            createdAt: values.updatedAt,
            nguon: input.nguon,
            nguonMa,
            nguoiTaoId: userId,
          });
        });
        return c.json({ data: { id: saved } });
      },
    );

    // --- CSV import -----------------------------------------------------------------------------------------------
    async function planFile(c: Context, csv: string) {
      const policy = await skillPolicy(c);
      const skills = new Map<string, number>();
      if (policy) {
        for (const row of await readAllRows(
          database,
          'eduKyNang',
          policy,
          { trangThai: 'hoat_dong' },
          10_000,
        ))
          skills.set(asText(row.ma), num(row.id));
      }
      const plan = planExerciseCsv(csv, skills);
      const codes = new Set(plan.report.problems.map((p) => p.code));
      if (codes.has('FILE_TOO_LARGE') || codes.has('TOO_MANY_ROWS'))
        throw eduError(
          'INVALID_ARGUMENT',
          'EDU_IMPORT_TOO_LARGE',
          `The file may have at most ${MAX_EXERCISE_ROWS} rows.`,
          'csv',
        );
      if (codes.has('BAD_ENCODING') || codes.has('MISSING_COLUMN'))
        throw eduError(
          'INVALID_ARGUMENT',
          'EDU_IMPORT_BAD_FORMAT',
          'The file is not a CSV in the expected format.',
          'csv',
        );
      return plan;
    }

    router.post(
      '/baiTapCo/nhapCsv/mau',
      declare(
        'Download a sample CSV of chess exercises',
        'exerciseImportSample',
      ),
      needs('edu.baiTapCo', 'manage'),
      async (c) =>
        c.json({
          data: { csv: toCsv(EXERCISE_CSV_COLUMNS, SAMPLE_EXERCISE_ROWS) },
        }),
    );

    router.post(
      '/baiTapCo/nhapCsv/xemTruoc',
      declare(
        'Preview a CSV import of chess exercises; nothing is written',
        'previewExerciseImport',
      ),
      needs('edu.baiTapCo', 'manage'),
      apiValidator('json', CsvBody),
      async (c) => {
        const { csv } = c.req.valid('json');
        return c.json({ data: (await planFile(c, csv)).report });
      },
    );

    router.post(
      '/baiTapCo/nhapCsv/xacNhan',
      declare(
        'Confirm a CSV import of chess exercises: all rows are written or none',
        'confirmExerciseImport',
      ),
      needs('edu.baiTapCo', 'manage'),
      apiValidator('json', CsvBody),
      async (c) => {
        const { csv } = c.req.valid('json');
        const userId = currentUserId(c);
        const startedAt = new Date();
        const plan = await planFile(c, csv);
        if (plan.report.problems.length > 0) {
          await logImport(
            database.connection(),
            userId,
            startedAt,
            'tu_choi',
            plan.report,
          );
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_IMPORT_HAS_PROBLEMS',
            'Some rows have a problem; nothing was written.',
          );
        }
        const now = new Date();
        await database.transaction(async (connection) => {
          for (const row of plan.rows) {
            await connection.query
              .insertInto('eduBaiTapCo')
              .values({
                ten: row.ten,
                fen: row.fen,
                nuocMoDau: row.nuocMoDau,
                loiGiai: row.loiGiai,
                goiY: row.goiY,
                giaiThich: row.giaiThich,
                kyNangId: row.kyNangId,
                doKho: row.doKho,
                nguon: 'csv',
                nguonMa: null,
                chiaSe: false,
                trangThai: 'hoat_dong',
                nguoiTaoId: userId,
                createdAt: now,
                updatedAt: now,
              })
              .execute();
          }
          await logImport(connection, userId, startedAt, 'thanh_cong', {
            ...plan.report,
            written: plan.rows.length,
          });
        });
        return c.json({
          data: { ...plan.report, written: plan.rows.length },
        });
      },
    );

    // --- Lichess --------------------------------------------------------------------------------------------------
    router.post(
      '/baiTapCo/lichess',
      declare(
        'Read puzzles of Lichess by id, one after another; nothing is written',
        'readLichessPuzzles',
      ),
      needs('edu.baiTapCo', 'manage'),
      apiValidator('json', LichessInput),
      async (c) => {
        const ids = [...new Set(c.req.valid('json').ma)];
        const userId = currentUserId(c);
        // The puzzles the caller already has, so the page can say so before they save one twice.
        const owned = new Set(
          (
            await database
              .connection()
              .query.selectFrom('eduBaiTapCo')
              .select('nguonMa')
              .where('nguoiTaoId', '=', userId)
              .where('nguonMa', 'in', ids)
              .execute()
          ).map((row) => asText(row.nguonMa)),
        );
        const found: (LichessPuzzle & { daCo: boolean })[] = [];
        const problems: { ma: string; code: LichessProblem }[] = [];
        let stopped = false;
        // One request at a time; a 429 stops the run and the ids not asked are reported as such.
        for (const id of ids) {
          if (stopped) {
            problems.push({ ma: id, code: 'RATE_LIMITED' });
            continue;
          }
          const read = await fetchLichessPuzzle(id);
          if (read.ok) found.push({ ...read.puzzle, daCo: owned.has(id) });
          else {
            problems.push({ ma: id, code: read.code });
            if (read.code === 'RATE_LIMITED') stopped = true;
          }
        }
        return c.json({
          data: { baiTap: found, loi: problems, dungLai: stopped },
        });
      },
    );

    // --- Sets -----------------------------------------------------------------------------------------------------
    /** How many items each set holds, read by the ids of sets the caller already sees. */
    async function itemCounts(setIds: readonly number[]) {
      const counts = new Map<number, number>();
      if (!setIds.length) return counts;
      const rows = await database
        .connection()
        .query.selectFrom('eduBoBaiTapMuc')
        .select('boBaiTapId')
        .where('boBaiTapId', 'in', [...setIds])
        .execute();
      for (const row of rows)
        counts.set(
          num(row.boBaiTapId),
          (counts.get(num(row.boBaiTapId)) ?? 0) + 1,
        );
      return counts;
    }

    router.post(
      '/boBaiTap/danhSach',
      declare('List the exercise sets the caller may see', 'listExerciseSets'),
      needs('edu.baiTapCo', 'view'),
      apiValidator('json', ListInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const repository = database
          .repository('eduBoBaiTap')
          .withPolicy(policyOf(c, 'eduBoBaiTap'));
        const filter = listFilter(input, userId);

        const [rows, tong] = await Promise.all([
          repository.findMany({
            filter,
            sort: buildSort((s) => [s.field('id').desc()]),
            limit: input.limit,
            offset: (input.trang - 1) * input.limit,
          }),
          repository.count({ filter }),
        ]);
        const counts = await itemCounts(rows.map((row) => num(row.id)));
        return c.json({
          data: {
            tong,
            trang: input.trang,
            limit: input.limit,
            boBaiTap: rows.map((row) =>
              presentSet(row, userId, counts.get(num(row.id)) ?? 0),
            ),
          },
        });
      },
    );

    router.post(
      '/boBaiTap/chiTiet',
      declare(
        'One exercise set with its exercises, in order',
        'getExerciseSet',
      ),
      needs('edu.baiTapCo', 'view'),
      apiValidator('json', OneInput),
      async (c) => {
        const { id } = c.req.valid('json');
        const userId = currentUserId(c);
        const set = await visibleSet(c, id, userId);
        const author = asText(set.nguoiTaoId);
        const items = await readAllRows(
          database,
          'eduBoBaiTapMuc',
          policyOf(c, 'eduBoBaiTapMuc'),
          { boBaiTapId: id },
          MAX_SET_ITEMS,
        );
        const exercises = await readRowsByIds(
          database,
          'eduBaiTapCo',
          policyOf(c, 'eduBaiTapCo'),
          items.map((item) => num(item.baiTapCoId)),
        );
        // Sharing a set shows its author's own exercises inside it. An exercise of somebody else that is no longer
        // shared, or that its author hid, drops out (counted in `anBot`).
        const shown = items
          .sort((a, b) => num(a.thuTu) - num(b.thuTu) || num(a.id) - num(b.id))
          .flatMap((item) => {
            const row = exercises.get(num(item.baiTapCoId));
            if (
              !row ||
              asText(row.trangThai) === 'an' ||
              (asText(row.nguoiTaoId) !== author && !asBoolean(row.chiaSe))
            )
              return [];
            return [withReplay(presentExercise(row, userId))];
          });
        return c.json({
          data: {
            ...presentSet(set, userId, shown.length),
            baiTap: shown,
            anBot: items.length - shown.length,
          },
        });
      },
    );

    router.post(
      '/boBaiTap/luu',
      declare(
        'Create an exercise set or change one of your own',
        'saveExerciseSet',
      ),
      needs('edu.baiTapCo', 'manage'),
      apiValidator('json', SetInput),
      async (c) => {
        const { id, baiTapCoIds, ...input } = c.req.valid('json');
        const userId = currentUserId(c);
        const ten = nameOf(input.ten);
        const moTa = input.moTa?.trim()
          ? cleanText(input.moTa, MO_TA_MAX)
          : null;
        if (moTa === undefined)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_INVALID_TEXT',
            'The description is too long.',
            'moTa',
          );
        if (new Set(baiTapCoIds).size !== baiTapCoIds.length)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_DUPLICATE_EXERCISE',
            'An exercise appears twice in the set.',
            'baiTapCoIds',
          );
        await checkSkill(await skillPolicy(c), input.kyNangId);
        if (id) {
          const row = await visibleSet(c, id, userId);
          if (asText(row.nguoiTaoId) !== userId) throw notAuthor();
        }
        // Each exercise must be one the caller sees and that is not hidden; another one answers "not found".
        const exercises = await readRowsByIds(
          database,
          'eduBaiTapCo',
          policyOf(c, 'eduBaiTapCo'),
          baiTapCoIds,
        );
        for (const exerciseId of baiTapCoIds) {
          const row = exercises.get(exerciseId);
          if (
            !row ||
            asText(row.trangThai) === 'an' ||
            (asText(row.nguoiTaoId) !== userId && !asBoolean(row.chiaSe))
          )
            throw eduError(
              'NOT_FOUND',
              'EDU_EXERCISE_NOT_FOUND',
              'Exercise not found.',
              'baiTapCoIds',
            );
        }
        const now = new Date();
        const values = {
          ten,
          moTa,
          kyNangId: input.kyNangId ?? null,
          chiaSe: input.chiaSe,
          trangThai: input.trangThai,
          updatedAt: now,
        };
        const saved = await database.transaction(async (connection) => {
          const q = connection.query;
          let setId = id;
          if (setId) {
            await q
              .updateTable('eduBoBaiTap')
              .set(values)
              .where('id', '=', setId)
              .where('nguoiTaoId', '=', userId)
              .execute();
            await q
              .deleteFrom('eduBoBaiTapMuc')
              .where('boBaiTapId', '=', setId)
              .execute();
          } else {
            setId = await insertOwned(connection, 'eduBoBaiTap', {
              ...values,
              nguoiTaoId: userId,
              createdAt: now,
            });
          }
          for (const [index, exerciseId] of baiTapCoIds.entries()) {
            await q
              .insertInto('eduBoBaiTapMuc')
              .values({
                boBaiTapId: setId,
                baiTapCoId: exerciseId,
                thuTu: index + 1,
              })
              .execute();
          }
          return setId;
        });
        return c.json({ data: { id: saved } });
      },
    );

    return new Hono().route('/', router);
  }),
];

/**
 * Inserts a row of the author and answers its id: the newest row of that author, read back in the same transaction
 * (the pattern of the other routes; no `returning`, which not every dialect has).
 */
async function insertOwned(
  connection: Pick<Connection, 'query'>,
  table: 'eduBaiTapCo' | 'eduBoBaiTap',
  values: Record<string, unknown> & { nguoiTaoId: string },
): Promise<number> {
  await connection.query.insertInto(table).values(values).execute();
  const row = await connection.query
    .selectFrom(table)
    .select('id')
    .where('nguoiTaoId', '=', values.nguoiTaoId)
    .orderBy('id', 'desc')
    .limit(1)
    .executeTakeFirstOrThrow();
  return num(row.id);
}

/** One log row per confirmation: who, when, outcome and counts. Never the file. */
async function logImport(
  connection: Pick<Connection, 'query'>,
  userId: string,
  startedAt: Date,
  trangThai: 'thanh_cong' | 'tu_choi',
  report: object,
): Promise<void> {
  await connection.query
    .insertInto('eduNhapLarkNhatKy')
    .values({
      batDauLuc: startedAt,
      ketThucLuc: new Date(),
      nguoiChayId: userId,
      trangThai,
      tongKet: { nguon: 'csv_bai_tap_co', ...report },
    })
    .execute();
}
