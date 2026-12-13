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

import { asText } from '../edu/names.js';
import { isCalendarDay, todayVn } from '../edu/so-du.js';
import { substitutesOf, tierBookFor } from '../edu/thu-lao-ba-bac.js';
import { addMilestone, removeLatestMilestone } from '../edu/thu-lao-moc-ghi.js';
import {
  lastDayOf,
  milestonesOf,
  rateBookOf,
  rateBookUpTo,
} from '../edu/thu-lao-moc.js';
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
 * Pay of the coaches for a month (DS-61 phase F): for every profile, the sessions it taught that month (taken
 * attendance, `trangThai = da_diem_danh`), each at the rate in force on its day (E-05: a milestone, else the profile).
 * Only who holds `edu.hoSoGv` (the administrator) may ask. The answer holds the account name, counts and sums in dong.
 */
const MonthInput = z.object({
  thang: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/u),
});

/**
 * Pay-rate milestones (E-05 PR2): `POST /hoSoGv/mocThuLao/danhSach {userId}` lists the milestones of a coach with the
 * rates in force today (`edu.hoSoGv` `view`); `/hoSoGv/mocThuLao/them {userId, vaiTro, ngayApDung, soTien}` adds one and
 * `/hoSoGv/mocThuLao/go {id}` removes the latest of a role (`edu.hoSoGv` `manage`), both under an `Idempotency-Key`. The
 * rules are in `server/edu/thu-lao-moc-ghi.ts`. Rates are the administrator's: a coach holds neither action.
 */
const CoachInput = z.object({ userId: z.string().trim().min(1).max(64) });
const AddInput = CoachInput.extend({
  vaiTro: z.enum(['chinh', 'tro_giang']),
  ngayApDung: z.string().refine(isCalendarDay, 'A day YYYY-MM-DD.'),
  soTien: z.number().int().min(0).max(100_000_000),
});
const RemoveInput = z.object({ id: z.number().int().positive() });

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use(
      '/hoSoGv/*',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 4 * 1024 }),
    );
    router.post(
      '/hoSoGv/thuLao',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Pay of the coaches for a month',
        operationId: 'coachPay',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.hoSoGv', 'view'),
      apiValidator('json', MonthInput),
      async (c) => {
        const { thang } = c.req.valid('json');
        const q = database.connection().query;
        const profiles = await q
          .selectFrom('eduHoSoGv')
          .select(['userId', 'tenVietTat', 'thuLaoMotBuoi', 'thuLaoTroGiang'])
          .orderBy('id')
          .execute();
        const sessions = await q
          .selectFrom('eduBuoiHoc')
          .select(['id', 'lopId', 'hlvId', 'ngay'])
          .where('ngay', 'like', `${thang}-%`)
          .where('trangThai', '=', 'da_diem_danh')
          .where('hlvId', 'is not', null)
          .execute();
        // Each session at the rate in force on its day (E-05: a milestone, else the profile), after the rate of the
        // session and of its class (E-06), as the work record prices it.
        const monthEnd = lastDayOf(thang);
        const book = await rateBookUpTo(q, monthEnd);
        const tiers = await tierBookFor(
          q,
          sessions.map((row) => Number(row.id)),
          monthEnd,
        );
        const classOf = new Map(
          sessions.map((row) => [
            Number(row.id),
            row.lopId == null ? null : Number(row.lopId),
          ]),
        );
        // A substitute of a class whose switch is on (E-06 PR2) is priced as the work record prices it.
        const substitutes = await substitutesOf(
          q,
          sessions.map((row) => ({
            id: Number(row.id),
            lopId: row.lopId == null ? null : Number(row.lopId),
            hlvId: asText(row.hlvId),
            ngay: asText(row.ngay),
          })),
        );
        const profileOf = new Map(
          profiles.map((p) => [
            asText(p.userId),
            {
              thuLaoMotBuoi: Number(p.thuLaoMotBuoi),
              thuLaoTroGiang:
                p.thuLaoTroGiang == null ? null : Number(p.thuLaoTroGiang),
            },
          ]),
        );
        const dayOf = new Map(
          sessions.map((row) => [
            Number(row.id),
            asText(row.ngay).slice(0, 10),
          ]),
        );
        const taught = new Map<string, number>();
        const taughtMoney = new Map<string, number>();
        for (const row of sessions) {
          const userId = asText(row.hlvId);
          taught.set(userId, (taught.get(userId) ?? 0) + 1);
          taughtMoney.set(
            userId,
            (taughtMoney.get(userId) ?? 0) +
              (tiers.priceOf(
                {
                  userId,
                  vaiTro: 'chinh',
                  buoiHocId: Number(row.id),
                  lopId: classOf.get(Number(row.id)) ?? null,
                  ngay: dayOf.get(Number(row.id)) ?? '',
                  hlvLop: substitutes.get(Number(row.id)),
                },
                profileOf.get(userId),
              ).donGia ?? 0),
          );
        }
        // Assistants and co-teachers (D3-01b) of the sessions whose register was taken: counted apart, paid at their own rate.
        const takenIds = new Set(sessions.map((row) => Number(row.id)));
        const assisting = new Map<string, number>();
        const assistingMoney = new Map<string, number>();
        const assistants = await q
          .selectFrom('eduBuoiHocGiaoVien')
          .select(['buoiHocId', 'userId', 'ngay'])
          .where('ngay', 'like', `${thang}-%`)
          .where('vaiTro', '=', 'tro_giang')
          .execute();
        for (const row of assistants) {
          if (!takenIds.has(Number(row.buoiHocId))) continue;
          const userId = asText(row.userId);
          assisting.set(userId, (assisting.get(userId) ?? 0) + 1);
          assistingMoney.set(
            userId,
            (assistingMoney.get(userId) ?? 0) +
              (tiers.priceOf(
                {
                  userId,
                  vaiTro: 'tro_giang',
                  buoiHocId: Number(row.buoiHocId),
                  lopId: classOf.get(Number(row.buoiHocId)) ?? null,
                  ngay: asText(row.ngay).slice(0, 10),
                },
                profileOf.get(userId),
              ).donGia ?? 0),
          );
        }
        const ids = profiles.map((p) => asText(p.userId));
        const users = ids.length
          ? await q
              .selectFrom('user')
              .select(['id', 'name'])
              .where('id', 'in', ids)
              .execute()
          : [];
        const names = new Map(users.map((u) => [asText(u.id), asText(u.name)]));
        const rows = profiles.map((p) => {
          const userId = asText(p.userId);
          const profile = profileOf.get(userId);
          return {
            userId,
            ten: asText(p.tenVietTat) || (names.get(userId) ?? ''),
            soBuoi: taught.get(userId) ?? 0,
            // The rates in force on the last day of the month; the sums price each session at its own day.
            thuLaoMotBuoi: book.rateOn(userId, 'chinh', monthEnd, profile) ?? 0,
            tong: taughtMoney.get(userId) ?? 0,
            soBuoiTroGiang: assisting.get(userId) ?? 0,
            thuLaoTroGiang: book.rateOn(userId, 'tro_giang', monthEnd, profile),
            tongTroGiang: assistingMoney.get(userId) ?? 0,
          };
        });
        return c.json({
          data: {
            rows,
            tong: rows.reduce((sum, row) => sum + row.tong, 0),
            tongTroGiang: rows.reduce((sum, row) => sum + row.tongTroGiang, 0),
            // The pay of the coaches is made by the pay periods (L5); this month view is for reference only.
            thamKhao: true,
          },
        });
      },
    );

    const CoachSessionsInput = z.object({
      thang: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/u),
      userId: z.string().min(1),
    });

    router.post(
      '/hoSoGv/chiTietBuoiDay',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Sessions taught by a coach in a month',
        operationId: 'coachSessionsDetail',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.hoSoGv', 'view'),
      apiValidator('json', CoachSessionsInput),
      async (c) => {
        const { thang, userId } = c.req.valid('json');
        const q = database.connection().query;
        const sessions = await q
          .selectFrom('eduBuoiHoc')
          .select([
            'id',
            'lopId',
            'ngay',
            'gioBatDau',
            'gioKetThuc',
            'trangThai',
          ])
          .where('ngay', 'like', `${thang}-%`)
          .where('trangThai', '=', 'da_diem_danh')
          .where('hlvId', '=', userId)
          .orderBy('ngay', 'asc')
          .execute();
        // Sessions where the coach assisted or co-taught (D3-01b), with the role.
        const assisted = await q
          .selectFrom('eduBuoiHocGiaoVien')
          .select(['buoiHocId', 'vaiTro'])
          .where('userId', '=', userId)
          .where('ngay', 'like', `${thang}-%`)
          .execute();
        const roles = new Map(
          assisted.map((row) => [Number(row.buoiHocId), asText(row.vaiTro)]),
        );
        const assistedSessions = roles.size
          ? await q
              .selectFrom('eduBuoiHoc')
              .select([
                'id',
                'lopId',
                'ngay',
                'gioBatDau',
                'gioKetThuc',
                'trangThai',
              ])
              .where('id', 'in', [...roles.keys()])
              .where('trangThai', '=', 'da_diem_danh')
              .execute()
          : [];
        const shaped = (
          s: Record<string, unknown>,
          vaiTro: string,
        ): Record<string, unknown> & { vaiTro: string } => ({ ...s, vaiTro });
        const all = [
          ...sessions.map((s) => shaped(s, 'chinh')),
          ...assistedSessions.map((s) =>
            shaped(s, roles.get(Number(s.id)) ?? 'tro_giang'),
          ),
        ].sort((a, b) => asText(a.ngay).localeCompare(asText(b.ngay)));
        const lopIds = [
          ...new Set(all.map((s) => Number(s.lopId)).filter(Boolean)),
        ];
        const lops = lopIds.length
          ? await q
              .selectFrom('eduLop')
              .select(['id', 'ten', 'ma'])
              .where('id', 'in', lopIds)
              .execute()
          : [];
        const lopMap = new Map(lops.map((l) => [Number(l.id), asText(l.ten)]));
        const rows = all.map((s) => ({
          vaiTro: s.vaiTro,
          id: Number(s.id),
          lopId: Number(s.lopId),
          lopTen: lopMap.get(Number(s.lopId)) ?? '',
          ngay: asText(s.ngay),
          gioBatDau: asText(s.gioBatDau),
          gioKetThuc: asText(s.gioKetThuc),
          trangThai: asText(s.trangThai),
        }));
        return c.json({ data: { rows, thamKhao: true } });
      },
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
      '/hoSoGv/mocThuLao/danhSach',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Pay-rate milestones of a coach',
        operationId: 'coachRateMilestones',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.hoSoGv', 'view'),
      apiValidator('json', CoachInput),
      async (c) => {
        const { userId } = c.req.valid('json');
        const q = database.connection().query;
        const profile = await q
          .selectFrom('eduHoSoGv')
          .select(['thuLaoMotBuoi', 'thuLaoTroGiang'])
          .where('userId', '=', userId)
          .executeTakeFirst();
        if (!profile)
          throw eduError(
            'NOT_FOUND',
            'EDU_COACH_PROFILE_NOT_FOUND',
            'The coach has no profile.',
            'userId',
          );
        const moc = await milestonesOf(q, userId);
        const writers = [
          ...new Set(moc.flatMap((m) => (m.nguoiGhiId ? [m.nguoiGhiId] : []))),
        ];
        const users = writers.length
          ? await q
              .selectFrom('user')
              .select(['id', 'name'])
              .where('id', 'in', writers)
              .execute()
          : [];
        const names = new Map(users.map((u) => [asText(u.id), asText(u.name)]));
        const today = todayVn();
        const book = rateBookOf(moc);
        const stored = {
          thuLaoMotBuoi: Number(profile.thuLaoMotBuoi),
          thuLaoTroGiang:
            profile.thuLaoTroGiang == null
              ? null
              : Number(profile.thuLaoTroGiang),
        };
        return c.json({
          data: {
            userId,
            homNay: today,
            hienHanh: {
              chinh: book.rateOn(userId, 'chinh', today, stored),
              troGiang: book.rateOn(userId, 'tro_giang', today, stored),
            },
            moc: moc.map((m) => ({
              id: m.id,
              vaiTro: m.vaiTro,
              ngayApDung: m.ngayApDung,
              soTien: m.soTien,
              nguoiGhi: m.nguoiGhiId ? (names.get(m.nguoiGhiId) ?? '') : '',
              ghiLuc: m.ghiLuc,
            })),
          },
        });
      },
    );

    router.post(
      '/hoSoGv/mocThuLao/them',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Add a pay-rate milestone of a coach',
        operationId: 'addCoachRateMilestone',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      describeAudit({
        resource: 'eduThuLaoMoc',
        action: 'add',
        resolveTargets: auditedTargets,
      }),
      needs('edu.hoSoGv', 'manage'),
      apiValidator('json', AddInput),
      async (c) => {
        const input = c.req.valid('json');
        const principal = currentUserId(c);
        const result = await executeIdempotentMutation<{
          id: number;
          userId: string;
          vaiTro: string;
          ngayApDung: string;
          soTien: number;
        }>({
          connection: database.connection(),
          key: idempotencyKey(c),
          principal,
          operation: 'hoSoGv/mocThuLao/them',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.hoSoGv', 'manage', 'eduHoSoGv');
          },
          authorizeReplay: async () => {
            await requiredPolicy(c, 'edu.hoSoGv', 'manage', 'eduHoSoGv');
          },
          execute: async (transaction) => {
            const added = await addMilestone(
              transaction.query,
              { ...input, nguoiGhiId: principal },
              todayVn(),
            );
            return {
              id: added.id,
              userId: added.userId,
              vaiTro: added.vaiTro,
              ngayApDung: added.ngayApDung,
              soTien: added.soTien,
            };
          },
        });
        noteAudit(c, 'eduThuLaoMoc', result.data.id);
        return c.json({ data: result.data });
      },
    );

    router.post(
      '/hoSoGv/mocThuLao/go',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Remove the latest pay-rate milestone of a role',
        operationId: 'removeCoachRateMilestone',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      describeAudit({
        resource: 'eduThuLaoMoc',
        action: 'remove',
        resolveTargets: auditedTargets,
      }),
      needs('edu.hoSoGv', 'manage'),
      apiValidator('json', RemoveInput),
      async (c) => {
        const { id } = c.req.valid('json');
        const result = await executeIdempotentMutation<{ id: number }>({
          connection: database.connection(),
          key: idempotencyKey(c),
          principal: currentUserId(c),
          operation: 'hoSoGv/mocThuLao/go',
          input: { id },
          authorize: async () => {
            await requiredPolicy(c, 'edu.hoSoGv', 'manage', 'eduHoSoGv');
          },
          authorizeReplay: async () => {
            await requiredPolicy(c, 'edu.hoSoGv', 'manage', 'eduHoSoGv');
          },
          execute: async (transaction) => {
            const removed = await removeLatestMilestone(
              transaction.query,
              id,
              todayVn(),
            );
            return { id: removed.id };
          },
        });
        noteAudit(c, 'eduThuLaoMoc', result.data.id);
        return c.json({ data: result.data });
      },
    );
    return new Hono().route('/', router);
  }),
];
