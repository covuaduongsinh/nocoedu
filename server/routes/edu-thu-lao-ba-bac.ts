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
import { describeAudit } from '@nocobase/audit';
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { MONTH_PATTERN, payLinesOfMonth } from '../edu/cham-cong.js';
import { asText } from '../edu/names.js';
import { isCalendarDay } from '../edu/so-du.js';
import {
  addClassRate,
  classRatesOf,
  clearSessionRate,
  removeLatestClassRate,
  setSessionRate,
  setSubstituteSwitch,
  substituteSwitchOf,
} from '../edu/thu-lao-ba-bac-ghi.js';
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
 * The rate of a class and of a session (E-06 PR1 of `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`), the two
 * tiers paid before the profile rate. Pay is read with `edu.luong` `view` (the administrator and the accountant) and
 * written with `edu.luong` `manage` (the administrator); a coach holds neither, so a coach never reads a rate.
 *
 * - `POST /thuLaoRieng/lop {lopId}`: the class milestones of a class, with the coaches who have a profile.
 * - `POST /thuLaoRieng/lop/them {userId, lopId, vaiTro, ngayApDung, soTien|null}`: adds a class milestone (an empty
 *   amount ends the class rate from that day); `/thuLaoRieng/lop/go {id}` removes the latest of a coach, class and role.
 * - `POST /thuLaoRieng/buoi/dong {thang, userId}`: the lines of a coach in a month, with the rate and the tier of each.
 * - `POST /thuLaoRieng/buoi/dat {userId, buoiHocId, vaiTro, soTien, lyDo}` sets the rate of one session for a coach in a
 *   role (the reason, at least five characters, is free text: kept on the row, never in the audit trail or a log);
 *   `/thuLaoRieng/buoi/bo {userId, buoiHocId, vaiTro}` clears it.
 * - `POST /thuLaoRieng/lop/dayThay {lopId, bat}` turns the substitute switch of a class on or off (E-06 PR2, off for
 *   every class until the owner says otherwise); `/thuLaoRieng/lop` answers it as `dayThayTheoLop`.
 *
 * Every write needs an `Idempotency-Key`; the rules (open month, latest only) are in `server/edu/thu-lao-ba-bac-ghi.ts`.
 */
const Role = z.enum(['chinh', 'tro_giang']);
const Amount = z.number().int().min(0).max(100_000_000);
const ClassInput = z.object({ lopId: z.number().int().positive() });
const AddClassInput = z.object({
  userId: z.string().trim().min(1).max(64),
  lopId: z.number().int().positive(),
  vaiTro: Role,
  ngayApDung: z.string().refine(isCalendarDay, 'A day YYYY-MM-DD.'),
  soTien: Amount.nullable(),
});
const RemoveInput = z.object({ id: z.number().int().positive() });
const SwitchInput = z.object({
  lopId: z.number().int().positive(),
  bat: z.boolean(),
});
const LinesInput = z.object({
  thang: z.string().regex(MONTH_PATTERN),
  userId: z.string().trim().min(1).max(64),
});
const SessionKey = z.object({
  userId: z.string().trim().min(1).max(64),
  buoiHocId: z.number().int().positive(),
  vaiTro: Role,
});
const SetSessionInput = SessionKey.extend({
  soTien: Amount,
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

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use(
      '/thuLaoRieng/*',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 4 * 1024 }),
    );

    const idempotencyKey = (c: {
      req: { header(name: string): string | undefined };
    }) => {
      const key = c.req.header('idempotency-key');
      if (!key)
        throw eduError(
          'INVALID_ARGUMENT',
          'EDU_IDEMPOTENCY_KEY_REQUIRED',
          'An Idempotency-Key is required.',
        );
      return key;
    };

    router.post(
      '/thuLaoRieng/lop',
      declare('Class pay rates of a class', 'classPayRates'),
      needs('edu.luong', 'view'),
      apiValidator('json', ClassInput),
      async (c) => {
        const { lopId } = c.req.valid('json');
        const q = database.connection().query;
        const rates = await classRatesOf(q, lopId);
        const profiles = await q
          .selectFrom('eduHoSoGv')
          .select(['userId', 'tenVietTat'])
          .orderBy('id')
          .execute();
        const ids = [
          ...new Set([
            ...profiles.map((p) => asText(p.userId)),
            ...rates.map((rate) => rate.nguoiGhiId),
          ]),
        ];
        const users = ids.length
          ? await q
              .selectFrom('user')
              .select(['id', 'name'])
              .where('id', 'in', ids)
              .execute()
          : [];
        const names = new Map(users.map((u) => [asText(u.id), asText(u.name)]));
        const coaches = profiles.map((p) => ({
          userId: asText(p.userId),
          ten: asText(p.tenVietTat) || (names.get(asText(p.userId)) ?? ''),
        }));
        const coachName = new Map(coaches.map((p) => [p.userId, p.ten]));
        const substitute = await substituteSwitchOf(q, lopId);
        return c.json({
          data: {
            lopId,
            // The substitute switch (E-06 PR2) and the class's main coach now, whose class rate it would pay.
            dayThayTheoLop: substitute?.bat ?? false,
            hlvLop: substitute?.hlvId ?? null,
            hlv: coaches,
            moc: rates.map((rate) => ({
              id: rate.id,
              userId: rate.userId,
              ten: coachName.get(rate.userId) ?? '',
              vaiTro: rate.vaiTro,
              ngayApDung: rate.ngayApDung,
              soTien: rate.soTien,
              nguoiGhi: names.get(rate.nguoiGhiId) ?? '',
              ghiLuc: rate.ghiLuc,
            })),
          },
        });
      },
    );

    router.post(
      '/thuLaoRieng/lop/them',
      declare('Add a class pay rate of a coach', 'addClassPayRate'),
      describeAudit({
        resource: 'eduThuLaoLop',
        action: 'add',
        resolveTargets: auditedTargets,
      }),
      needs('edu.luong', 'manage'),
      apiValidator('json', AddClassInput),
      async (c) => {
        const input = c.req.valid('json');
        const principal = currentUserId(c);
        const result = await executeIdempotentMutation<{
          id: number;
          lopId: number;
          vaiTro: string;
          ngayApDung: string;
          soTien: number | null;
        }>({
          connection: database.connection(),
          key: idempotencyKey(c),
          principal,
          operation: 'thuLaoRieng/lop/them',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          authorizeReplay: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          execute: async (transaction) => {
            const added = await addClassRate(transaction.query, {
              ...input,
              nguoiGhiId: principal,
            });
            return {
              id: added.id,
              lopId: added.lopId,
              vaiTro: added.vaiTro,
              ngayApDung: added.ngayApDung,
              soTien: added.soTien,
            };
          },
        });
        noteAudit(c, 'eduThuLaoLop', result.data.id);
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/thuLaoRieng/lop/dayThay',
      declare(
        'Turn on or off the class rate for a substitute of a class',
        'setClassSubstituteSwitch',
      ),
      describeAudit({
        resource: 'eduLop',
        action: 'substitutePay',
        resolveTargets: auditedTargets,
      }),
      needs('edu.luong', 'manage'),
      apiValidator('json', SwitchInput),
      async (c) => {
        const input = c.req.valid('json');
        const result = await executeIdempotentMutation<{
          lopId: number;
          bat: boolean;
        }>({
          connection: database.connection(),
          key: idempotencyKey(c),
          principal: currentUserId(c),
          operation: 'thuLaoRieng/lop/dayThay',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          authorizeReplay: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          execute: async (transaction) =>
            setSubstituteSwitch(transaction.query, input.lopId, input.bat),
        });
        noteAudit(c, 'eduLop', result.data.lopId);
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/thuLaoRieng/lop/go',
      declare(
        'Remove the latest class pay rate of a role',
        'removeClassPayRate',
      ),
      describeAudit({
        resource: 'eduThuLaoLop',
        action: 'remove',
        resolveTargets: auditedTargets,
      }),
      needs('edu.luong', 'manage'),
      apiValidator('json', RemoveInput),
      async (c) => {
        const { id } = c.req.valid('json');
        const result = await executeIdempotentMutation<{ id: number }>({
          connection: database.connection(),
          key: idempotencyKey(c),
          principal: currentUserId(c),
          operation: 'thuLaoRieng/lop/go',
          input: { id },
          authorize: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          authorizeReplay: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          execute: async (transaction) => {
            const removed = await removeLatestClassRate(transaction.query, id);
            return { id: removed.id };
          },
        });
        noteAudit(c, 'eduThuLaoLop', result.data.id);
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/thuLaoRieng/buoi/dong',
      declare(
        'Pay lines of a coach in a month, with the rate tier of each',
        'coachPayLines',
      ),
      needs('edu.luong', 'view'),
      apiValidator('json', LinesInput),
      async (c) => {
        const { thang, userId } = c.req.valid('json');
        const result = await payLinesOfMonth(
          database.connection().query,
          thang,
          userId,
        );
        return c.json({ data: { thang, userId, ...result } });
      },
    );

    router.post(
      '/thuLaoRieng/buoi/dat',
      declare(
        'Set the pay rate of a coach for one session',
        'setSessionPayRate',
      ),
      describeAudit({
        resource: 'eduThuLaoBuoi',
        action: 'set',
        // The reason is free text: it is kept on the row, never in the audit trail.
        redact: { fields: ['lyDo'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.luong', 'manage'),
      apiValidator('json', SetSessionInput),
      async (c) => {
        const input = c.req.valid('json');
        const principal = currentUserId(c);
        const result = await executeIdempotentMutation<{ id: number }>({
          connection: database.connection(),
          key: idempotencyKey(c),
          principal,
          operation: 'thuLaoRieng/buoi/dat',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          authorizeReplay: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          execute: async (transaction) =>
            setSessionRate(transaction.query, {
              ...input,
              nguoiGhiId: principal,
            }),
        });
        noteAudit(c, 'eduThuLaoBuoi', result.data.id);
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/thuLaoRieng/buoi/bo',
      declare(
        'Clear the pay rate of a coach for one session',
        'clearSessionPayRate',
      ),
      describeAudit({
        resource: 'eduThuLaoBuoi',
        action: 'clear',
        resolveTargets: auditedTargets,
      }),
      needs('edu.luong', 'manage'),
      apiValidator('json', SessionKey),
      async (c) => {
        const input = c.req.valid('json');
        const result = await executeIdempotentMutation<{ id: number }>({
          connection: database.connection(),
          key: idempotencyKey(c),
          principal: currentUserId(c),
          operation: 'thuLaoRieng/buoi/bo',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          authorizeReplay: async () => {
            await requiredPolicy(c, 'edu.luong', 'manage', 'eduChamCong');
          },
          execute: async (transaction) =>
            clearSessionRate(transaction.query, input),
        });
        noteAudit(c, 'eduThuLaoBuoi', result.data.id);
        return c.json({ data: result.data });
      },
    );

    return new Hono().route('/', router);
  }),
];
