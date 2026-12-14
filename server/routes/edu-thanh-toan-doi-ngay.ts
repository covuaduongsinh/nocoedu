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

import { asText } from '../edu/names.js';
import { todayVn } from '../edu/so-du.js';
import { isCalendarDay } from '../edu/thanh-toan-doi-ngay.js';
import { ACTIVE_PAYMENT } from '../edu/thanh-toan.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  policyOf,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * Correcting the day money was received (`eduThanhToan.ngay`): a payment is often typed in days after the parent paid,
 * and the administrator and the accountant (`edu.thanhToanSuaNgay` `editDate`) put the real day back.
 *
 * - `POST /thanhToan/doiNgay` changes the day of one payment in force. It needs an `Idempotency-Key`. The new day may be
 *   any day up to today: it is **not** held to the seven-day rule of a new payment (`assertReceivedDay`), and a closed
 *   month does not stop it (the club asked for this on 14/12/2026). Every real change appends one row to
 *   `eduThanhToanDoiNgay` (the day before, the day after, who, when); the same day again writes nothing.
 * - The package the payment belongs to follows it when the package's buying day (`eduGoiHoc.ngayMua`) was this
 *   payment's day: it moves to the earliest day of the package's payments in force, so the term table and the notice
 *   read the day the parent paid. The move is kept on the history row (`goiHocId`, `ngayMuaCu`, `ngayMuaMoi`).
 * - The cash-book receipt of the payment (`eduSoQuy`) is **not** touched: the ledger never edits an entry, and the receipt
 *   keeps the day it was written. Only the reports that read the payment's own day (revenue, the tuition tab) follow it.
 * - `POST /thanhToan/lichSuDoiNgay` lists the corrections of one payment, newest first.
 */
const Id = z.coerce.number().int().positive();

const ChangeInput = z.object({
  id: Id,
  ngay: z.string().trim().length(10),
});
const HistoryInput = z.object({ id: Id });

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

const notFound = () =>
  eduError('NOT_FOUND', 'EDU_PAYMENT_NOT_FOUND', 'Payment not found.');

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of ['/thanhToan/doiNgay', '/thanhToan/lichSuDoiNgay']) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );
    }

    router.post(
      '/thanhToan/doiNgay',
      declare('Correct the day money was received', 'changePaymentDay'),
      describeAudit({
        resource: 'eduThanhToan',
        action: 'changeDay',
        resolveTargets: auditedTargets,
      }),
      needs('edu.thanhToanSuaNgay', 'editDate'),
      apiValidator('json', ChangeInput),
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
        if (!isCalendarDay(input.ngay))
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_INVALID_DAY',
            'The day must be written YYYY-MM-DD.',
            'ngay',
          );
        if (input.ngay > todayVn())
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_RECEIVED_IN_FUTURE',
            'The day the money was received cannot be in the future.',
            'ngay',
          );
        const paymentPolicy = policyOf(c, 'eduThanhToan');
        const result = await executeIdempotentMutation<{
          id: number;
          ngay: string;
          ngayCu: string;
          daDoi: boolean;
          ngayMuaMoi: string | null;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'thanhToan/doiNgay',
          input,
          authorize: async () => {
            await requiredPolicy(
              c,
              'edu.thanhToanSuaNgay',
              'editDate',
              'eduThanhToan',
            );
          },
          authorizeReplay: async (data) => {
            const seen = await database
              .repository('eduThanhToan')
              .withPolicy(paymentPolicy)
              .findOne({ filter: { id: data.id } });
            if (!seen) throw notFound();
          },
          execute: async (transaction) => {
            const payment = await transaction
              .repository('eduThanhToan')
              .withPolicy(paymentPolicy)
              .findOne({ filter: { id: input.id } });
            if (!payment) throw notFound();
            // Lock the row, then read the day it has now: two corrections at once never both start from the same day.
            await transaction.query
              .updateTable('eduThanhToan')
              .set({ trangThai: asText(payment.trangThai) })
              .where('id', '=', input.id)
              .execute();
            const current = await transaction.query
              .selectFrom('eduThanhToan')
              .select(['ngay', 'trangThai', 'hocVienId', 'goiHocId'])
              .where('id', '=', input.id)
              .executeTakeFirstOrThrow();
            if (asText(current.trangThai) !== ACTIVE_PAYMENT)
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_PAYMENT_VOIDED',
                'A voided payment cannot be changed.',
              );
            const before = asText(current.ngay);
            if (before === input.ngay)
              return {
                id: input.id,
                ngay: input.ngay,
                ngayCu: before,
                daDoi: false,
                ngayMuaMoi: null,
              };
            await transaction.query
              .updateTable('eduThanhToan')
              .set({ ngay: input.ngay })
              .where('id', '=', input.id)
              .execute();
            // The package follows the payment only when its buying day was this payment's day (the usual case: the
            // sale was typed and paid at once). It then takes the earliest day of its payments in force, so a package
            // whose day was set on purpose to something else is left alone.
            const goiHocId =
              current.goiHocId === null || current.goiHocId === undefined
                ? null
                : Number(current.goiHocId);
            let ngayMuaCu: string | null = null;
            let ngayMuaMoi: string | null = null;
            if (goiHocId !== null) {
              const pack = await transaction.query
                .selectFrom('eduGoiHoc')
                .select(['ngayMua'])
                .where('id', '=', goiHocId)
                .executeTakeFirst();
              if (pack && asText(pack.ngayMua) === before) {
                const days = await transaction.query
                  .selectFrom('eduThanhToan')
                  .select(['ngay'])
                  .where('goiHocId', '=', goiHocId)
                  .where('trangThai', '=', ACTIVE_PAYMENT)
                  .execute();
                const earliest = days.map((row) => asText(row.ngay)).sort()[0];
                if (earliest && earliest !== before) {
                  await transaction.query
                    .updateTable('eduGoiHoc')
                    .set({ ngayMua: earliest })
                    .where('id', '=', goiHocId)
                    .execute();
                  ngayMuaCu = before;
                  ngayMuaMoi = earliest;
                }
              }
            }
            await transaction.query
              .insertInto('eduThanhToanDoiNgay')
              .values({
                thanhToanId: input.id,
                hocVienId: Number(current.hocVienId),
                ngayCu: before,
                ngayMoi: input.ngay,
                goiHocId: ngayMuaMoi ? goiHocId : null,
                ngayMuaCu,
                ngayMuaMoi,
                nguoiThucHienId: userId,
                luc: new Date(),
              })
              .execute();
            return {
              id: input.id,
              ngay: input.ngay,
              ngayCu: before,
              daDoi: true,
              ngayMuaMoi,
            };
          },
        });
        noteAudit(c, 'eduThanhToan', result.data.id, 'ngay');
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/thanhToan/lichSuDoiNgay',
      declare(
        'Corrections of the day a payment was received',
        'paymentDayHistory',
      ),
      needs('edu.thanhToanSuaNgay', 'editDate'),
      apiValidator('json', HistoryInput),
      async (c) => {
        const input = c.req.valid('json');
        const seen = await database
          .repository('eduThanhToan')
          .withPolicy(policyOf(c, 'eduThanhToan'))
          .findOne({ filter: { id: input.id } });
        if (!seen) throw notFound();
        const q = database.connection().query;
        const rows = await q
          .selectFrom('eduThanhToanDoiNgay')
          .select(['id', 'ngayCu', 'ngayMoi', 'nguoiThucHienId', 'luc'])
          .where('thanhToanId', '=', input.id)
          .orderBy('id', 'desc')
          .execute();
        const peopleIds = [
          ...new Set(
            rows.map((row) => asText(row.nguoiThucHienId)).filter(Boolean),
          ),
        ];
        const people = peopleIds.length
          ? await q
              .selectFrom('user')
              .select(['id', 'name'])
              .where('id', 'in', peopleIds)
              .execute()
          : [];
        const names = new Map(
          people.map((person) => [asText(person.id), asText(person.name)]),
        );
        return c.json({
          data: rows.map((row) => ({
            id: Number(row.id),
            ngayCu: asText(row.ngayCu),
            ngayMoi: asText(row.ngayMoi),
            nguoiThucHien: names.get(asText(row.nguoiThucHienId)) ?? null,
            luc: row.luc,
          })),
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
