import { describeAudit } from '@nocobase/audit';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { concurrencyServiceToken } from '@nocobase/app-plugin-concurrency/server';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
} from '@nocobase/app-server/router';
import { databaseManagerToken, type DatabaseConnection } from '@nocobase/db';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { isCoach } from '../edu/coach.js';
import { applySync, planSync, type SyncPlan } from '../edu/dong-bo-buoi.js';
import {
  MAX_SLOTS,
  MILESTONE_ACTIVE,
  MILESTONE_LOCK,
  MILESTONE_UNDONE,
  newestOf,
  readMilestones,
  readSlots,
  replaceSlots,
  slotProblem,
  slotsJson,
  sortSlots,
  type Milestone,
  type Slot,
} from '../edu/moc-lop.js';
import { asText } from '../edu/names.js';
import { todayVn } from '../edu/so-du.js';
import { createMissing, upcomingDays } from '../edu/tao-buoi.js';
import {
  currentUserId,
  eduError,
  needs,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * The dated log of the timetable and the main coach of a class (E-07 of
 * docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md). The only way to change `eduLop.hlvId` or `eduLopLich` of a
 * class once it exists (the record API refuses both, `server/edu/sua-ban-ghi.ts` and `edu-data.ts`):
 *
 * - `POST /lop/moc/danhSach {lopId}` — the milestones of a class, newest first (`edu.lop` `view`).
 * - `POST /lop/moc/tao {lopId, loai, ngayApDung, hlvId | lich, apDung}` — saves the new value on the class, brings the
 *   sessions already created from `ngayApDung` in step (the rules of `/lop/dongBoBuoi`, V-07) and writes one milestone,
 *   in one transaction (`edu.lop` `manage`). `ngayApDung` is not before today nor before the newest active milestone of
 *   the same kind. `apDung: false` runs the same and rolls it back: the preview is exactly what would be written.
 * - `POST /lop/moc/go {mocId, apDung}` — takes back the newest active milestone of its kind: the value before goes back
 *   on the class and the sessions from its day that are still empty follow (a session already marked keeps what it
 *   has); the milestone stays in the log as `da_go`.
 *
 * Pay is never worked out again: it reads the teacher of each session, and a closed month is frozen (`eduChamCong`).
 */
const Day = z.iso.date();
const Clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/u);
const SlotInput = z.object({
  thu: z.number().int().min(2).max(8),
  gioBatDau: Clock,
  gioKetThuc: Clock,
});
const CreateInput = z.discriminatedUnion('loai', [
  z.object({
    loai: z.literal('hlv'),
    lopId: z.coerce.number().int().positive(),
    ngayApDung: Day,
    hlvId: z.string().trim().min(1).max(64).nullable(),
    apDung: z.boolean(),
  }),
  z.object({
    loai: z.literal('lich'),
    lopId: z.coerce.number().int().positive(),
    ngayApDung: Day,
    lich: z.array(SlotInput).max(MAX_SLOTS),
    apDung: z.boolean(),
  }),
]);
const UndoInput = z.object({
  mocId: z.coerce.number().int().positive(),
  apDung: z.boolean(),
});
const ListInput = z.object({ lopId: z.coerce.number().int().positive() });

/** A preview runs the whole write and is rolled back by throwing this. */
class Preview extends Error {
  constructor(readonly data: Record<string, unknown>) {
    super('preview');
  }
}

const view = (plan: SyncPlan) => ({
  sua: plan.sua.length,
  bo: plan.bo.length,
  vuong: plan.vuong,
});

/** Sessions of the coming days that the class has no session for yet, as `/lop/dongBoBuoi` does. */
async function createFrom(
  query: DatabaseConnection['query'],
  lopId: number,
  fromDay: string,
): Promise<number> {
  const lop = await query
    .selectFrom('eduLop')
    .select(['id', 'hlvId', 'coSoId', 'trangThai'])
    .where('id', '=', lopId)
    .executeTakeFirstOrThrow();
  if (lop.trangThai !== 'dang_mo') return 0;
  const branch = await query
    .selectFrom('eduCoSo')
    .select('tuTaoBuoiTuNgay')
    .where('id', '=', Number(lop.coSoId))
    .executeTakeFirst();
  return createMissing(
    query,
    { id: lopId, hlvId: lop.hlvId },
    upcomingDays(todayVn(), branch?.tuTaoBuoiTuNgay).filter(
      (day) => day >= fromDay,
    ),
  );
}

const sameCoach = (a: unknown, b: unknown): boolean =>
  (a == null || a === '' ? null : asText(a)) ===
  (b == null || b === '' ? null : asText(b));

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const concurrency = app.container.resolve(concurrencyServiceToken);
    const router = new Hono<EduEnv>();

    for (const path of ['/lop/moc/danhSach', '/lop/moc/tao', '/lop/moc/go']) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 8 * 1024 }),
      );
    }

    /** One change at a time for every class: a check of "the newest milestone" and its write are one step. */
    const locked = async <T>(work: () => Promise<T>): Promise<T> =>
      (
        await (await concurrency.getManager()).createSynchronous(MILESTONE_LOCK)
      ).run(work);

    /** Runs the write; a preview (`apDung: false`) is the same write, rolled back. */
    const writeOrPreview = async (
      apDung: boolean,
      work: (
        query: DatabaseConnection['query'],
      ) => Promise<Record<string, unknown>>,
    ): Promise<Record<string, unknown>> => {
      try {
        return await locked(() =>
          database.transaction(async (connection) => {
            const data = await work(connection.query);
            if (!apDung) throw new Preview(data);
            return data;
          }),
        );
      } catch (error) {
        if (error instanceof Preview) return error.data;
        throw error;
      }
    };

    router.post(
      '/lop/moc/danhSach',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'The dated changes of the timetable and main coach of a class',
        operationId: 'listClassMilestones',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.lop', 'view'),
      apiValidator('json', ListInput),
      async (c) => {
        const { lopId } = c.req.valid('json');
        const lop = await database
          .repository('eduLop')
          .withPolicy(await requiredPolicy(c, 'edu.lop', 'view', 'eduLop'))
          .findOne({ filter: { id: lopId } });
        if (!lop)
          throw eduError(
            'NOT_FOUND',
            'EDU_CLASS_NOT_FOUND',
            'Class not found.',
          );
        const query = database.connection().query;
        const rows = await readMilestones(query, [lopId]);
        const ids = [
          ...new Set(
            rows.flatMap((row) =>
              [row.hlvTruoc, row.hlvSau, row.nguoiTaoId, row.nguoiGoId].filter(
                (id): id is string => Boolean(id),
              ),
            ),
          ),
        ];
        // Names of staff accounts only (coaches and who made the change), never anything about a child.
        const people = ids.length
          ? await query
              .selectFrom('user')
              .select(['id', 'name'])
              .where('id', 'in', ids)
              .execute()
          : [];
        const newest = {
          hlv: newestOf(rows, 'hlv')?.id ?? null,
          lich: newestOf(rows, 'lich')?.id ?? null,
        };
        return c.json({
          data: {
            moc: [...rows].reverse(),
            moiNhat: newest,
            ten: Object.fromEntries(
              people.map((row) => [asText(row.id), asText(row.name)]),
            ),
          },
        });
      },
    );

    router.post(
      '/lop/moc/tao',
      describeRoute({
        tags: ['NocoEdu'],
        summary:
          'Change the timetable or main coach of a class from a day, with a milestone',
        operationId: 'createClassMilestone',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      describeAudit({ resource: 'eduLopMoc', action: 'createClassMilestone' }),
      needs('edu.lop', 'manage'),
      apiValidator('json', CreateInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        if (input.ngayApDung < todayVn())
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_DATE_IN_PAST',
            'The date cannot be before today.',
            'ngayApDung',
          );
        const lop = await database
          .repository('eduLop')
          .withPolicy(await requiredPolicy(c, 'edu.lop', 'manage', 'eduLop'))
          .findOne({ filter: { id: input.lopId } });
        if (!lop)
          throw eduError(
            'NOT_FOUND',
            'EDU_CLASS_NOT_FOUND',
            'Class not found.',
          );
        if (
          input.loai === 'hlv' &&
          input.hlvId !== null &&
          !(await isCoach(database, input.hlvId))
        )
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_NOT_A_COACH',
            'The coach must be a person who holds the coach role.',
            'hlvId',
          );
        const lich: Slot[] = input.loai === 'lich' ? sortSlots(input.lich) : [];
        const bad = input.loai === 'lich' ? slotProblem(lich) : undefined;
        if (bad)
          throw eduError(
            'INVALID_ARGUMENT',
            bad,
            'The timetable is not valid.',
            'lich',
          );

        const data = await writeOrPreview(input.apDung, async (query) => {
          const newest = newestOf(
            await readMilestones(query, [input.lopId], {
              activeOnly: true,
              loai: input.loai,
            }),
            input.loai,
          );
          if (newest && input.ngayApDung < newest.ngayApDung)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_MILESTONE_BEFORE_NEWEST',
              'The day cannot be before the newest change of the same kind.',
              'ngayApDung',
              { ngayApDung: newest.ngayApDung },
            );
          const row = await query
            .selectFrom('eduLop')
            .select(['hlvId'])
            .where('id', '=', input.lopId)
            .executeTakeFirstOrThrow();
          const values: Record<string, unknown> = {
            lopId: input.lopId,
            loai: input.loai,
            ngayApDung: input.ngayApDung,
            trangThai: MILESTONE_ACTIVE,
            nguoiTaoId: userId,
            createdAt: new Date(),
          };
          let plan: SyncPlan;
          if (input.loai === 'hlv') {
            const before = row.hlvId == null ? null : asText(row.hlvId);
            if (sameCoach(before, input.hlvId))
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_NOTHING_CHANGED',
                'The class already has this coach.',
                'hlvId',
              );
            await query
              .updateTable('eduLop')
              .set({ hlvId: input.hlvId })
              .where('id', '=', input.lopId)
              .execute();
            plan = await planSync(query, {
              lopId: input.lopId,
              tuNgay: input.ngayApDung,
              hlv: { cu: before, moi: input.hlvId },
            });
            values.hlvTruoc = before;
            values.hlvSau = input.hlvId;
          } else {
            const before = await readSlots(query, input.lopId);
            if (slotsJson(before) === slotsJson(lich))
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_NOTHING_CHANGED',
                'The class already has this timetable.',
                'lich',
              );
            const { problem } = await replaceSlots(
              query,
              input.lopId,
              lich,
              input.ngayApDung,
            );
            if (problem)
              throw eduError(
                'FAILED_PRECONDITION',
                problem,
                'A student still has an extra lesson in a slot that would be removed.',
                'lich',
              );
            plan = await planSync(query, {
              lopId: input.lopId,
              tuNgay: input.ngayApDung,
            });
            values.lichTruoc = slotsJson(before);
            values.lichSau = slotsJson(lich);
          }
          await applySync(query, plan);
          const tao = await createFrom(query, input.lopId, input.ngayApDung);
          await query.insertInto('eduLopMoc').values(values).execute();
          return { ...view(plan), tao };
        });
        return c.json({ data });
      },
    );

    router.post(
      '/lop/moc/go',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Take back the newest change of the timetable or main coach',
        operationId: 'undoClassMilestone',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      describeAudit({ resource: 'eduLopMoc', action: 'undoClassMilestone' }),
      needs('edu.lop', 'manage'),
      apiValidator('json', UndoInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const policy = await requiredPolicy(c, 'edu.lop', 'manage', 'eduLop');
        const notFound = () =>
          eduError(
            'NOT_FOUND',
            'EDU_MILESTONE_NOT_FOUND',
            'Milestone not found.',
          );
        const found = await database
          .connection()
          .query.selectFrom('eduLopMoc')
          .select(['id', 'lopId'])
          .where('id', '=', input.mocId)
          .executeTakeFirst();
        // A milestone of a class the caller does not manage is "not found", like the class itself.
        const lop = found
          ? await database
              .repository('eduLop')
              .withPolicy(policy)
              .findOne({ filter: { id: Number(found.lopId) } })
          : null;
        if (!found || !lop) throw notFound();
        const lopId = Number(found.lopId);

        const data = await writeOrPreview(input.apDung, async (query) => {
          const all = await readMilestones(query, [lopId]);
          const moc = all.find((row) => row.id === input.mocId) as Milestone;
          if (moc.trangThai !== MILESTONE_ACTIVE)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_MILESTONE_ALREADY_UNDONE',
              'This change was already taken back.',
            );
          if (newestOf(all, moc.loai)?.id !== moc.id)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_MILESTONE_NOT_NEWEST',
              'Only the newest change of each kind can be taken back.',
            );
          let plan: SyncPlan;
          if (moc.loai === 'hlv') {
            const row = await query
              .selectFrom('eduLop')
              .select(['hlvId'])
              .where('id', '=', lopId)
              .executeTakeFirstOrThrow();
            // The class changed since without a milestone (the Lark import): putting the old value back would undo
            // that change too, so a person looks first.
            if (!sameCoach(row.hlvId, moc.hlvSau))
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_MILESTONE_STALE',
                'The class changed since; take it back by hand.',
              );
            await query
              .updateTable('eduLop')
              .set({ hlvId: moc.hlvTruoc })
              .where('id', '=', lopId)
              .execute();
            plan = await planSync(query, {
              lopId,
              tuNgay: moc.ngayApDung,
              hlv: { cu: moc.hlvSau, moi: moc.hlvTruoc },
            });
          } else {
            if (
              slotsJson(await readSlots(query, lopId)) !==
              slotsJson(moc.lichSau)
            )
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_MILESTONE_STALE',
                'The class changed since; take it back by hand.',
              );
            const { problem } = await replaceSlots(
              query,
              lopId,
              moc.lichTruoc,
              moc.ngayApDung,
            );
            if (problem)
              throw eduError(
                'FAILED_PRECONDITION',
                problem,
                'A student still has an extra lesson in a slot that would be removed.',
              );
            plan = await planSync(query, { lopId, tuNgay: moc.ngayApDung });
          }
          await applySync(query, plan);
          const tao = await createFrom(query, lopId, moc.ngayApDung);
          await query
            .updateTable('eduLopMoc')
            .set({
              trangThai: MILESTONE_UNDONE,
              nguoiGoId: userId,
              goLuc: new Date(),
            })
            .where('id', '=', moc.id)
            .where('trangThai', '=', MILESTONE_ACTIVE)
            .execute();
          return { ...view(plan), tao };
        });
        return c.json({ data });
      },
    );

    return new Hono().route('/', router);
  }),
];
