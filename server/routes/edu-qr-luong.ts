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
import { describeAudit } from '@nocobase/audit';
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  closedPeriodOf,
  MONTH_PATTERN,
  WORK_START_MONTH,
  workOfMonth,
} from '../edu/cham-cong.js';
import { asText } from '../edu/names.js';
import {
  accountForTransfer,
  coachesWithAccount,
  salaryTransferContent,
} from '../edu/qr-luong.js';
import { vietQrUrl } from '../edu/so-du.js';
import { maskAccountNumber } from '../edu/tai-khoan-gv.js';
import { deductionsFor, openAdvances } from '../edu/ung-luong.js';
import { eduError, needs, requiredPolicy, type EduEnv } from './edu-support.js';

/**
 * The VietQR that pays a coach's salary (E-09 PR2), for the administrator only (decision of 13/12/2026):
 *
 * - `POST /kyLuong/maQr/danhSach {}`: the ids of the coaches who have an account kept, so the pay screen knows on which
 *   lines to offer the button. Ids only.
 * - `POST /kyLuong/maQr {thang, userId, ngay}`: the QR of one line that can be paid: the month is closed, the coach is not
 *   paid for it yet, and there is something left to transfer once the advances given up to `ngay` come out (what
 *   `/kyLuong/chi` would take on that day). The amount is that net; the content `LUONG <short name> <MMYYYY>`.
 *
 * Both need `edu.hoSoGv` `manage` (the permission that reads `eduTaiKhoanGv`) and `edu.luong` `view`; the accountant,
 * a branch manager and a coach are refused. The answer of `/kyLuong/maQr` holds the whole account number by necessity
 * (inside the image address): neither route is audited, nothing is logged, and the prefix is denied to MCP. Paying is
 * still `/kyLuong/chi`, unchanged ("Đã chuyển" on the screen); the application never learns that the money left.
 */
const Month = z
  .string()
  .regex(MONTH_PATTERN)
  .refine((value) => value >= WORK_START_MONTH, {
    message: `The pay periods start from ${WORK_START_MONTH}.`,
  });

const QrInput = z.object({
  thang: Month,
  userId: z.string().min(1).max(64),
  ngay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u),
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

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of ['/kyLuong/maQr', '/kyLuong/maQr/danhSach'])
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );

    router.post(
      '/kyLuong/maQr/danhSach',
      declare(
        'The coaches who have a payee account kept (ids)',
        'coachesWithPayeeAccount',
      ),
      describeAudit(false),
      needs('edu.hoSoGv', 'manage'),
      async (c) => {
        await requiredPolicy(c, 'edu.luong', 'view', 'eduChamCong');
        return c.json({
          data: {
            userIds: await coachesWithAccount(database.connection().query),
          },
        });
      },
    );

    router.post(
      '/kyLuong/maQr',
      declare('The VietQR that pays a coach of a closed period', 'salaryQr'),
      // The answer carries the account number: never in the audit trail, body or not.
      describeAudit(false),
      needs('edu.hoSoGv', 'manage'),
      apiValidator('json', QrInput),
      async (c) => {
        await requiredPolicy(c, 'edu.luong', 'view', 'eduChamCong');
        const input = c.req.valid('json');
        const q = database.connection().query;
        const period = await closedPeriodOf(q, input.thang);
        if (!period)
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_PAY_PERIOD_NOT_CLOSED',
            'Close the pay period before paying it.',
            'thang',
          );
        const paid = await q
          .selectFrom('eduChiLuong')
          .select('id')
          .where('kyLuongId', '=', period.id)
          .where('userId', '=', input.userId)
          .where('trangThai', '=', 'hieu_luc')
          .executeTakeFirst();
        if (paid)
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_ALREADY_PAID',
            'This coach was already paid for this period.',
          );
        const row = (await workOfMonth(q, input.thang, input.userId)).rows[0];
        if (!row)
          throw eduError(
            'NOT_FOUND',
            'EDU_COACH_NOT_FOUND',
            'The coach has no profile.',
            'userId',
          );
        // The same sum `/kyLuong/chi` would move on that day: the pay less the advances given up to it.
        const truUng = deductionsFor(
          await openAdvances(q, { userId: input.userId, until: input.ngay }),
          Math.max(0, row.tong),
        ).reduce((sum, item) => sum + item.soTien, 0);
        const soTien = row.tong - truUng;
        if (soTien <= 0)
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_NOTHING_TO_PAY',
            'There is nothing to transfer to this coach for this period.',
          );
        const account = await accountForTransfer(q, input.userId);
        if (!account)
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_PAYEE_ACCOUNT_MISSING',
            'The coach has no payee account.',
            'userId',
          );
        const profile = await q
          .selectFrom('eduHoSoGv')
          .select('tenVietTat')
          .where('userId', '=', input.userId)
          .executeTakeFirst();
        const noiDungCk = salaryTransferContent(
          asText(profile?.tenVietTat) || row.ten,
          input.thang,
        );
        return c.json({
          data: {
            userId: input.userId,
            thang: input.thang,
            ngay: input.ngay,
            soTien,
            truUng,
            noiDungCk,
            maNganHang: account.maNganHang,
            soTaiKhoanCuoi: maskAccountNumber(account.soTaiKhoan),
            tenChuTaiKhoan: account.tenChuTaiKhoan,
            url: vietQrUrl(
              {
                bankId: account.maNganHang,
                accountNo: account.soTaiKhoan,
                accountName: account.tenChuTaiKhoan,
              },
              soTien,
              noiDungCk,
            ),
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
