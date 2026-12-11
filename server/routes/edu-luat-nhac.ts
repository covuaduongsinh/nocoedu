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
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  NHAC_LOAI,
  NHAC_MOC_MAX_NGAY,
  NHAC_MOC_MAX_SO,
  NHAC_NGUOI_NHAN,
  formatMoc,
} from '../../shared/edu-luat-nhac.js';
import {
  NHAC_REGISTRY,
  loadRule,
  loadRules,
  type NhacRule,
} from '../edu/luat-nhac.js';
import {
  findBirthdaysByBranch,
  findDueAdmissionsByBranch,
  findForgottenByBranch,
  findOverdueComplaintsByBranch,
  findTuitionDueByBranch,
} from '../edu/reminders.js';
import { todayVn } from '../edu/so-du.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  type EduEnv,
} from './edu-support.js';

/**
 * The reminder rules (D2-08). `/luatNhac/danhSach` lists every kind with the rule that applies (the default when no row
 * exists), `/luatNhac/luu` turns a kind on or off and sets its days and recipients, `/luatNhac/xemTruoc` counts what a
 * rule would send today, by branch, without sending anything. Only counts leave these routes: no name, no phone.
 */
const ResultSchema = z.object({}).passthrough();

const SaveInput = z.object({
  loai: z.enum(NHAC_LOAI),
  batDat: z.boolean(),
  mocNgay: z
    .array(z.number().int().min(0).max(NHAC_MOC_MAX_NGAY))
    .min(1)
    .max(NHAC_MOC_MAX_SO)
    .default([0]),
  nguoiNhan: z.array(z.enum(NHAC_NGUOI_NHAN)).max(NHAC_NGUOI_NHAN.length),
});

const PreviewInput = z.object({
  loai: z.enum(NHAC_LOAI),
  /** Preview a draft: the days that are being typed, not the saved ones. */
  mocNgay: z
    .array(z.number().int().min(0).max(NHAC_MOC_MAX_NGAY))
    .min(1)
    .max(NHAC_MOC_MAX_SO)
    .optional(),
});

const present = (rule: NhacRule) => ({
  loai: rule.loai,
  batDat: rule.batDat,
  mocNgay: [...rule.moc],
  coMoc: NHAC_REGISTRY[rule.loai].coMoc,
  nguoiNhan: [...rule.nguoiNhan],
  coNguoiNhan: !NHAC_REGISTRY[rule.loai].chiHlv,
  macDinh: rule.macDinh,
});

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of [
      '/luatNhac/danhSach',
      '/luatNhac/luu',
      '/luatNhac/xemTruoc',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );
    }

    router.post(
      '/luatNhac/danhSach',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'The reminder kinds with the rule that applies to each',
        operationId: 'listReminderRules',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      needs('edu.luatNhac', 'view'),
      async (c) => {
        const rules = await loadRules(database);
        return c.json({
          data: {
            rows: rules.map(present),
            nguoiNhanChoPhep: [...NHAC_NGUOI_NHAN],
          },
        });
      },
    );

    router.post(
      '/luatNhac/luu',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Turn a reminder on or off, set its days and its recipients',
        operationId: 'saveReminderRule',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      describeAudit({
        resource: 'eduLuatNhac',
        action: 'saveReminderRule',
        resolveTargets: auditedTargets,
      }),
      needs('edu.luatNhac', 'manage'),
      apiValidator('json', SaveInput),
      async (c) => {
        const input = c.req.valid('json');
        if (!NHAC_REGISTRY[input.loai].coMoc && input.mocNgay.some(Boolean)) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_REMINDER_NO_DAYS',
            'This reminder has no due day: it is sent on the day itself only.',
            'mocNgay',
          );
        }
        const chiHlv = Boolean(NHAC_REGISTRY[input.loai].chiHlv);
        if (!chiHlv && input.nguoiNhan.length === 0) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_REMINDER_RECIPIENTS_REQUIRED',
            'Choose who is told.',
            'nguoiNhan',
          );
        }
        const days = [...new Set(input.mocNgay)].sort((a, b) => b - a);
        const values = {
          batDat: input.batDat,
          mocNgay: formatMoc(days),
          nguoiNhan: chiHlv ? '' : input.nguoiNhan.join(','),
          capNhatBoiId: currentUserId(c),
          capNhatLuc: new Date(),
        };
        const q = database.connection().query;
        const existing = await q
          .selectFrom('eduLuatNhac')
          .select('id')
          .where('loai', '=', input.loai)
          .executeTakeFirst();
        if (existing) {
          await q
            .updateTable('eduLuatNhac')
            .set(values)
            .where('loai', '=', input.loai)
            .execute();
        } else {
          await q
            .insertInto('eduLuatNhac')
            .values({ loai: input.loai, ...values })
            .execute();
        }
        const saved = await q
          .selectFrom('eduLuatNhac')
          .select('id')
          .where('loai', '=', input.loai)
          .executeTakeFirstOrThrow();
        noteAudit(c, 'eduLuatNhac', Number(saved.id));
        return c.json({
          data: present(await loadRule(database, input.loai)),
        });
      },
    );

    router.post(
      '/luatNhac/xemTruoc',
      describeRoute({
        tags: ['NocoEdu'],
        summary:
          'Count what a rule would send today, by branch (nothing is sent)',
        operationId: 'previewReminderRule',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      needs('edu.luatNhac', 'view'),
      apiValidator('json', PreviewInput),
      async (c) => {
        const input = c.req.valid('json');
        const today = todayVn();
        const rule = await loadRule(database, input.loai);
        const days =
          input.mocNgay && NHAC_REGISTRY[input.loai].coMoc
            ? [...new Set(input.mocNgay)].sort((a, b) => b - a)
            : [...rule.moc];
        const slots: {
          moc: number;
          branches: { coSoId: number; coSo: string; count: number }[];
        }[] = [];
        if (
          input.loai === 'hoc_phi' ||
          input.loai === 'phan_anh' ||
          input.loai === 'diem_danh_quen' ||
          input.loai === 'tin_thu_hai'
        ) {
          const groups =
            input.loai === 'hoc_phi'
              ? await findTuitionDueByBranch(database)
              : input.loai === 'phan_anh'
                ? await findOverdueComplaintsByBranch(database)
                : input.loai === 'diem_danh_quen'
                  ? await findForgottenByBranch(database)
                  : // The Monday message counts the whole school; there is nothing to break down.
                    [];
          slots.push({
            moc: 0,
            branches: groups.map((g) => ({
              coSoId: g.coSoId,
              coSo: g.branchName,
              count: g.count,
            })),
          });
        } else {
          const find =
            input.loai === 'sinh_nhat'
              ? findBirthdaysByBranch
              : findDueAdmissionsByBranch;
          for (const moc of days) {
            const groups = await find(database, today, moc);
            slots.push({
              moc,
              branches: groups.map((g) => ({
                coSoId: g.coSoId,
                coSo: g.branchName,
                count: g.count,
              })),
            });
          }
        }
        return c.json({
          data: {
            loai: input.loai,
            today,
            batDat: rule.batDat,
            slots,
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
