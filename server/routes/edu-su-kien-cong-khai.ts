import { describeAudit } from '@nocobase/audit';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { concurrencyServiceToken } from '@nocobase/app-plugin-concurrency/server';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponses,
  apiValidator,
  ApiError,
  dataResponse,
  defineApiRoutes,
  describeRoute,
  getClientAddress,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';
import type { MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { PHIEN_BAN_DIEU_KHOAN } from '../../shared/edu-tiep-nhan.js';
import { createRateLimiter, envInt } from '../edu/gioi-han.js';
import { asText, normalizePhone } from '../edu/names.js';
import { todayVn } from '../edu/so-du.js';
import { guestKey, isOpenFor, publicName, seatsTaken } from '../edu/su-kien.js';
import { findRegistration, readSeats, register } from '../edu/su-kien-ghi.js';
import { receiveRegistration, UNKNOWN_CLIENT } from '../edu/tiep-nhan.js';
import { eduError, type EduEnv } from './edu-support.js';
import { EVENT_LOCK, GuestFields, presentEvent } from './edu-su-kien.js';

/**
 * The public side of the events (D2-10a), with no session: `GET /suKien/congKhai` lists the events the club chose to
 * show, and `POST /suKien/dangKyCongKhai` registers a guest through the intake gate (`nguon: su_kien`).
 *
 * **Off by default**: both answer as closed until the deployment sets `EDU_EVENT_PUBLIC_PAGE` to `1` or `true`. The list
 * names only people who agreed (a student: the consent `xep_hang_cong_khai`; a guest: the box on the form), as initials
 * and call name, with no age, branch of the child or contact. The answer to a registration is the same for a new one, a
 * repeat and a waiting one, so nobody can probe who registered.
 */
const WINDOW_MS = 10 * 60_000;
const perClient = createRateLimiter(
  envInt('EDU_EVENT_PUBLIC_RATE_IP', 20),
  WINDOW_MS,
);
const perPhone = createRateLimiter(
  envInt('EDU_EVENT_PUBLIC_RATE_PHONE', 5),
  WINDOW_MS,
);
const readers = createRateLimiter(
  envInt('EDU_EVENT_PUBLIC_RATE_READ', 120),
  WINDOW_MS,
);

export const eventPageOn = (): boolean =>
  ['1', 'true'].includes(
    (process.env.EDU_EVENT_PUBLIC_PAGE ?? '').trim().toLowerCase(),
  );

const PublicInput = GuestFields.extend({
  suKienId: z.coerce.number().int().positive(),
  dongY: z.literal(true),
  phienBanDieuKhoan: z.literal(PHIEN_BAN_DIEU_KHOAN),
  congKhaiTen: z.boolean().default(false),
  /** A honeypot: a person never sees it, a bot fills it. */
  website: z.string().max(200).optional(),
});

const rateLimited = () =>
  new ApiError({
    status: 'RESOURCE_EXHAUSTED',
    reason: 'EDU_INTAKE_RATE_LIMITED',
    domain: 'edu',
    message: 'Too many requests; try again later.',
  });

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const database = app.container.resolve(databaseManagerToken);
    const concurrency = app.container.resolve(concurrencyServiceToken);
    const router = new Hono<EduEnv>();
    const callerAddress = (c: Parameters<typeof getClientAddress>[0]): string =>
      auth.clientAddress(c.req.raw, getClientAddress(c)) ?? UNKNOWN_CLIENT;

    router.use('/suKien/dangKyCongKhai', bodyLimit({ maxSize: 4 * 1024 }));

    /** The names a public list may show for one event. */
    const publicNames = async (suKienId: number): Promise<string[]> => {
      const query = database.connection().query;
      const rows = await query
        .selectFrom('eduSuKienDangKy')
        .select(['hocVienId', 'hoTenThamGia', 'congKhaiTen'])
        .where('suKienId', '=', suKienId)
        .where('trangThai', 'in', ['xac_nhan', 'da_den'])
        .orderBy('createdAt', 'asc')
        .execute();
      const studentIds = rows.flatMap((row) =>
        row.hocVienId == null ? [] : [Number(row.hocVienId)],
      );
      const agreed = studentIds.length
        ? await query
            .selectFrom('eduDongY')
            .select('hocVienId')
            .where('hocVienId', 'in', studentIds)
            .where('mucDich', '=', 'xep_hang_cong_khai')
            .where('dongY', '=', true)
            .where('rutLaiLuc', 'is', null)
            .execute()
        : [];
      const allowed = new Set(agreed.map((row) => Number(row.hocVienId)));
      const students = allowed.size
        ? await query
            .selectFrom('eduHocVien')
            .select(['id', 'hoTen'])
            .where('id', 'in', [...allowed])
            .execute()
        : [];
      const nameOf = new Map(
        students.map((row) => [Number(row.id), asText(row.hoTen)]),
      );
      return rows.flatMap((row) => {
        const name =
          row.hocVienId == null
            ? row.congKhaiTen
              ? asText(row.hoTenThamGia)
              : ''
            : (nameOf.get(Number(row.hocVienId)) ?? '');
        return name ? [publicName(name)] : [];
      });
    };

    router.get(
      '/suKien/congKhai',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'The events open to the public, when the page is on',
        operationId: 'listPublicEvents',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      async (c) => {
        c.header('cache-control', 'no-store');
        if (!eventPageOn()) return c.json({ data: { bat: false } });
        if (!readers.hit(callerAddress(c))) throw rateLimited();
        const today = todayVn();
        const query = database.connection().query;
        const rows = await query
          .selectFrom('eduSuKien')
          .selectAll()
          .where('choCongKhai', '=', true)
          .where('trangThai', '!=', 'huy')
          .where('ngay', '>=', today)
          .orderBy('ngay', 'asc')
          .limit(20)
          .execute();
        const events = [];
        for (const row of rows) {
          const event = presentEvent(row);
          const taken = seatsTaken(await readSeats(query, event.id));
          events.push({
            id: event.id,
            ten: event.ten,
            loai: event.loai,
            ngay: event.ngay,
            gio: event.gio,
            diaDiem: event.diaDiem,
            moTa: event.moTa,
            conCho: Math.max(0, event.sucChua - taken),
            nhanDangKy: isOpenFor(event, today, true),
            danhSach: await publicNames(event.id),
          });
        }
        return c.json({
          data: {
            bat: true,
            phienBanDieuKhoan: PHIEN_BAN_DIEU_KHOAN,
            suKien: events,
          },
        });
      },
    );

    const closedUnlessOn: MiddlewareHandler<EduEnv> = async (_c, next) => {
      if (!eventPageOn()) {
        throw new ApiError({
          status: 'NOT_FOUND',
          reason: 'EDU_INTAKE_PUBLIC_OFF',
          domain: 'edu',
          message: 'This page is not open.',
        });
      }
      await next();
    };

    router.post(
      '/suKien/dangKyCongKhai',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Register a guest for a public event',
        operationId: 'registerForPublicEvent',
        responses: {
          '200': dataResponse(z.object({ ok: z.boolean() })),
          ...apiErrorResponses,
        },
      }),
      describeAudit({
        resource: 'eduSuKienDangKy',
        action: 'registerForPublicEvent',
        redact: {
          fields: ['hoTen', 'soDienThoai', 'hoTenThamGia', 'namSinh'],
        },
      }),
      closedUnlessOn,
      apiValidator('json', PublicInput),
      async (c) => {
        const input = c.req.valid('json');
        if (input.website) return c.json({ data: { ok: true } });
        const phone = normalizePhone(input.soDienThoai);
        if (!perClient.hit(callerAddress(c)) || !perPhone.hit(phone))
          throw rateLimited();
        if (!/^0\d{8,10}$/u.test(phone))
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_INVALID_PHONE',
            'The phone number is not valid.',
            'soDienThoai',
          );
        const executor = await (
          await concurrency.getManager()
        ).createSynchronous(EVENT_LOCK);
        await executor.run(() =>
          database.transaction(async (connection) => {
            const row = await connection.query
              .selectFrom('eduSuKien')
              .selectAll()
              .where('id', '=', input.suKienId)
              .where('choCongKhai', '=', true)
              .executeTakeFirst();
            if (!row)
              throw eduError(
                'NOT_FOUND',
                'EDU_EVENT_NOT_FOUND',
                'Event not found.',
              );
            const event = presentEvent(row);
            if (!isOpenFor(event, todayVn(), true))
              throw eduError(
                'FAILED_PRECONDITION',
                'EDU_EVENT_CLOSED',
                'Registration for this event is closed.',
              );
            const khoaTrung = guestKey(phone, input.hoTenThamGia);
            if (await findRegistration(connection.query, event.id, khoaTrung))
              return;
            const intake = await receiveRegistration(
              connection.query,
              {
                hoTen: input.hoTen,
                soDienThoai: phone,
                nguon: 'su_kien',
                dongY: true,
                phienBanDieuKhoan: input.phienBanDieuKhoan,
                trangDich: '/su-kien-dang-ky',
              },
              {
                coSoId: event.coSoId,
                consent: true,
                kenh: 'su_kien',
                note: `[Sự kiện] ${event.ten}`.slice(0, 500),
              },
            );
            await register(connection.query, {
              suKienId: event.id,
              coSoId: event.coSoId,
              capacity: event.sucChua,
              khoaTrung,
              soNguoi: 1,
              hocVienId: null,
              lienHeId: intake.kind === 'repeat' ? null : intake.lienHeId,
              hoTenThamGia: input.hoTenThamGia,
              namSinh: input.namSinh ?? null,
              fideId: null,
              congKhaiTen: input.congKhaiTen,
              nguoiTaoId: 'system:su-kien',
            });
          }),
        );
        return c.json({ data: { ok: true } });
      },
    );

    return new Hono().route('/', router);
  }),
];
