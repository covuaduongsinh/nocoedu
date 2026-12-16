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
import { databaseManagerToken } from '@nocobase/db';
import { buildFilter } from '@nocobase/repository-input';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  HOC_THU_BOOKED,
  HOC_THU_CANCELLED,
  HOC_THU_DIEU_KHOAN,
  HOC_THU_TEN_DA_AN,
} from '../../shared/edu-hoc-thu.js';
import { anyOf } from '../edu/filters.js';
import { endAccessOnNewChild, withPortalLock } from '../edu/cong-phu-huynh.js';
import { reusableParent } from '../edu/gop-trung-db.js';
import { anonymiseBefore, readArrivals } from '../edu/hoc-thu.js';
import { recordContactStatus } from '../edu/lien-he-lich-su.js';
import { asText, codeFromId, normalizePhone, tempCode } from '../edu/names.js';
import { isHoliday } from '../edu/ngay-nghi.js';
import { todayVn } from '../edu/so-du.js';
import { recordStatusChange } from '../edu/trang-thai-hv.js';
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
import { changeStudentStatus } from './edu-trang-thai-hv.js';

/**
 * Trial lessons (D2-02a of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`). `/lienHe/henHocThu` turns an
 * admissions contact into a student (`hoc_thu`) and a parent, once, and books the day he comes, without anybody typing
 * the name or the phone of the family again. `/hocThu/theoBuoi` adds those students to the register of that day,
 * `/hocThu/cuaLienHe` shows the lessons of a contact with whether the child came, `/hocThu/huy` cancels one,
 * `/hocVien/batDauHoc` enrols the child (through the status history) and `/hocThu/anTen` hides the name of a child who
 * never enrolled after a year. None of them moves a balance.
 */
const BOOKING_LOCK = 'edu:chuyen-doi';

const Id = z.coerce.number().int().positive();

const BookInput = z.object({
  lienHeId: Id,
  // The child is asked for only the first time: a contact already converted keeps its student.
  tenCon: z.string().trim().min(1).max(191).optional(),
  namSinh: z.number().int().min(1950).max(new Date().getFullYear()).optional(),
  lopId: Id,
  ngay: z.iso.date(),
  gio: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/u)
    .optional(),
  quanHe: z
    .enum(['bo', 'me', 'ong', 'ba', 'nguoi_giam_ho', 'khac'])
    .default('me'),
  // The parent agreed that the club keeps the child's name and birth year to teach him.
  dongY: z.literal(true),
  kenhDongY: z.enum(['form', 'giay', 'zalo']).default('zalo'),
});

const IdInput = z.object({ id: Id });
const SessionInput = z.object({ buoiHocId: Id });
const ContactInput = z.object({ lienHeId: Id });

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

const notFound = (reason: string, message: string) =>
  eduError('NOT_FOUND', reason, message);
const refused = (reason: string, message: string, field?: string) =>
  eduError('FAILED_PRECONDITION', reason, message, field);

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const concurrency = app.container.resolve(concurrencyServiceToken);
    const router = new Hono<EduEnv>();

    for (const path of [
      '/lienHe/henHocThu',
      '/hocThu/theoBuoi',
      '/hocThu/cuaLienHe',
      '/hocThu/huy',
      '/hocThu/anTen',
      '/hocVien/batDauHoc',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );
    }

    router.post(
      '/lienHe/henHocThu',
      declare(
        'Book a trial lesson for an admissions contact',
        'bookTrialLesson',
      ),
      describeAudit({
        resource: 'eduHocThu',
        action: 'bookTrialLesson',
        redact: { fields: ['tenCon', 'namSinh'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.tuyenSinh', 'manage'),
      apiValidator('json', BookInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const today = todayVn();
        if (input.ngay < today) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_TRIAL_DATE_PAST',
            'Choose today or a later day.',
            'ngay',
          );
        }
        const contactPolicy = policyOf(c, 'eduLienHe');
        // Resolved before the transaction opens (a lookup inside it would wait for the connection it holds).
        const studentPolicy = await requiredPolicy(
          c,
          'edu.hocVien',
          'manage',
          'eduHocVien',
        );
        const parentPolicy = await requiredPolicy(
          c,
          'edu.phuHuynh',
          'manage',
          'eduPhuHuynh',
        );
        const classPolicy = await requiredPolicy(
          c,
          'edu.lop',
          'view',
          'eduLop',
        );
        await requiredPolicy(c, 'edu.hocThu', 'manage', 'eduHocThu');
        // One booking at a time: two presses never make two students or two parents for one contact.
        const executor = await (
          await concurrency.getManager()
        ).createSynchronous(BOOKING_LOCK);
        // And under the portal lock: the booking may tie a child to a parent that has a link.
        const book = () =>
          database.transaction(async (connection) => {
            let thuHoiLinkCong = false;
            const contact = await connection
              .repository('eduLienHe')
              .withPolicy(contactPolicy)
              .findOne({ filter: { id: input.lienHeId } });
            if (!contact)
              throw notFound('EDU_CONTACT_NOT_FOUND', 'Contact not found.');
            const status = asText(contact.trangThai);
            if (status === 'da_chot' || status === 'khong_chot') {
              throw refused(
                'EDU_CONTACT_CLOSED',
                'This contact is closed. Reopen it first.',
              );
            }
            const coSoId = Number(contact.coSoId);
            const lop = await connection
              .repository('eduLop')
              .withPolicy(classPolicy)
              .findOne({ filter: { id: input.lopId } });
            if (!lop) throw notFound('EDU_CLASS_NOT_FOUND', 'Class not found.');
            if (Number(lop.coSoId) !== coSoId) {
              throw refused(
                'EDU_CLASS_OTHER_BRANCH',
                'The class must be of the branch of the contact.',
                'lopId',
              );
            }
            if (asText(lop.trangThai) === 'da_dong')
              throw refused(
                'EDU_CLASS_CLOSED',
                'This class is closed.',
                'lopId',
              );
            if (await isHoliday(connection.query, input.ngay, coSoId))
              throw refused(
                'EDU_TRIAL_ON_HOLIDAY',
                'The club is closed that day.',
                'ngay',
              );
            const phone = normalizePhone(asText(contact.soDienThoai));
            if (!/^0\d{8,10}$/u.test(phone)) {
              throw eduError(
                'INVALID_ARGUMENT',
                'EDU_INVALID_PHONE',
                'The phone number of the contact is not valid. Correct it first.',
                'soDienThoai',
              );
            }
            const converted = await connection.query
              .selectFrom('eduLienHe')
              .select(['hocVienId', 'phuHuynhId'])
              .where('id', '=', input.lienHeId)
              .executeTakeFirstOrThrow();

            // The student: the one the contact already has, or a new one.
            const students = connection
              .repository('eduHocVien')
              .withPolicy(studentPolicy);
            let hocVienId = Number(converted.hocVienId ?? 0);
            let hocVienMa: string;
            if (hocVienId) {
              const student = await students.findOne({
                filter: { id: hocVienId },
              });
              if (!student)
                throw notFound('EDU_STUDENT_NOT_FOUND', 'Student not found.');
              if (asText(student.trangThai) !== 'hoc_thu') {
                throw refused(
                  'EDU_NOT_TRIAL',
                  'This child is no longer a trial student.',
                );
              }
              hocVienMa = asText(student.ma);
              // The class of the child follows the lesson booked, so its coach sees him on the register.
              if (Number(student.lopId) !== input.lopId) {
                await connection.query
                  .updateTable('eduHocVien')
                  .set({ lopId: input.lopId, nhomId: null })
                  .where('id', '=', hocVienId)
                  .execute();
              }
            } else {
              if (!input.tenCon || !input.namSinh) {
                throw eduError(
                  'INVALID_ARGUMENT',
                  'EDU_TRIAL_CHILD_REQUIRED',
                  'Give the name and the birth year of the child.',
                  input.tenCon ? 'namSinh' : 'tenCon',
                );
              }
              const created = await students.createOne({
                values: {
                  ma: tempCode(),
                  hoTen: input.tenCon,
                  namSinh: input.namSinh,
                  levelKey: asText(lop.levelKey),
                  levelOrder: Number(lop.levelOrder),
                  lopId: input.lopId,
                  coSoId,
                  trangThai: 'hoc_thu',
                  ghiChuHlv: null,
                  soBuoiConLai: 0,
                },
              });
              hocVienId = Number(created.record.id);
              if (!(await students.findOne({ filter: { id: hocVienId } }))) {
                throw eduError(
                  'PERMISSION_DENIED',
                  'EDU_OUT_OF_SCOPE',
                  'You may not add a student here.',
                );
              }
              hocVienMa = codeFromId('HS', hocVienId);
              await connection.query
                .updateTable('eduHocVien')
                .set({ ma: hocVienMa })
                .where('id', '=', hocVienId)
                .execute();
              await recordStatusChange(connection.query, {
                hocVienId,
                coSoId,
                tuTrangThai: null,
                denTrangThai: 'hoc_thu',
                nguon: 'giao_dien',
                nguoiThucHienId: userId,
              });
            }

            // The parent: one the caller already sees with this phone number, else a new one. A parent of another
            // branch is never reused (as `/phuHuynh/taoMoi`); a merged one (D2-05) stands for the parent it was merged into.
            let phuHuynhId = Number(converted.phuHuynhId ?? 0);
            if (!phuHuynhId) {
              const existing = await reusableParent(
                connection,
                parentPolicy,
                phone,
              );
              if (existing) {
                phuHuynhId = Number(existing.id);
              } else {
                const created = await connection
                  .repository('eduPhuHuynh')
                  .createOne({
                    values: {
                      ma: tempCode(),
                      hoTen: asText(contact.hoTen),
                      soDienThoai: phone,
                      zalo: null,
                      ghiChu: null,
                    },
                  });
                phuHuynhId = Number(created.record.id);
                await connection.query
                  .updateTable('eduPhuHuynh')
                  .set({ ma: codeFromId('PH', phuHuynhId) })
                  .where('id', '=', phuHuynhId)
                  .execute();
              }
            }
            const linked = await connection.query
              .selectFrom('eduHocVienPhuHuynh')
              .select('id')
              .where('hocVienId', '=', hocVienId)
              .where('phuHuynhId', '=', phuHuynhId)
              .executeTakeFirst();
            if (!linked) {
              thuHoiLinkCong = await endAccessOnNewChild(
                connection.query,
                phuHuynhId,
              );
              await connection.repository('eduHocVienPhuHuynh').createOne({
                values: {
                  hocVienId,
                  phuHuynhId,
                  quanHe: input.quanHe,
                  lienHeChinh: true,
                },
              });
            }
            const agreed = await connection.query
              .selectFrom('eduDongY')
              .select('id')
              .where('hocVienId', '=', hocVienId)
              .where('phuHuynhId', '=', phuHuynhId)
              .where('mucDich', '=', 'hoc_tap')
              .where('rutLaiLuc', 'is', null)
              .executeTakeFirst();
            if (!agreed) {
              await connection.repository('eduDongY').createOne({
                values: {
                  hocVienId,
                  phuHuynhId,
                  mucDich: 'hoc_tap',
                  dongY: true,
                  treDongY: false,
                  phienBanDieuKhoan: HOC_THU_DIEU_KHOAN,
                  thoiDiem: new Date(),
                  kenh: input.kenhDongY,
                  nguoiGhiNhanId: userId,
                  rutLaiLuc: null,
                  lyDoRut: null,
                },
              });
            }

            // The lesson: one per child per day. Booking the same day again changes it (and revives a cancelled one).
            const booked = await connection.query
              .selectFrom('eduHocThu')
              .select(['id', 'trangThai'])
              .where('hocVienId', '=', hocVienId)
              .where('ngay', '=', input.ngay)
              .executeTakeFirst();
            const values = {
              lienHeId: input.lienHeId,
              lopId: input.lopId,
              coSoId,
              gio: input.gio ?? null,
              trangThai: HOC_THU_BOOKED,
            };
            const isNew =
              !booked || asText(booked.trangThai) !== HOC_THU_BOOKED;
            let hocThuId: number;
            if (booked) {
              hocThuId = Number(booked.id);
              await connection.query
                .updateTable('eduHocThu')
                .set(values)
                .where('id', '=', hocThuId)
                .execute();
            } else {
              await connection.query
                .insertInto('eduHocThu')
                .values({
                  ...values,
                  hocVienId,
                  ngay: input.ngay,
                  nguoiTaoId: userId,
                  createdAt: new Date(),
                })
                .execute();
              const row = await connection.query
                .selectFrom('eduHocThu')
                .select('id')
                .where('hocVienId', '=', hocVienId)
                .where('ngay', '=', input.ngay)
                .executeTakeFirstOrThrow();
              hocThuId = Number(row.id);
            }
            if (isNew) {
              await connection.query
                .insertInto('eduTuongTac')
                .values({
                  coSoId,
                  lienHeId: input.lienHeId,
                  phuHuynhId,
                  hocVienId,
                  kenh: 'goi',
                  chieu: 'di',
                  ketQua: 'hen_lai',
                  loai: 'cham_soc',
                  noiDung: `Hẹn học thử ngày ${input.ngay}`,
                  ngay: today,
                  henLai: input.ngay,
                  nguoiGhiId: userId,
                  createdAt: new Date(),
                })
                .execute();
            }
            await recordContactStatus(connection.query, {
              lienHeId: input.lienHeId,
              coSoId,
              tuTrangThai: status,
              denTrangThai: 'hen_hoc_thu',
              nguon: 'hen_hoc_thu',
              nguoiThucHienId: userId,
            });
            await connection.query
              .updateTable('eduLienHe')
              .set({
                hocVienId,
                phuHuynhId,
                trangThai: 'hen_hoc_thu',
                ngayNhac: input.ngay,
              })
              .where('id', '=', input.lienHeId)
              .execute();
            await connection.query
              .updateTable('eduLienHe')
              .set({ chuyenDoiLuc: new Date(), nguoiPhuTrachId: userId })
              .where('id', '=', input.lienHeId)
              .where('chuyenDoiLuc', 'is', null)
              .execute();
            return {
              hocThuId,
              hocVienId,
              hocVienMa,
              daCo: !isNew,
              ...(thuHoiLinkCong ? { thuHoiLinkCong } : {}),
            };
          });
        const result = await executor.run(() =>
          withPortalLock(concurrency, book),
        );
        noteAudit(c, 'eduHocThu', result.hocThuId);
        return c.json({ data: result }, 201);
      },
    );

    // The trial students of the day of a session, for its register. The session is the caller's own (a substitute
    // included) and the students are read through the caller's student policy: no phone, no contact.
    router.post(
      '/hocThu/theoBuoi',
      declare('List the trial students of a session', 'listTrialsOfSession'),
      needs('edu.diemDanh', 'view'),
      apiValidator('json', SessionInput),
      async (c) => {
        const { buoiHocId } = c.req.valid('json');
        const sessionPolicy = await requiredPolicy(
          c,
          'edu.buoiHoc',
          'view',
          'eduBuoiHoc',
        );
        const studentPolicy = await requiredPolicy(
          c,
          'edu.hocVien',
          'view',
          'eduHocVien',
        );
        const session = await database
          .repository('eduBuoiHoc')
          .withPolicy(sessionPolicy)
          .findOne({ filter: { id: buoiHocId } });
        if (!session)
          throw notFound('EDU_SESSION_NOT_FOUND', 'Session not found.');
        const trials = await database
          .connection()
          .query.selectFrom('eduHocThu')
          .select(['id', 'hocVienId'])
          .where('lopId', '=', Number(session.lopId))
          .where('ngay', '=', asText(session.ngay))
          .where('trangThai', '=', HOC_THU_BOOKED)
          .execute();
        if (trials.length === 0) return c.json({ data: { hocVien: [] } });
        const trialOf = new Map(
          trials.map((row) => [Number(row.hocVienId), Number(row.id)]),
        );
        const repository = database
          .repository('eduHocVien')
          .withPolicy(studentPolicy) as unknown as {
          findMany(arg: unknown): Promise<Record<string, unknown>[]>;
        };
        const students = await repository.findMany({
          filter: anyOf('id', [...trialOf.keys()]),
          limit: 100,
        });
        return c.json({
          data: {
            hocVien: students
              // One who has enrolled since is on the ordinary list of the class.
              .filter((row) => asText(row.trangThai) === 'hoc_thu')
              .map((row) => ({
                id: Number(row.id),
                ma: asText(row.ma),
                hoTen: asText(row.hoTen),
                soBuoiConLai: Number(row.soBuoiConLai),
                nhomId: row.nhomId == null ? null : Number(row.nhomId),
                trangThai: 'hoc_thu',
                hocThuId: trialOf.get(Number(row.id)),
              })),
          },
        });
      },
    );

    router.post(
      '/hocThu/cuaLienHe',
      declare('List the trial lessons of a contact', 'listTrialsOfContact'),
      needs('edu.hocThu', 'view'),
      apiValidator('json', ContactInput),
      async (c) => {
        const { lienHeId } = c.req.valid('json');
        const contactPolicy = await requiredPolicy(
          c,
          'edu.tuyenSinh',
          'view',
          'eduLienHe',
        );
        const contact = await database
          .repository('eduLienHe')
          .withPolicy(contactPolicy)
          .findOne({ filter: { id: lienHeId } });
        if (!contact)
          throw notFound('EDU_CONTACT_NOT_FOUND', 'Contact not found.');
        const query = database.connection().query;
        const rows = await query
          .selectFrom('eduHocThu')
          .select(['id', 'hocVienId', 'lopId', 'ngay', 'gio', 'trangThai'])
          .where('lienHeId', '=', lienHeId)
          .orderBy('ngay', 'desc')
          .limit(50)
          .execute();
        const trials = rows.map((row) => ({
          id: Number(row.id),
          hocVienId: Number(row.hocVienId),
          lopId: Number(row.lopId),
          ngay: asText(row.ngay),
          gio: row.gio ? asText(row.gio) : null,
          trangThai: asText(row.trangThai),
        }));
        const arrivals = await readArrivals(query, trials);
        return c.json({
          data: {
            hocThu: trials.map((trial) => ({
              ...trial,
              den: arrivals.get(trial.id) ?? 'chua_diem_danh',
            })),
          },
        });
      },
    );

    router.post(
      '/hocThu/huy',
      declare('Cancel a trial lesson', 'cancelTrialLesson'),
      describeAudit({
        resource: 'eduHocThu',
        action: 'cancelTrialLesson',
        resolveTargets: auditedTargets,
      }),
      needs('edu.hocThu', 'manage'),
      apiValidator('json', IdInput),
      async (c) => {
        const { id } = c.req.valid('json');
        const trialPolicy = policyOf(c, 'eduHocThu');
        const result = await database.transaction(async (connection) => {
          const trial = await connection
            .repository('eduHocThu')
            .withPolicy(trialPolicy)
            .findOne({ filter: { id } });
          if (!trial)
            throw notFound('EDU_TRIAL_NOT_FOUND', 'Trial lesson not found.');
          if (asText(trial.trangThai) === HOC_THU_CANCELLED)
            return { id, daHuy: false };
          const arrival = await readArrivals(connection.query, [
            {
              id,
              hocVienId: Number(trial.hocVienId),
              lopId: Number(trial.lopId),
              ngay: asText(trial.ngay),
            },
          ]);
          if (arrival.get(id) !== 'chua_diem_danh') {
            throw refused(
              'EDU_TRIAL_ALREADY_MARKED',
              'The register of this lesson has already been taken.',
            );
          }
          const row = await connection.query
            .selectFrom('eduHocThu')
            .select('lienHeId')
            .where('id', '=', id)
            .executeTakeFirstOrThrow();
          await connection.query
            .updateTable('eduHocThu')
            .set({ trangThai: HOC_THU_CANCELLED })
            .where('id', '=', id)
            .execute();
          if (row.lienHeId != null) {
            // With no other lesson ahead, the contact goes back to being looked after.
            const other = await connection.query
              .selectFrom('eduHocThu')
              .select('id')
              .where('lienHeId', '=', Number(row.lienHeId))
              .where('trangThai', '=', HOC_THU_BOOKED)
              .where('ngay', '>=', todayVn())
              .executeTakeFirst();
            if (!other) {
              const contact = await connection.query
                .selectFrom('eduLienHe')
                .select(['coSoId', 'trangThai'])
                .where('id', '=', Number(row.lienHeId))
                .executeTakeFirst();
              if (contact && asText(contact.trangThai) === 'hen_hoc_thu') {
                await recordContactStatus(connection.query, {
                  lienHeId: Number(row.lienHeId),
                  coSoId: Number(contact.coSoId),
                  tuTrangThai: 'hen_hoc_thu',
                  denTrangThai: 'dang_cham_soc',
                  nguon: 'huy_hoc_thu',
                  nguoiThucHienId: currentUserId(c),
                });
              }
              await connection.query
                .updateTable('eduLienHe')
                .set({ trangThai: 'dang_cham_soc' })
                .where('id', '=', Number(row.lienHeId))
                .where('trangThai', '=', 'hen_hoc_thu')
                .execute();
            }
          }
          return { id, daHuy: true };
        });
        noteAudit(c, 'eduHocThu', id);
        return c.json({ data: result });
      },
    );

    router.post(
      '/hocVien/batDauHoc',
      declare('Enrol a trial student', 'enrolTrialStudent'),
      describeAudit({
        resource: 'eduHocVien',
        action: 'enrolTrialStudent',
        resolveTargets: auditedTargets,
      }),
      needs('edu.hocVien', 'manage'),
      apiValidator('json', IdInput),
      async (c) => {
        const { id } = c.req.valid('json');
        const student = await database
          .repository('eduHocVien')
          .withPolicy(policyOf(c, 'eduHocVien'))
          .findOne({ filter: { id } });
        if (!student)
          throw notFound('EDU_STUDENT_NOT_FOUND', 'Student not found.');
        if (asText(student.trangThai) !== 'hoc_thu')
          throw refused('EDU_NOT_TRIAL', 'This child is not a trial student.');
        await changeStudentStatus(database, c, {
          id,
          to: 'dang_hoc',
          expected: 'hoc_thu',
          also: async (query) => {
            await query
              .updateTable('eduLienHe')
              .set({ trangThai: 'da_chot', ngayNhac: null })
              .where('hocVienId', '=', id)
              .where('trangThai', '!=', 'da_chot')
              .execute();
            await query
              .updateTable('eduHocThu')
              .set({ ketQua: 'dang_ky' })
              .where('hocVienId', '=', id)
              .where('trangThai', '=', HOC_THU_BOOKED)
              .execute();
          },
        });
        noteAudit(c, 'eduHocVien', id, 'trangThai');
        return c.json({ data: { id } });
      },
    );

    // Decision 19: a child who came to try and never enrolled loses his name after a year. Nothing runs this by itself.
    router.post(
      '/hocThu/anTen',
      declare(
        'Hide the name of trial children who never enrolled',
        'anonymiseTrialStudents',
      ),
      describeAudit({
        resource: 'eduHocThu',
        action: 'anonymiseTrialStudents',
      }),
      needs('edu.hocThu', 'manage'),
      async (c) => {
        const studentPolicy = await requiredPolicy(
          c,
          'edu.hocVien',
          'manage',
          'eduHocVien',
        );
        const userId = currentUserId(c);
        const cutoff = anonymiseBefore(todayVn());
        const count = await database.transaction(async (connection) => {
          const repository = connection
            .repository('eduHocVien')
            .withPolicy(studentPolicy) as unknown as {
            findMany(arg: unknown): Promise<Record<string, unknown>[]>;
          };
          const rows = await connection.query
            .selectFrom('eduHocThu')
            .select(['hocVienId', 'ngay'])
            .execute();
          const last = new Map<number, string>();
          for (const row of rows) {
            const id = Number(row.hocVienId);
            const day = asText(row.ngay);
            if (day > (last.get(id) ?? '')) last.set(id, day);
          }
          const old = [...last]
            .filter(([, day]) => day < cutoff)
            .map(([id]) => id)
            .slice(0, 500);
          if (old.length === 0) return 0;
          const visible = await repository.findMany({
            filter: buildFilter((f) =>
              f.and([
                f.or(old.map((id) => f.number('id').eq(id))),
                f.or([
                  f.string('trangThai').eq('hoc_thu'),
                  f.string('trangThai').eq('da_nghi'),
                ]),
              ]),
            ),
            limit: old.length,
          });
          let hidden = 0;
          for (const student of visible) {
            const id = Number(student.id);
            if (asText(student.hoTen) === HOC_THU_TEN_DA_AN) continue;
            // One who ever studied or bought anything is a student of the club, not a child who only tried.
            const studied = await connection.query
              .selectFrom('eduHocVienTrangThai')
              .select('id')
              .where('hocVienId', '=', id)
              .where('denTrangThai', '=', 'dang_hoc')
              .executeTakeFirst();
            const bought = await connection.query
              .selectFrom('eduGoiHoc')
              .select('id')
              .where('hocVienId', '=', id)
              .executeTakeFirst();
            if (studied || bought) continue;
            await connection.query
              .updateTable('eduHocVien')
              .set({
                hoTen: HOC_THU_TEN_DA_AN,
                namSinh: 1900,
                ngaySinh: null,
                ghiChuHlv: null,
                lopId: null,
                nhomId: null,
                trangThai: 'da_nghi',
              })
              .where('id', '=', id)
              .execute();
            await recordStatusChange(connection.query, {
              hocVienId: id,
              coSoId: Number(student.coSoId),
              tuTrangThai: asText(student.trangThai),
              denTrangThai: 'da_nghi',
              lyDo: 'khong_dang_ky_sau_hoc_thu',
              nguon: 'he_thong',
              nguoiThucHienId: userId,
            });
            await connection.query
              .updateTable('eduHocThu')
              .set({ nhanXetNgan: null })
              .where('hocVienId', '=', id)
              .execute();
            await connection.query
              .updateTable('eduDiemDanh')
              .set({ nhanXet: null })
              .where('hocVienId', '=', id)
              .execute();
            await connection.query
              .updateTable('eduDiemDanhNhatKy')
              .set({ nhanXetCu: null, nhanXetMoi: null })
              .where('hocVienId', '=', id)
              .execute();
            hidden += 1;
          }
          return hidden;
        });
        return c.json({ data: { daAn: count } });
      },
    );

    return new Hono().route('/', router);
  }),
];
