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

import { conflict } from '../edu/balance.js';
import { addPoints, holdStudent, pointsOf } from '../edu/diem-thuong.js';
import { asText } from '../edu/names.js';
import { readAllRows } from '../edu/read-all.js';
import { asBoolean } from '../edu/so-du.js';
import {
  currentUserId,
  eduError,
  needs,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * Gifts bought with reward points (V-26, part 2), for whoever edits the students of a branch. Points never become
 * money, tuition or sessions and never move to another child; buying the gifts is an ordinary expense of the cash book.
 *
 * - `POST /quaTang/danhSach` the branches of the caller and their gifts.
 * - `POST /quaTang/luu {id?, coSoId, ten, diem, soCon, dangDung}` adds or changes a gift.
 * - `POST /quaTang/cuaHocVien {hocVienId}` the points, the gifts of the branch and what the student was given.
 * - `POST /quaTang/doi {hocVienId, quaId}` takes the points and one gift off the shelf, in one transaction.
 * - `POST /quaTang/huy {id, lyDo}` gives both back.
 */
const Id = z.coerce.number().int().positive();
const GiftInput = z.object({
  id: Id.optional(),
  coSoId: Id,
  ten: z.string().trim().min(1).max(100),
  diem: z.number().int().min(1).max(10_000),
  soCon: z.number().int().min(0).max(10_000),
  dangDung: z.boolean(),
});
const StudentInput = z.object({ hocVienId: Id });
const GiveInput = StudentInput.extend({ quaId: Id });
const CancelInput = z.object({
  id: Id,
  lyDo: z.string().trim().min(1).max(255),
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

const giftNotFound = () =>
  eduError('NOT_FOUND', 'EDU_GIFT_NOT_FOUND', 'Gift not found.');
const giftView = (row: Record<string, unknown>) => ({
  id: Number(row.id),
  coSoId: Number(row.coSoId),
  ten: asText(row.ten),
  diem: Number(row.diem),
  soCon: Number(row.soCon),
  dangDung: asBoolean(row.dangDung),
});

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();
    const query = () => database.connection().query;

    for (const path of [
      '/quaTang/danhSach',
      '/quaTang/luu',
      '/quaTang/cuaHocVien',
      '/quaTang/doi',
      '/quaTang/huy',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );
    }

    /** The branches the caller may see: those a manager runs, all of them for an administrator. */
    const myBranches = async (c: Context<EduEnv>) =>
      (
        await readAllRows(
          database,
          'eduCoSo',
          await requiredPolicy(c, 'edu.coSo', 'view', 'eduCoSo'),
          undefined,
          1000,
        )
      ).map((row) => ({ id: Number(row.id), ten: asText(row.ten) }));

    const assertBranch = async (c: Context<EduEnv>, coSoId: number) => {
      if (!(await myBranches(c)).some((branch) => branch.id === coSoId))
        throw eduError(
          'NOT_FOUND',
          'EDU_BRANCH_NOT_FOUND',
          'Branch not found.',
        );
    };

    const openStudent = async (c: Context<EduEnv>, hocVienId: number) => {
      const student = await database
        .repository('eduHocVien')
        .withPolicy(
          await requiredPolicy(c, 'edu.hocVien', 'manage', 'eduHocVien'),
        )
        .findOne({ filter: { id: hocVienId } });
      if (!student)
        throw eduError(
          'NOT_FOUND',
          'EDU_STUDENT_NOT_FOUND',
          'Student not found.',
        );
      return student;
    };

    /** Runs a write once for one submission (`Idempotency-Key`). */
    const once = async <T extends object>(
      c: Context<EduEnv>,
      operation: string,
      input: unknown,
      authorize: () => Promise<unknown>,
      write: (connection: DatabaseConnection) => Promise<T>,
    ): Promise<T> => {
      const key = c.req.header('idempotency-key');
      if (!key) return database.transaction(write);
      const result = await executeIdempotentMutation<T>({
        connection: database.connection(),
        key,
        principal: currentUserId(c),
        operation,
        input,
        authorize: async () => {
          await authorize();
        },
        authorizeReplay: async () => {
          await authorize();
        },
        execute: write,
      });
      c.header('Idempotency-Replayed', String(result.replayed));
      return result.data;
    };

    router.post(
      '/quaTang/danhSach',
      declare('The gift catalogue', 'giftCatalogue'),
      needs('edu.hocVien', 'manage'),
      async (c) => {
        const branches = await myBranches(c);
        const ids = branches.map((branch) => branch.id);
        const gifts = ids.length
          ? await query()
              .selectFrom('eduQua')
              .selectAll()
              .where('coSoId', 'in', ids)
              .orderBy('diem', 'asc')
              .orderBy('id', 'asc')
              .execute()
          : [];
        return c.json({
          data: { coSo: branches, qua: gifts.map(giftView) },
        });
      },
    );

    router.post(
      '/quaTang/luu',
      declare('Add or change a gift', 'saveGift'),
      describeAudit({ resource: 'eduQua', action: 'saveGift' }),
      needs('edu.hocVien', 'manage'),
      apiValidator('json', GiftInput),
      async (c) => {
        const input = c.req.valid('json');
        await assertBranch(c, input.coSoId);
        const values = {
          ten: input.ten,
          diem: input.diem,
          soCon: input.soCon,
          dangDung: input.dangDung,
          nguoiSuaId: currentUserId(c),
          updatedAt: new Date().toISOString(),
        };
        if (input.id === undefined) {
          await query()
            .insertInto('eduQua')
            .values({ coSoId: input.coSoId, ...values })
            .execute();
        } else {
          // A gift never moves to another branch.
          const updated = await query()
            .updateTable('eduQua')
            .set(values)
            .where('id', '=', input.id)
            .where('coSoId', '=', input.coSoId)
            .execute();
          if (updated.updatedCount !== 1) throw giftNotFound();
        }
        return c.json({ data: { saved: true } });
      },
    );

    router.post(
      '/quaTang/cuaHocVien',
      declare('The gifts of a student', 'studentGifts'),
      needs('edu.hocVien', 'manage'),
      apiValidator('json', StudentInput),
      async (c) => {
        const student = await openStudent(c, c.req.valid('json').hocVienId);
        const gifts = await query()
          .selectFrom('eduQua')
          .selectAll()
          .where('coSoId', '=', Number(student.coSoId))
          .orderBy('diem', 'asc')
          .orderBy('id', 'asc')
          .execute();
        const given = await query()
          .selectFrom('eduDoiQua')
          .selectAll()
          .where('hocVienId', '=', Number(student.id))
          .orderBy('id', 'desc')
          .execute();
        return c.json({
          data: {
            tong: await pointsOf(database.connection(), Number(student.id)),
            qua: gifts
              .map(giftView)
              .filter((gift) => gift.dangDung && gift.soCon > 0),
            daDoi: given.map((row) => ({
              id: Number(row.id),
              tenQua: asText(row.tenQua),
              diem: Number(row.diem),
              createdAt: new Date(row.createdAt as string).toISOString(),
              daHuy: row.huyLuc != null,
              lyDoHuy: row.lyDoHuy == null ? null : asText(row.lyDoHuy),
            })),
          },
        });
      },
    );

    router.post(
      '/quaTang/doi',
      declare('Give a gift for points', 'redeemGift'),
      describeAudit({ resource: 'eduDoiQua', action: 'redeemGift' }),
      needs('edu.hocVien', 'manage'),
      apiValidator('json', GiveInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        await openStudent(c, input.hocVienId);
        const data = await once(
          c,
          'edu.quaTang.doi',
          input,
          () => openStudent(c, input.hocVienId),
          async (connection) => {
            const q = connection.query;
            const student = await holdStudent(connection, input.hocVienId);
            const gift = await q
              .selectFrom('eduQua')
              .selectAll()
              .where('id', '=', input.quaId)
              .executeTakeFirst();
            // A gift of another branch does not exist for this child.
            if (!gift || Number(gift.coSoId) !== student.coSoId)
              throw giftNotFound();
            if (!asBoolean(gift.dangDung) || Number(gift.soCon) < 1)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_GIFT_OUT',
                'This gift is not available.',
                'quaId',
              );
            const price = Number(gift.diem);
            // Taken off the shelf only if nobody else took one meanwhile.
            const taken = await q
              .updateTable('eduQua')
              .set({ soCon: Number(gift.soCon) - 1 })
              .where('id', '=', input.quaId)
              .where('soCon', '=', Number(gift.soCon))
              .execute();
            if (taken.updatedCount !== 1) throw conflict();
            if ((await pointsOf(connection, input.hocVienId)) < price)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_POINTS_NOT_ENOUGH',
                'The student does not have enough points.',
                'quaId',
              );
            const soDiemId = await addPoints(connection, {
              hocVienId: input.hocVienId,
              coSoId: student.coSoId,
              diem: -price,
              loai: 'doi_qua',
              ghiChu: asText(gift.ten),
              nguoiTaoId: userId,
            });
            await q
              .insertInto('eduDoiQua')
              .values({
                hocVienId: input.hocVienId,
                coSoId: student.coSoId,
                quaId: input.quaId,
                tenQua: asText(gift.ten),
                diem: price,
                soDiemId,
                nguoiTaoId: userId,
                createdAt: new Date().toISOString(),
              })
              .execute();
            return { tong: await pointsOf(connection, input.hocVienId) };
          },
        );
        return c.json({ data });
      },
    );

    router.post(
      '/quaTang/huy',
      declare('Cancel a gift given by mistake', 'cancelGift'),
      describeAudit({
        resource: 'eduDoiQua',
        action: 'cancelGift',
        redact: { fields: ['lyDo'] },
      }),
      needs('edu.hocVien', 'manage'),
      apiValidator('json', CancelInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const row = await query()
          .selectFrom('eduDoiQua')
          .selectAll()
          .where('id', '=', input.id)
          .executeTakeFirst();
        if (!row) throw giftNotFound();
        const hocVienId = Number(row.hocVienId);
        await openStudent(c, hocVienId);
        await database.transaction(async (connection) => {
          const q = connection.query;
          await holdStudent(connection, hocVienId);
          const cancelled = await q
            .updateTable('eduDoiQua')
            .set({
              huyLuc: new Date().toISOString(),
              huyBoiId: userId,
              lyDoHuy: input.lyDo,
            })
            .where('id', '=', input.id)
            .where('huyLuc', 'is', null)
            .execute();
          if (cancelled.updatedCount !== 1)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_GIFT_ALREADY_CANCELLED',
              'This gift was already cancelled.',
            );
          await addPoints(connection, {
            hocVienId,
            coSoId: Number(row.coSoId),
            diem: Number(row.diem),
            loai: 'doi_qua',
            ghiChu: input.lyDo,
            daoCuaId: Number(row.soDiemId),
            nguoiTaoId: userId,
          });
          const gift = await q
            .selectFrom('eduQua')
            .select('soCon')
            .where('id', '=', Number(row.quaId))
            .executeTakeFirst();
          if (!gift) return;
          const returned = await q
            .updateTable('eduQua')
            .set({ soCon: Number(gift.soCon) + 1 })
            .where('id', '=', Number(row.quaId))
            .where('soCon', '=', Number(gift.soCon))
            .execute();
          if (returned.updatedCount !== 1) throw conflict();
        });
        return c.json({ data: { id: input.id } });
      },
    );

    return new Hono().route('/', router);
  }),
];
