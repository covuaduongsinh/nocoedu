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
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { priceRowOf, pricesOn } from '../edu/bang-gia.js';
import { cleanText } from '../edu/kien-thuc.js';
import { todayVn } from '../edu/so-du.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * The price list of the tuition packages (L3-1). Everyone who sells a package reads it (`edu.bangGia` `view`); only the
 * administrator (`manage`) adds a price. A price is never edited: a change is a new row with a later `tuNgay`, so the
 * packages sold before keep the price they were sold with (they also keep their own snapshot).
 */
const MAX_FEE = 2_000_000_000;
const Day = z.iso.date();
const Id = z.coerce.number().int().positive();

const NewPrice = z
  .object({
    soBuoi: z.number().int().min(1).max(500),
    hocPhi: z.number().int().min(0).max(MAX_FEE),
    tienSach: z.number().int().min(0).max(100_000_000).default(0),
    qua: z.string().trim().max(120).nullish(),
    giaTriQua: z.number().int().min(0).max(100_000_000).default(0),
    giaTriSachMien: z.number().int().min(0).max(100_000_000).default(0),
    soNgayHanNop: z.number().int().min(1).max(60).nullish(),
    tuNgay: Day,
    ghiChu: z.string().trim().max(255).nullish(),
  })
  .refine((value) => value.hocPhi % value.soBuoi === 0, {
    path: ['hocPhi'],
    message: 'The tuition must be a whole multiple of the sessions.',
  });
const StopInput = z.object({ id: Id });
const NoInput = z.object({}).passthrough();
const OnInput = z.object({ ngay: Day.optional() });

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
  '/bangGia/danhSach',
  '/bangGia/hienHanh',
  '/bangGia/taoMoi',
  '/bangGia/ngung',
];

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
        bodyLimit({ maxSize: 8 * 1024 }),
      );
    }

    // Every version of every price, newest first per package, with which one is in force today.
    router.post(
      '/bangGia/danhSach',
      declare('List the prices of the packages', 'listPrices'),
      needs('edu.bangGia', 'view'),
      apiValidator('json', NoInput),
      async (c) => {
        const query = database.connection().query;
        const day = todayVn();
        const rows = await query
          .selectFrom('eduBangGia')
          .select([
            'id',
            'soBuoi',
            'hocPhi',
            'tienSach',
            'qua',
            'giaTriQua',
            'giaTriSachMien',
            'soNgayHanNop',
            'tuNgay',
            'trangThai',
            'ghiChu',
          ])
          .orderBy('soBuoi', 'asc')
          .orderBy('tuNgay', 'desc')
          .execute();
        const inForce = new Set((await pricesOn(query, day)).map((p) => p.id));
        return c.json({
          data: {
            bangGia: rows.map((row) => ({
              ...priceRowOf(row),
              ghiChu: typeof row.ghiChu === 'string' ? row.ghiChu : null,
              hienHanh: inForce.has(Number(row.id)),
              chuaToi: String(row.tuNgay) > day,
            })),
          },
        });
      },
    );

    // The prices in force on a day (today by default): what the cashier offers.
    router.post(
      '/bangGia/hienHanh',
      declare('The prices in force on a day', 'currentPrices'),
      needs('edu.bangGia', 'view'),
      apiValidator('json', OnInput),
      async (c) => {
        const input = c.req.valid('json');
        const prices = await pricesOn(
          database.connection().query,
          input.ngay ?? todayVn(),
        );
        return c.json({ data: { bangGia: prices } });
      },
    );

    router.post(
      '/bangGia/taoMoi',
      declare('Set a new price from a day', 'createPrice'),
      describeAudit({
        resource: 'eduBangGia',
        action: 'createPrice',
        resolveTargets: auditedTargets,
      }),
      needs('edu.bangGia', 'manage'),
      apiValidator('json', NewPrice),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const key = c.req.header('idempotency-key');
        if (!key)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_IDEMPOTENCY_KEY_REQUIRED',
            'An Idempotency-Key is required.',
          );
        if (input.tuNgay < todayVn())
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_PRICE_IN_PAST',
            'A price starts today or later.',
            'tuNgay',
          );
        const qua = input.qua ? cleanText(input.qua, 120) : undefined;
        if (input.qua && qua === undefined)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_GIFT_INVALID',
            'The gift name is not valid.',
            'qua',
          );
        const ghiChu = input.ghiChu ? cleanText(input.ghiChu, 255) : undefined;
        const result = await executeIdempotentMutation<{ id: number }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'bangGia/taoMoi',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.bangGia', 'manage', 'eduBangGia');
          },
          authorizeReplay: () => undefined,
          execute: async (transaction) => {
            const same = await transaction.query
              .selectFrom('eduBangGia')
              .select('id')
              .where('soBuoi', '=', input.soBuoi)
              .where('tuNgay', '=', input.tuNgay)
              .executeTakeFirst();
            if (same)
              throw eduError(
                'ALREADY_EXISTS',
                'EDU_PRICE_EXISTS',
                'A price for this package already starts on that day.',
                'tuNgay',
              );
            await transaction.query
              .insertInto('eduBangGia')
              .values({
                soBuoi: input.soBuoi,
                hocPhi: input.hocPhi,
                tienSach: input.tienSach,
                qua: qua ?? null,
                giaTriQua: input.giaTriQua,
                giaTriSachMien: input.giaTriSachMien,
                soNgayHanNop: input.soNgayHanNop ?? null,
                tuNgay: input.tuNgay,
                trangThai: 'hoat_dong',
                ghiChu: ghiChu ?? null,
                nguoiTaoId: userId,
                createdAt: new Date(),
              })
              .execute();
            const row = await transaction.query
              .selectFrom('eduBangGia')
              .select('id')
              .where('soBuoi', '=', input.soBuoi)
              .where('tuNgay', '=', input.tuNgay)
              .executeTakeFirstOrThrow();
            return { id: Number(row.id) };
          },
        });
        noteAudit(c, 'eduBangGia', result.data.id);
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data }, result.replayed ? 200 : 201);
      },
    );

    // Stops a price that has not started yet (a price in force is replaced by a newer one, never stopped).
    router.post(
      '/bangGia/ngung',
      declare('Stop a price that has not started', 'stopPrice'),
      describeAudit({
        resource: 'eduBangGia',
        action: 'stopPrice',
        resolveTargets: auditedTargets,
      }),
      needs('edu.bangGia', 'manage'),
      apiValidator('json', StopInput),
      async (c) => {
        const input = c.req.valid('json');
        const query = database.connection().query;
        const row = await query
          .selectFrom('eduBangGia')
          .select(['id', 'tuNgay', 'trangThai'])
          .where('id', '=', input.id)
          .executeTakeFirst();
        if (!row)
          throw eduError(
            'NOT_FOUND',
            'EDU_PRICE_NOT_FOUND',
            'Price not found.',
          );
        if (String(row.tuNgay) <= todayVn())
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_PRICE_STARTED',
            'A price that has started cannot be stopped: set a newer price.',
          );
        if (row.trangThai === 'ngung')
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_PRICE_ALREADY_STOPPED',
            'This price is already stopped.',
          );
        // Stopping twice at once is harmless: both set the same value.
        await query
          .updateTable('eduBangGia')
          .set({ trangThai: 'ngung' })
          .where('id', '=', input.id)
          .execute();
        noteAudit(c, 'eduBangGia', input.id);
        return c.json({ data: { id: input.id } });
      },
    );

    return new Hono().route('/', router);
  }),
];
