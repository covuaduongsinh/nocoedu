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

import { lockBalance, moveBalance } from '../edu/balance.js';
import { cleanText } from '../edu/kien-thuc.js';
import { asText } from '../edu/names.js';
import { loadAllocations } from '../edu/phan-bo-doc.js';
import { ACTIVE_PAYMENT } from '../edu/thanh-toan.js';
import { INSTALMENT_VOIDED, INSTALMENT_WAITING } from '../edu/thu-dot.js';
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
 * Voiding a package sold by mistake (`POST /goiHoc/huy`, D1-06a of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`). The administrator alone holds `edu.goiHocHuy` `void`.
 *
 * A package is voided only when nothing of it was used and nothing of it is still paid:
 * - none of its sessions was taken, by the first-in-first-out allocation (`EDU_PACKAGE_USED`);
 * - every payment of the package was voided first (`EDU_PACKAGE_HAS_PAYMENTS`, so the money and the cash book are settled
 *   by the rules of L3-2 and the package is never left half paid).
 *
 * In one transaction, under the lock of the package and of the balance of the student: the package becomes `da_huy` with a
 * reason, who and when; the instalments that still wait leave the queue; and the sessions the package had credited (the
 * sum of its own ledger rows, so an instalment already taken back counts nothing) are taken back by one ledger row of
 * reason `huy_goi`. There is no refund of money: money stays with the club (decision of 07/12). A voided package has no
 * room in the allocation, so every term, notice and the 360° file drop it.
 */
const Input = z.object({
  goiHocId: z.coerce.number().int().positive(),
  lyDo: z.string().trim().min(5).max(500),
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

const notFound = () =>
  eduError('NOT_FOUND', 'EDU_PACKAGE_NOT_FOUND', 'Package not found.');
const refused = (reason: string, message: string) =>
  eduError('FAILED_PRECONDITION', reason, message);

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use(
      '/goiHoc/huy',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 4 * 1024 }),
    );

    router.post(
      '/goiHoc/huy',
      declare('Void a package sold by mistake', 'voidPackage'),
      describeAudit({
        resource: 'eduGoiHoc',
        action: 'voidPackage',
        // The reason is free text: it is checked and kept on the package, never in the audit trail.
        redact: { fields: ['lyDo'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.goiHocHuy', 'void'),
      apiValidator('json', Input),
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
        const reason = cleanText(input.lyDo, 500);
        if (reason === undefined || reason.length < 5)
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_REASON_REQUIRED',
            'A reason is required.',
            'lyDo',
          );
        const packagePolicy = policyOf(c, 'eduGoiHoc');
        const result = await executeIdempotentMutation<{
          id: number;
          hocVienId: number;
          soBuoiTraLai: number;
          soBuoiConLai: number;
          soDuAm: boolean;
        }>({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'goiHoc/huy',
          input: { goiHocId: input.goiHocId, lyDo: reason },
          authorize: async () => {
            await requiredPolicy(c, 'edu.goiHocHuy', 'void', 'eduGoiHoc');
          },
          authorizeReplay: async (data) => {
            const seen = await database
              .repository('eduGoiHoc')
              .withPolicy(packagePolicy)
              .findOne({ filter: { id: data.id } });
            if (!seen) throw notFound();
          },
          execute: async (transaction) => {
            const pack = await transaction
              .repository('eduGoiHoc')
              .withPolicy(packagePolicy)
              .findOne({ filter: { id: input.goiHocId } });
            if (!pack) throw notFound();
            const hocVienId = Number(pack.hocVienId);
            // The same lock a new payment takes, then the balance of the student; the state is read again after both.
            await transaction.query
              .updateTable('eduGoiHoc')
              .set({ trangThai: asText(pack.trangThai) })
              .where('id', '=', input.goiHocId)
              .execute();
            const before = await lockBalance(transaction, hocVienId);
            const current = await transaction.query
              .selectFrom('eduGoiHoc')
              .select('trangThai')
              .where('id', '=', input.goiHocId)
              .executeTakeFirstOrThrow();
            if (asText(current.trangThai) !== 'hieu_luc')
              throw refused(
                'EDU_PACKAGE_ALREADY_VOIDED',
                'The package is already voided.',
              );
            const payments = await transaction.query
              .selectFrom('eduThanhToan')
              .select('trangThai')
              .where('goiHocId', '=', input.goiHocId)
              .execute();
            if (
              payments.some(
                (row) =>
                  row.trangThai === null ||
                  row.trangThai === undefined ||
                  row.trangThai === ACTIVE_PAYMENT,
              )
            )
              throw refused(
                'EDU_PACKAGE_HAS_PAYMENTS',
                'Void every payment of the package first.',
              );
            const allocation = (
              await loadAllocations(
                {
                  connection: () => transaction,
                  repository: (name: string) => transaction.repository(name),
                },
                [hocVienId],
                { kind: 'checked' },
              )
            ).get(hocVienId);
            const term = allocation?.result.cacGoi.find(
              (row) => row.goiHocId === input.goiHocId,
            );
            if (term && term.daDung > 0)
              throw refused(
                'EDU_PACKAGE_USED',
                'Sessions of this package were already used.',
              );
            // The instalments that still wait leave the queue (those credited were taken back with their payment).
            await transaction.query
              .updateTable('eduDotThu')
              .set({ trangThai: INSTALMENT_VOIDED })
              .where('goiHocId', '=', input.goiHocId)
              .where('trangThai', '=', INSTALMENT_WAITING)
              .execute();
            // What the package still has credited: the sum of its own ledger rows.
            const rows = await transaction.query
              .selectFrom('eduSoDuNhatKy')
              .select('thayDoi')
              .where('goiHocId', '=', input.goiHocId)
              .execute();
            const credited = rows.reduce(
              (sum, row) => sum + Number(row.thayDoi),
              0,
            );
            const back = Math.max(credited, 0);
            const after = before - back;
            if (back > 0)
              await moveBalance(transaction, {
                hocVienId,
                before,
                after,
                reason: 'huy_goi',
                goiHocId: input.goiHocId,
                userId,
              });
            await transaction.query
              .updateTable('eduGoiHoc')
              .set({
                trangThai: 'da_huy',
                lyDoHuy: reason,
                huyBoiId: userId,
                huyLuc: new Date(),
              })
              .where('id', '=', input.goiHocId)
              .where('trangThai', '=', 'hieu_luc')
              .execute();
            return {
              id: input.goiHocId,
              hocVienId,
              soBuoiTraLai: back,
              soBuoiConLai: after,
              soDuAm: after < 0,
            };
          },
        });
        noteAudit(c, 'eduGoiHoc', result.data.id);
        return c.json({ data: result.data });
      },
    );

    return new Hono().route('/', router);
  }),
];
