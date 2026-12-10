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
import { databaseManagerToken, type RepositoryPolicy } from '@nocobase/db';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  DANG_KY_DA_DEN,
  DANG_KY_HUY,
  DANG_KY_XAC_NHAN,
  KHACH_DA_AN,
  SU_KIEN_LOAI,
  SU_KIEN_SO_NGUOI_TOI_DA,
  SU_KIEN_SUC_CHUA_TOI_DA,
  SU_KIEN_TRANG_THAI,
} from '../../shared/edu-su-kien.js';
import { toCsv } from '../edu/csv.js';
import { asText, normalizePhone } from '../edu/names.js';
import { todayVn } from '../edu/so-du.js';
import {
  guestKey,
  guestPurgeBefore,
  isOpenFor,
  seatsTaken,
  studentKey,
} from '../edu/su-kien.js';
import { promoteWaiting, readSeats, register } from '../edu/su-kien-ghi.js';
import { receiveRegistration } from '../edu/tiep-nhan.js';
import { buildTrf } from '../edu/trf.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  optionalPolicy,
  policyOf,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * Events with seats (D2-10a): `/suKien/danhSach`, `/chiTiet`, `/luu`, `/dangKy`, `/huy`, `/checkIn`, `/xuatCsv` and
 * `/donKhach` (clears the personal data of guests a year after the event). The public page is in
 * `edu-su-kien-cong-khai.ts` and is off unless the deployment turns it on.
 */
export const EVENT_LOCK = 'edu:su-kien';

const Id = z.coerce.number().int().positive();
const Day = z.iso.date();

const SaveInput = z.object({
  id: Id.optional(),
  coSoId: Id,
  ten: z.string().trim().min(1).max(191),
  loai: z.enum(SU_KIEN_LOAI),
  ngay: Day,
  gio: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/u)
    .nullish(),
  diaDiem: z.string().trim().max(191).nullish(),
  moTa: z.string().trim().max(1000).nullish(),
  sucChua: z.number().int().min(1).max(SU_KIEN_SUC_CHUA_TOI_DA),
  hanDangKy: Day.nullish(),
  hanKhach: Day.nullish(),
  trangThai: z.enum(SU_KIEN_TRANG_THAI).default('mo'),
  choCongKhai: z.boolean().default(false),
});

export const GuestFields = z.object({
  hoTen: z.string().trim().min(1).max(191),
  soDienThoai: z.string().trim().min(8).max(20),
  hoTenThamGia: z.string().trim().min(1).max(191),
  namSinh: z.number().int().min(1900).max(2100).optional(),
});

const RegisterInput = z.object({
  suKienId: Id,
  hocVienId: Id.optional(),
  khach: GuestFields.optional(),
  fideId: z
    .string()
    .trim()
    .regex(/^\d{4,12}$/u)
    .optional(),
  soNguoi: z.number().int().min(1).max(SU_KIEN_SO_NGUOI_TOI_DA).default(1),
  congKhaiTen: z.boolean().default(false),
  dongY: z.boolean().optional(),
});

const EventInput = z.object({ suKienId: Id });
const IdInput = z.object({ id: Id });
const CheckInInput = z.object({ id: Id, den: z.boolean() });

type Row = Record<string, unknown>;
interface Reader {
  findOne(arg: unknown): Promise<Row | null | undefined>;
  findMany(arg: unknown): Promise<Row[]>;
}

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

const eventNotFound = () =>
  eduError('NOT_FOUND', 'EDU_EVENT_NOT_FOUND', 'Event not found.');
const registrationNotFound = () =>
  eduError(
    'NOT_FOUND',
    'EDU_REGISTRATION_NOT_FOUND',
    'Registration not found.',
  );

const nullable = (value: unknown): string | null =>
  value === null || value === undefined || value === '' ? null : asText(value);

export function presentEvent(row: Row) {
  return {
    id: Number(row.id),
    coSoId: Number(row.coSoId),
    ten: asText(row.ten),
    loai: asText(row.loai),
    ngay: asText(row.ngay),
    gio: nullable(row.gio),
    diaDiem: nullable(row.diaDiem),
    moTa: nullable(row.moTa),
    sucChua: Number(row.sucChua),
    hanDangKy: nullable(row.hanDangKy),
    hanKhach: nullable(row.hanKhach),
    trangThai: asText(row.trangThai),
    choCongKhai: row.choCongKhai === true || row.choCongKhai === 1,
  };
}

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const concurrency = app.container.resolve(concurrencyServiceToken);
    const router = new Hono<EduEnv>();

    for (const path of [
      '/suKien/danhSach',
      '/suKien/chiTiet',
      '/suKien/luu',
      '/suKien/dangKy',
      '/suKien/huy',
      '/suKien/checkIn',
      '/suKien/xuatCsv',
      '/suKien/xuatTrf',
      '/suKien/donKhach',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 8 * 1024 }),
      );
    }

    const locked = async <T>(run: () => Promise<T>): Promise<T> =>
      (
        await (await concurrency.getManager()).createSynchronous(EVENT_LOCK)
      ).run(run);

    const readEvent = async (policy: RepositoryPolicy, id: number) => {
      const repository = database
        .repository('eduSuKien')
        .withPolicy(policy) as unknown as Reader;
      const row = await repository.findOne({ filter: { id } });
      if (!row) throw eventNotFound();
      return presentEvent(row);
    };

    const readRegistration = async (policy: RepositoryPolicy, id: number) => {
      const repository = database
        .repository('eduSuKienDangKy')
        .withPolicy(policy) as unknown as Reader;
      const row = await repository.findOne({ filter: { id } });
      if (!row) throw registrationNotFound();
      return row;
    };

    /** The registrations of an event with the names of who comes; the phone of the family only when asked for. */
    const participants = async (suKienId: number, withPhone: boolean) => {
      const query = database.connection().query;
      const rows = await query
        .selectFrom('eduSuKienDangKy')
        .selectAll()
        .where('suKienId', '=', suKienId)
        .orderBy('createdAt', 'asc')
        .orderBy('id', 'asc')
        .execute();
      const studentIds = rows.flatMap((row) =>
        row.hocVienId == null ? [] : [Number(row.hocVienId)],
      );
      const students = studentIds.length
        ? await query
            .selectFrom('eduHocVien')
            .select(['id', 'hoTen', 'namSinh'])
            .where('id', 'in', studentIds)
            .execute()
        : [];
      const studentOf = new Map(students.map((row) => [Number(row.id), row]));
      const phoneOfStudent = new Map<number, string>();
      const phoneOfContact = new Map<number, string>();
      if (withPhone) {
        if (studentIds.length) {
          const links = await query
            .selectFrom('eduHocVienPhuHuynh')
            .innerJoin(
              'eduPhuHuynh',
              'eduPhuHuynh.id',
              'eduHocVienPhuHuynh.phuHuynhId',
            )
            .select([
              'eduHocVienPhuHuynh.hocVienId as hocVienId',
              'eduHocVienPhuHuynh.lienHeChinh as lienHeChinh',
              'eduPhuHuynh.soDienThoai as soDienThoai',
            ])
            .where('eduHocVienPhuHuynh.hocVienId', 'in', studentIds)
            .execute();
          for (const link of links) {
            const id = Number(link.hocVienId);
            if (!phoneOfStudent.has(id) || link.lienHeChinh)
              phoneOfStudent.set(id, asText(link.soDienThoai));
          }
        }
        const contactIds = rows.flatMap((row) =>
          row.lienHeId == null ? [] : [Number(row.lienHeId)],
        );
        const contacts = contactIds.length
          ? await query
              .selectFrom('eduLienHe')
              .select(['id', 'soDienThoai'])
              .where('id', 'in', contactIds)
              .execute()
          : [];
        for (const contact of contacts)
          phoneOfContact.set(Number(contact.id), asText(contact.soDienThoai));
      }
      return rows.map((row) => {
        const hocVienId = row.hocVienId == null ? null : Number(row.hocVienId);
        const student = hocVienId ? studentOf.get(hocVienId) : undefined;
        return {
          id: Number(row.id),
          hocVienId,
          laKhach: hocVienId === null,
          hoTen: student ? asText(student.hoTen) : asText(row.hoTenThamGia),
          namSinh: student
            ? Number(student.namSinh)
            : row.namSinh == null
              ? null
              : Number(row.namSinh),
          fideId: nullable(row.fideId),
          soNguoi: Number(row.soNguoi),
          trangThai: asText(row.trangThai),
          ...(withPhone
            ? {
                soDienThoai: hocVienId
                  ? (phoneOfStudent.get(hocVienId) ?? null)
                  : (phoneOfContact.get(Number(row.lienHeId)) ?? null),
              }
            : {}),
        };
      });
    };

    router.post(
      '/suKien/danhSach',
      declare('List the events', 'listEvents'),
      needs('edu.suKien', 'view'),
      async (c) => {
        const repository = database
          .repository('eduSuKien')
          .withPolicy(policyOf(c, 'eduSuKien')) as unknown as Reader;
        const rows = await repository.findMany({
          sort: [{ field: 'ngay', direction: 'desc' }],
          limit: 100,
        });
        const events = [];
        for (const row of rows) {
          const event = presentEvent(row);
          const seats = await readSeats(database.connection().query, event.id);
          events.push({
            ...event,
            daNhan: seatsTaken(seats),
            choSuat: seats
              .filter((seat) => seat.trangThai === 'cho_suat')
              .reduce((sum, seat) => sum + seat.soNguoi, 0),
          });
        }
        return c.json({ data: { suKien: events } });
      },
    );

    router.post(
      '/suKien/chiTiet',
      declare('Read one event and who registered', 'readEvent'),
      needs('edu.suKien', 'view'),
      apiValidator('json', EventInput),
      async (c) => {
        const { suKienId } = c.req.valid('json');
        const event = await readEvent(policyOf(c, 'eduSuKien'), suKienId);
        // A coach checks people in and never sees a phone: only who manages events does.
        const manage = await optionalPolicy(
          c,
          'edu.suKien',
          'manage',
          'eduSuKien',
        );
        const manages =
          manage !== undefined &&
          (await (
            database
              .repository('eduSuKien')
              .withPolicy(manage) as unknown as Reader
          ).findOne({ filter: { id: suKienId } })) != null;
        return c.json({
          data: {
            suKien: event,
            dangKy: await participants(suKienId, manages),
          },
        });
      },
    );

    router.post(
      '/suKien/luu',
      declare('Create or change an event', 'saveEvent'),
      describeAudit({
        resource: 'eduSuKien',
        action: 'saveEvent',
        resolveTargets: auditedTargets,
      }),
      needs('edu.suKien', 'manage'),
      apiValidator('json', SaveInput),
      async (c) => {
        const { id, ...input } = c.req.valid('json');
        const policy = policyOf(c, 'eduSuKien');
        const userId = currentUserId(c);
        const values = {
          ...input,
          gio: input.gio || null,
          diaDiem: input.diaDiem || null,
          moTa: input.moTa || null,
          hanDangKy: input.hanDangKy ?? null,
          hanKhach: input.hanKhach ?? null,
        };
        const saved = await locked(() =>
          database.transaction(async (connection) => {
            const repository = connection
              .repository('eduSuKien')
              .withPolicy(policy);
            const reader = repository as unknown as Reader;
            if (id) {
              if (!(await reader.findOne({ filter: { id } })))
                throw eventNotFound();
              await connection.query
                .updateTable('eduSuKien')
                .set(values)
                .where('id', '=', id)
                .execute();
              // Moving an event to a branch outside the caller's scope is refused (and rolled back).
              if (!(await reader.findOne({ filter: { id } })))
                throw eduError(
                  'PERMISSION_DENIED',
                  'EDU_OUT_OF_SCOPE',
                  'You may not run an event there.',
                );
              await connection.query
                .updateTable('eduSuKienDangKy')
                .set({ coSoId: input.coSoId })
                .where('suKienId', '=', id)
                .execute();
              // More seats: those waiting come in.
              if (input.trangThai !== 'huy')
                await promoteWaiting(connection.query, id, input.sucChua);
              return id;
            }
            await connection.query
              .insertInto('eduSuKien')
              .values({ ...values, nguoiTaoId: userId, createdAt: new Date() })
              .execute();
            const made = await connection.query
              .selectFrom('eduSuKien')
              .select('id')
              .where('nguoiTaoId', '=', userId)
              .orderBy('id', 'desc')
              .executeTakeFirstOrThrow();
            const newId = Number(made.id);
            if (!(await reader.findOne({ filter: { id: newId } })))
              throw eduError(
                'PERMISSION_DENIED',
                'EDU_OUT_OF_SCOPE',
                'You may not run an event there.',
              );
            return newId;
          }),
        );
        noteAudit(c, 'eduSuKien', saved);
        return c.json({ data: { id: saved } });
      },
    );

    router.post(
      '/suKien/dangKy',
      declare('Register somebody for an event', 'registerForEvent'),
      describeAudit({
        resource: 'eduSuKienDangKy',
        action: 'registerForEvent',
        redact: { fields: ['khach', 'fideId'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.suKien', 'manage'),
      apiValidator('json', RegisterInput),
      async (c) => {
        const input = c.req.valid('json');
        if ((input.hocVienId === undefined) === (input.khach === undefined)) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_REGISTRATION_WHO',
            'Choose a student, or fill in a guest.',
            'hocVienId',
          );
        }
        if (input.khach && input.dongY !== true) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_CONSENT_REQUIRED',
            'The family must agree that the club keeps these details.',
            'dongY',
          );
        }
        const eventPolicy = policyOf(c, 'eduSuKien');
        const userId = currentUserId(c);
        // Resolved before the transaction opens.
        const studentPolicy = input.hocVienId
          ? await requiredPolicy(c, 'edu.hocVien', 'view', 'eduHocVien')
          : undefined;
        const result = await locked(async () => {
          const event = await readEvent(eventPolicy, input.suKienId);
          if (!isOpenFor(event, todayVn(), input.khach !== undefined)) {
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_EVENT_CLOSED',
              'Registration for this event is closed.',
            );
          }
          if (studentPolicy) {
            const repository = database
              .repository('eduHocVien')
              .withPolicy(studentPolicy) as unknown as Reader;
            if (
              !(await repository.findOne({ filter: { id: input.hocVienId } }))
            )
              throw eduError(
                'NOT_FOUND',
                'EDU_STUDENT_NOT_FOUND',
                'Student not found.',
              );
          }
          return database.transaction(async (connection) => {
            let lienHeId: number | null = null;
            let khoaTrung: string;
            const guest = input.khach;
            if (guest) {
              const phone = normalizePhone(guest.soDienThoai);
              if (!/^0\d{8,10}$/u.test(phone))
                throw eduError(
                  'INVALID_ARGUMENT',
                  'EDU_INVALID_PHONE',
                  'The phone number is not valid.',
                  'soDienThoai',
                );
              khoaTrung = guestKey(phone, guest.hoTenThamGia);
              const intake = await receiveRegistration(
                connection.query,
                {
                  hoTen: guest.hoTen,
                  soDienThoai: phone,
                  nguon: 'su_kien',
                  dongY: true,
                },
                {
                  coSoId: event.coSoId,
                  consent: true,
                  kenh: 'su_kien',
                  note: `[Sự kiện] ${event.ten}`.slice(0, 500),
                },
              );
              lienHeId = intake.kind === 'repeat' ? null : intake.lienHeId;
            } else {
              khoaTrung = studentKey(input.hocVienId as number);
            }
            return register(connection.query, {
              suKienId: event.id,
              coSoId: event.coSoId,
              capacity: event.sucChua,
              khoaTrung,
              soNguoi: input.soNguoi,
              hocVienId: input.hocVienId ?? null,
              lienHeId,
              hoTenThamGia: guest?.hoTenThamGia ?? null,
              namSinh: guest?.namSinh ?? null,
              fideId: input.fideId ?? null,
              congKhaiTen: guest ? input.congKhaiTen : false,
              nguoiTaoId: userId,
            });
          });
        });
        noteAudit(c, 'eduSuKienDangKy', result.id);
        return c.json({ data: result }, 201);
      },
    );

    router.post(
      '/suKien/huy',
      declare('Cancel a registration', 'cancelEventRegistration'),
      describeAudit({
        resource: 'eduSuKienDangKy',
        action: 'cancelEventRegistration',
        resolveTargets: auditedTargets,
      }),
      needs('edu.suKien', 'manage'),
      apiValidator('json', IdInput),
      async (c) => {
        const { id } = c.req.valid('json');
        const policy = policyOf(c, 'eduSuKienDangKy');
        const promoted = await locked(async () => {
          const row = await readRegistration(policy, id);
          if (asText(row.trangThai) === DANG_KY_HUY) return 0;
          return database.transaction(async (connection) => {
            await connection.query
              .updateTable('eduSuKienDangKy')
              .set({ trangThai: DANG_KY_HUY })
              .where('id', '=', id)
              .execute();
            const event = await connection.query
              .selectFrom('eduSuKien')
              .select(['sucChua', 'trangThai'])
              .where('id', '=', Number(row.suKienId))
              .executeTakeFirstOrThrow();
            return asText(event.trangThai) === 'huy'
              ? 0
              : promoteWaiting(
                  connection.query,
                  Number(row.suKienId),
                  Number(event.sucChua),
                );
          });
        });
        noteAudit(c, 'eduSuKienDangKy', id);
        return c.json({ data: { id, duocVao: promoted } });
      },
    );

    router.post(
      '/suKien/checkIn',
      declare('Mark that somebody arrived', 'checkInEventRegistration'),
      describeAudit({
        resource: 'eduSuKienDangKy',
        action: 'checkInEventRegistration',
        resolveTargets: auditedTargets,
      }),
      needs('edu.suKien', 'checkIn'),
      apiValidator('json', CheckInInput),
      async (c) => {
        const { id, den } = c.req.valid('json');
        const policy = policyOf(c, 'eduSuKienDangKy');
        await locked(async () => {
          const row = await readRegistration(policy, id);
          const status = asText(row.trangThai);
          if (status !== DANG_KY_XAC_NHAN && status !== DANG_KY_DA_DEN) {
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_REGISTRATION_NOT_CONFIRMED',
              'Only a confirmed registration can be checked in.',
            );
          }
          await database
            .connection()
            .query.updateTable('eduSuKienDangKy')
            .set({ trangThai: den ? DANG_KY_DA_DEN : DANG_KY_XAC_NHAN })
            .where('id', '=', id)
            .execute();
        });
        noteAudit(c, 'eduSuKienDangKy', id);
        return c.json({ data: { id, den } });
      },
    );

    router.post(
      '/suKien/xuatCsv',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Export who registered for an event as CSV',
        operationId: 'exportEventRegistrations',
        responses: {
          '200': { description: 'A CSV file' },
          ...apiErrorResponses,
        },
      }),
      needs('edu.suKien', 'manage'),
      apiValidator('json', EventInput),
      async (c) => {
        const { suKienId } = c.req.valid('json');
        await readEvent(policyOf(c, 'eduSuKien'), suKienId);
        const userId = currentUserId(c);
        const rows = (await participants(suKienId, true)).filter(
          (row) => row.trangThai !== DANG_KY_HUY,
        );
        await database
          .connection()
          .query.insertInto('eduXuatDuLieuNhatKy')
          .values({
            userId,
            loai: 'su_kien_csv',
            boLoc: { suKienId },
            soDong: rows.length,
            createdAt: new Date(),
          })
          .execute();
        return new Response(
          toCsv(
            [
              'ho_ten',
              'nam_sinh',
              'so_dien_thoai',
              'so_nguoi',
              'trang_thai',
              'fide_id',
              'khach',
            ],
            rows.map((row) => [
              row.hoTen,
              row.namSinh,
              row.soDienThoai ?? '',
              row.soNguoi,
              row.trangThai,
              row.fideId,
              row.laKhach ? 'x' : '',
            ]),
          ),
          {
            headers: {
              'content-type': 'text/csv; charset=utf-8',
              'content-disposition': `attachment; filename="su-kien-${suKienId}.csv"`,
              'cache-control': 'no-store',
            },
          },
        );
      },
    );

    // The players for the pairing software (D2-10b): the confirmed ones only, one per registration.
    router.post(
      '/suKien/xuatTrf',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Export the confirmed players of an event as a TRF file',
        operationId: 'exportEventTrf',
        responses: {
          '200': { description: 'A TRF-16 text file' },
          ...apiErrorResponses,
        },
      }),
      needs('edu.suKien', 'manage'),
      apiValidator('json', EventInput),
      async (c) => {
        const { suKienId } = c.req.valid('json');
        const event = await readEvent(policyOf(c, 'eduSuKien'), suKienId);
        const userId = currentUserId(c);
        const players = (await participants(suKienId, false)).filter(
          (row) =>
            row.trangThai === DANG_KY_XAC_NHAN ||
            row.trangThai === DANG_KY_DA_DEN,
        );
        if (players.length === 0) {
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_EVENT_NO_PLAYER',
            'Nobody is confirmed yet.',
          );
        }
        await database
          .connection()
          .query.insertInto('eduXuatDuLieuNhatKy')
          .values({
            userId,
            loai: 'su_kien_trf',
            boLoc: { suKienId },
            soDong: players.length,
            createdAt: new Date(),
          })
          .execute();
        return new Response(buildTrf(event, players), {
          headers: {
            'content-type': 'text/plain; charset=utf-8',
            'content-disposition': `attachment; filename="su-kien-${suKienId}.trf"`,
            'cache-control': 'no-store',
          },
        });
      },
    );

    // Nothing runs this by itself: a person asks for it.
    router.post(
      '/suKien/donKhach',
      declare(
        'Clear the personal data of guests of events more than a year old',
        'purgeEventGuests',
      ),
      describeAudit({ resource: 'eduSuKien', action: 'purgeEventGuests' }),
      needs('edu.suKien', 'manage'),
      async (c) => {
        const repository = database
          .repository('eduSuKienDangKy')
          .withPolicy(policyOf(c, 'eduSuKienDangKy')) as unknown as Reader;
        const query = database.connection().query;
        const old = await query
          .selectFrom('eduSuKien')
          .select('id')
          .where('ngay', '<', guestPurgeBefore(todayVn()))
          .execute();
        let cleared = 0;
        for (const event of old) {
          const candidates = await query
            .selectFrom('eduSuKienDangKy')
            .select(['id', 'hoTenThamGia'])
            .where('suKienId', '=', Number(event.id))
            .where('hocVienId', 'is', null)
            .execute();
          for (const row of candidates) {
            if (asText(row.hoTenThamGia) === KHACH_DA_AN) continue;
            const id = Number(row.id);
            if (!(await repository.findOne({ filter: { id } }))) continue;
            await query
              .updateTable('eduSuKienDangKy')
              .set({
                hoTenThamGia: KHACH_DA_AN,
                namSinh: null,
                fideId: null,
                lienHeId: null,
                congKhaiTen: false,
                khoaTrung: `an:${id}`,
              })
              .where('id', '=', id)
              .execute();
            cleared += 1;
          }
        }
        return c.json({ data: { daAn: cleared } });
      },
    );

    return new Hono().route('/', router);
  }),
];
