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
import { databaseManagerToken, type DatabaseConnection } from '@nocobase/db';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { CONSENT_PURPOSES } from '../../shared/edu-dong-y.js';
import {
  HOC_VIEN_STATUSES,
  statusWithClass,
} from '../../shared/edu-hoc-vien-status.js';
import { STUDENT_CELL_FIELDS } from '../../shared/edu-table-plus.js';
import { reusableParent } from '../edu/gop-trung-db.js';
import { LEVEL_KEYS, levelOrder } from '../edu/levels.js';
import { recordContactStatus } from '../edu/lien-he-lich-su.js';
import { asText, codeFromId, normalizePhone, tempCode } from '../edu/names.js';
import { asBoolean, todayVn } from '../edu/so-du.js';
import { checkUpdate } from '../edu/sua-ban-ghi.js';
import { recordStatusChange } from '../edu/trang-thai-hv.js';
import {
  auditedTargets,
  currentUserId,
  noteAudit,
  eduError,
  needs,
  policiesOf,
  policyOf,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';
import {
  deleteAccess,
  endAccessOnNewChild,
  withPortalLock,
} from '../edu/cong-phu-huynh.js';
import { PHIEN_BAN_DONG_Y } from '../edu/dieu-khoan.js';
import { withdrawEveryYes } from '../edu/dong-y.js';
import {
  changeStudentStatus,
  StatusReasonFields,
} from './edu-trang-thai-hv.js';

/**
 * Business actions that are not plain record CRUD: creating a student or a parent (they get a stable code and are
 * linked), confirming a level, recording and withdrawing a consent, and a coach's note. Each route authenticates,
 * authorizes its composite action before reading the body, and runs every read and write through the policy that
 * action was granted, so a coach or a branch manager cannot reach records outside their scope.
 */
const Id = z.coerce.number().int().positive();
const Text = (max: number) => z.string().trim().min(1).max(max);

const HocVienInput = z.object({
  hoTen: Text(191),
  namSinh: z.number().int().min(1950).max(new Date().getFullYear()),
  levelKey: z.enum(LEVEL_KEYS).default('tot'),
  lopId: Id.nullish(),
  coSoId: Id,
  trangThai: z.enum(HOC_VIEN_STATUSES).default('dang_hoc'),
  ghiChuHlv: z.string().trim().max(2000).nullish(),
  /** The admissions contact this child comes from: it is closed as enrolled in the same transaction (V-15). */
  lienHeId: Id.nullish(),
});

const PhuHuynhInput = z.object({
  hocVienId: Id,
  hoTen: Text(191),
  soDienThoai: z.string().trim().min(8).max(20),
  zalo: z.string().trim().max(64).nullish(),
  ghiChu: z.string().trim().max(1000).nullish(),
  quanHe: z.enum(['bo', 'me', 'ong', 'ba', 'nguoi_giam_ho', 'khac']),
  lienHeChinh: z.boolean().default(false),
});

const GhiChuInput = z.object({
  id: Id,
  ghiChuHlv: z.string().trim().max(2000),
});

// One cell of the students table. Money, balance, level and class are not here: they have their own actions.
const SuaOInput = z.object({
  id: Id,
  field: z.enum(STUDENT_CELL_FIELDS),
  value: z.union([z.string().trim(), z.number()]),
  // What the editor showed when it opened. The write is refused when the cell no longer holds it.
  expected: z.union([z.string(), z.number()]),
  // Why, when the cell is a status that needs one (a pause or a stop); see `server/edu/trang-thai-hv.ts`.
  ...StatusReasonFields,
});

const ChuyenLopInput = z.object({ id: Id, lopId: Id.nullable() });

const LenCapInput = z.object({
  hocVienId: Id,
  denLevelKey: z.enum(LEVEL_KEYS),
  ngay: z.iso.date().optional(),
  ghiChu: z.string().trim().max(1000).nullish(),
});

const DongYInput = z.object({
  hocVienId: Id,
  phuHuynhId: Id,
  mucDich: z.enum(CONSENT_PURPOSES),
  dongY: z.boolean(),
  treDongY: z.boolean().default(false),
  phienBanDieuKhoan: Text(32),
  kenh: z.enum(['form', 'giay', 'zalo']),
});

const RutLaiInput = z.object({
  id: Id,
  lyDo: z.string().trim().max(500).optional(),
});

const ResultSchema = z.object({ id: z.number(), ma: z.string().optional() });

const declare = (summary: string, operationId: string) =>
  describeRoute({
    tags: ['NocoEdu'],
    summary,
    operationId,
    responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
  });

const today = (): string => todayVn();

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const concurrency = app.container.resolve(concurrencyServiceToken);
    const router = new Hono<EduEnv>();

    // Only the paths this router owns are guarded: a global `*` guard would answer 401 for paths no route owns.
    for (const path of [
      '/hocVien/taoMoi',
      '/hocVien/capNhatGhiChu',
      '/hocVien/suaO',
      '/hocVien/ngaySinh',
      '/hocVien/chuyenLop',
      '/hocVien/lenCap',
      '/phuHuynh/taoMoi',
      '/phuHuynh/xoa',
      '/dongY/ghiNhan',
      '/dongY/rutLai',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 16 * 1024 }),
      );
    }

    // --- Student -----------------------------------------------------------------------------------------------
    router.post(
      '/hocVien/taoMoi',
      declare('Create a student', 'createStudent'),
      describeAudit({
        resource: 'eduHocVien',
        action: 'createStudent',
        resolveTargets: auditedTargets,
      }),
      needs('edu.hocVien', 'manage'),
      apiValidator('json', HocVienInput),
      async (c) => {
        const input = c.req.valid('json');
        const policy = policyOf(c, 'eduHocVien');
        const contactPolicy =
          input.lienHeId == null
            ? undefined
            : await requiredPolicy(c, 'edu.tuyenSinh', 'manage', 'eduLienHe');
        const created = await database.transaction(async (connection) => {
          const contact =
            input.lienHeId != null && contactPolicy
              ? await connection
                  .repository('eduLienHe')
                  .withPolicy(contactPolicy)
                  .findOne({ filter: { id: input.lienHeId } })
              : undefined;
          if (input.lienHeId != null && !contact) {
            throw eduError(
              'NOT_FOUND',
              'EDU_CONTACT_NOT_FOUND',
              'Contact not found.',
            );
          }
          // A contact that already has a child (a trial lesson) is enrolled from that child's file, never copied.
          if (
            contact &&
            contact.hocVienId != null &&
            asText(contact.trangThai) !== 'da_chot'
          ) {
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_CONTACT_HAS_STUDENT',
              'This contact already has a student. Enrol that student instead.',
              'lienHeId',
            );
          }
          if (input.lopId != null) {
            const lop = await connection.query
              .selectFrom('eduLop')
              .select('coSoId')
              .where('id', '=', input.lopId)
              .executeTakeFirst();
            if (!lop || Number(lop.coSoId) !== input.coSoId) {
              throw eduError(
                'INVALID_ARGUMENT',
                'EDU_CLASS_NOT_IN_BRANCH',
                'The class does not belong to this branch.',
                'lopId',
              );
            }
          }
          const repository = connection
            .repository('eduHocVien')
            .withPolicy(policy);
          const result = await repository.createOne({
            values: {
              // Placeholder until the row id is known; replaced below inside the same transaction.
              ma: tempCode(),
              hoTen: input.hoTen,
              namSinh: input.namSinh,
              levelKey: input.levelKey,
              levelOrder: levelOrder(input.levelKey) ?? 1,
              lopId: input.lopId ?? null,
              coSoId: input.coSoId,
              trangThai: statusWithClass(input.trangThai, input.lopId),
              ghiChuHlv: input.ghiChuHlv ?? null,
              soBuoiConLai: 0,
            },
          });
          const id = Number(result.record.id);
          // The caller must be able to see the row it created; otherwise it targeted a branch or class it does not own.
          const visible = await repository.findOne({ filter: { id } });
          if (!visible) {
            throw eduError(
              'PERMISSION_DENIED',
              'EDU_OUT_OF_SCOPE',
              'You may not add a student here.',
            );
          }
          const ma = codeFromId('HS', id);
          await connection.query
            .updateTable('eduHocVien')
            .set({ ma })
            .where('id', '=', id)
            .execute();
          // The first line of the status history: where the student started.
          await recordStatusChange(connection.query, {
            hocVienId: id,
            coSoId: input.coSoId,
            tuTrangThai: null,
            denTrangThai: statusWithClass(input.trangThai, input.lopId),
            nguon: 'giao_dien',
            nguoiThucHienId: currentUserId(c),
          });
          // A contact already enrolled keeps its first child: this one is a sibling.
          if (contact && asText(contact.trangThai) !== 'da_chot') {
            const contactId = Number(contact.id);
            await recordContactStatus(connection.query, {
              lienHeId: contactId,
              coSoId: Number(contact.coSoId),
              tuTrangThai: asText(contact.trangThai),
              denTrangThai: 'da_chot',
              nguon: 'dang_ky',
              nguoiThucHienId: currentUserId(c),
            });
            await connection.query
              .updateTable('eduLienHe')
              .set({
                trangThai: 'da_chot',
                lyDoKhongChot: null,
                ngayNhac: null,
                hocVienId: id,
              })
              .where('id', '=', contactId)
              .execute();
            await connection.query
              .updateTable('eduLienHe')
              .set({ chuyenDoiLuc: new Date() })
              .where('id', '=', contactId)
              .where('chuyenDoiLuc', 'is', null)
              .execute();
          }
          return { id, ma };
        });
        noteAudit(c, 'eduHocVien', created.id);
        return c.json({ data: created }, 201);
      },
    );

    router.post(
      '/hocVien/capNhatGhiChu',
      declare('Update the coach note of a student', 'updateStudentNote'),
      describeAudit({
        resource: 'eduHocVien',
        action: 'updateStudentNote',
        resolveTargets: auditedTargets,
      }),
      needs('edu.hocVien', 'updateNote'),
      apiValidator('json', GhiChuInput),
      async (c) => {
        const { id, ghiChuHlv } = c.req.valid('json');
        const repository = database
          .repository('eduHocVien')
          .withPolicy(policyOf(c, 'eduHocVien'));
        if (!(await repository.findOne({ filter: { id } }))) {
          throw eduError(
            'NOT_FOUND',
            'EDU_STUDENT_NOT_FOUND',
            'Student not found.',
          );
        }
        await repository.updateOne({ filter: { id }, values: { ghiChuHlv } });
        noteAudit(c, 'eduHocVien', id, 'ghiChuHlv');
        return c.json({ data: { id } });
      },
    );

    router.post(
      '/hocVien/suaO',
      declare('Edit one cell of a student', 'editStudentCell'),
      describeAudit({
        resource: 'eduHocVien',
        action: 'editStudentCell',
        resolveTargets: auditedTargets,
      }),
      needs('edu.hocVien', 'manage'),
      apiValidator('json', SuaOInput),
      async (c) => {
        const { id, field, value, expected, lyDo, ghiChu } =
          c.req.valid('json');
        if (field === 'trangThai') {
          // A status leaves a row of history, and a pause or a stop needs a reason: the shared helper does both.
          await changeStudentStatus(database, c, {
            id,
            to: String(value),
            expected: String(expected),
            lyDo,
            ghiChu,
          });
          noteAudit(c, 'eduHocVien', id, field);
          return c.json({ data: { id } });
        }
        const values = { [field]: value };
        const problem = checkUpdate('hocVien', values);
        if (problem) {
          throw eduError(
            'INVALID_ARGUMENT',
            problem.reason,
            'The value is not valid.',
            problem.field,
          );
        }
        const repository = database
          .repository('eduHocVien')
          .withPolicy(policyOf(c, 'eduHocVien'));
        if (!(await repository.findOne({ filter: { id } }))) {
          throw eduError(
            'NOT_FOUND',
            'EDU_STUDENT_NOT_FOUND',
            'Student not found.',
          );
        }
        // The expected value is part of the predicate, so two writers cannot both succeed.
        const updated = await repository.updateMany({
          filter: (f) =>
            f.and([
              f.number('id').eq(id),
              field === 'namSinh'
                ? f.number(field).eq(Number(expected))
                : f.string(field).eq(String(expected)),
            ]),
          values,
        });
        if (updated.updatedCount !== 1) {
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_CELL_CHANGED',
            'Someone else has just changed this cell. Reload and try again.',
            field,
          );
        }
        noteAudit(c, 'eduHocVien', id, field);
        return c.json({ data: { id } });
      },
    );

    // The full date of birth is personal data of a child (knowledge document 05). It is not in any permission field list,
    // so no standard record API returns it. Apart from the birthday list (`/hocVien/sinhNhat`, day and month only) this
    // route is the only reader: it needs the `manage` action, which an
    // administrator and a branch manager hold and a coach, an accountant and the read-only API do not, and it finds the
    // student through that action's own record scope first (a manager sees only their branch).
    router.post(
      '/hocVien/ngaySinh',
      declare("Read a student's full date of birth", 'readBirthDate'),
      describeAudit({
        resource: 'eduHocVien',
        action: 'readBirthDate',
        captureBody: false,
        resolveTargets: auditedTargets,
      }),
      needs('edu.hocVien', 'manage'),
      apiValidator('json', z.object({ id: Id })),
      async (c) => {
        const { id } = c.req.valid('json');
        const visible = await database
          .connection()
          .repository('eduHocVien')
          .withPolicy(policyOf(c, 'eduHocVien'))
          .findOne({ filter: { id } });
        if (!visible) {
          throw eduError(
            'NOT_FOUND',
            'EDU_STUDENT_NOT_FOUND',
            'Student not found.',
          );
        }
        const row = await database
          .connection()
          .query.selectFrom('eduHocVien')
          .select('ngaySinh')
          .where('id', '=', id)
          .executeTakeFirst();
        noteAudit(c, 'eduHocVien', id);
        return c.json({
          data: { id, ngaySinh: row?.ngaySinh ?? null },
        });
      },
    );

    router.post(
      '/hocVien/chuyenLop',
      declare(
        'Move a student to another class of the same branch',
        'moveStudent',
      ),
      describeAudit({
        resource: 'eduHocVien',
        action: 'moveStudent',
        resolveTargets: auditedTargets,
      }),
      needs('edu.hocVien', 'manage'),
      apiValidator('json', ChuyenLopInput),
      async (c) => {
        const { id, lopId } = c.req.valid('json');
        const classPolicy = (await policiesOf(c, 'edu.lop', 'view')).eduLop;
        let statusChanged = false;
        await database.transaction(async (connection) => {
          const student = await connection
            .repository('eduHocVien')
            .withPolicy(policyOf(c, 'eduHocVien'))
            .findOne({ filter: { id } });
          if (!student) {
            throw eduError(
              'NOT_FOUND',
              'EDU_STUDENT_NOT_FOUND',
              'Student not found.',
            );
          }
          if (lopId != null) {
            // The class must be one the caller sees and must belong to the student's own branch.
            const lop = classPolicy
              ? await connection
                  .repository('eduLop')
                  .withPolicy(classPolicy)
                  .findOne({ filter: { id: lopId } })
              : null;
            if (!lop) {
              throw eduError(
                'PERMISSION_DENIED',
                'EDU_OUT_OF_SCOPE',
                'You may not move a student to this class.',
              );
            }
            if (Number(lop.coSoId) !== Number(student.coSoId)) {
              throw eduError(
                'INVALID_ARGUMENT',
                'EDU_CLASS_NOT_IN_BRANCH',
                'The class does not belong to this branch.',
                'lopId',
              );
            }
          }
          const sameClass =
            (student.lopId == null ? null : Number(student.lopId)) === lopId;
          // The policy of the manage action does not let the class column change through the repository; the
          // checks above are what make this write safe.
          const trangThai = asText(student.trangThai);
          const next = statusWithClass(trangThai, lopId);
          statusChanged = next !== trangThai;
          await connection.query
            .updateTable('eduHocVien')
            .set({
              lopId,
              ...(sameClass ? {} : { nhomId: null }),
              ...(statusChanged ? { trangThai: next } : {}),
            })
            .where('id', '=', id)
            .execute();
          // A waiting student given a class starts studying: that is a change of status and is kept in its history.
          if (statusChanged) {
            await recordStatusChange(connection.query, {
              hocVienId: id,
              coSoId: Number(student.coSoId),
              tuTrangThai: trangThai,
              denTrangThai: next,
              nguon: 'he_thong',
              nguoiThucHienId: currentUserId(c),
            });
          }
          // A group belongs to one class, so the student leaves theirs; the move is kept in the history.
          if (student.nhomId != null && !sameClass) {
            await connection.query
              .insertInto('eduHocVienChuyenNhom')
              .values({
                hocVienId: id,
                tuNhomId: Number(student.nhomId),
                denNhomId: null,
                ngay: todayVn(),
                nguoiThucHienId: currentUserId(c),
                ghiChu: 'chuyen_lop',
              })
              .execute();
          }
        });
        noteAudit(c, 'eduHocVien', id, statusChanged ? 'trangThai' : undefined);
        return c.json({ data: { id } });
      },
    );

    router.post(
      '/hocVien/lenCap',
      declare('Confirm that a student moved up a level', 'confirmLevelUp'),
      describeAudit({
        resource: 'eduHocVienLenCap',
        action: 'confirmLevelUp',
        resolveTargets: auditedTargets,
      }),
      needs('edu.hocVien', 'levelUp'),
      apiValidator('json', LenCapInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const studentPolicy = policyOf(c, 'eduHocVien');
        const historyPolicy = policyOf(c, 'eduHocVienLenCap');
        const row = await database.transaction(async (connection) => {
          const students = connection
            .repository('eduHocVien')
            .withPolicy(studentPolicy);
          const student = await students.findOne({
            filter: { id: input.hocVienId },
          });
          if (!student) {
            throw eduError(
              'NOT_FOUND',
              'EDU_STUDENT_NOT_FOUND',
              'Student not found.',
            );
          }
          const current = asText(student.levelKey);
          const target = levelOrder(input.denLevelKey) ?? 0;
          if (target <= Number(student.levelOrder)) {
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_LEVEL_NOT_HIGHER',
              'The new level must be higher than the current level.',
              'denLevelKey',
            );
          }
          // The expected current level is part of the predicate: a concurrent confirmation matches no row, and the
          // transaction stops here instead of writing a second history row.
          const updated = await connection.query
            .updateTable('eduHocVien')
            .set({ levelKey: input.denLevelKey, levelOrder: target })
            .where('id', '=', input.hocVienId)
            .where('levelKey', '=', current)
            .execute();
          if (updated.updatedCount !== 1) {
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_LEVEL_CHANGED',
              'The level of the student has just changed. Reload and try again.',
              'denLevelKey',
            );
          }
          const history = await connection
            .repository('eduHocVienLenCap')
            .withPolicy(historyPolicy)
            .createOne({
              values: {
                hocVienId: input.hocVienId,
                tuLevelKey: current,
                denLevelKey: input.denLevelKey,
                ngay: input.ngay ?? today(),
                nguoiXacNhanId: userId,
                ghiChu: input.ghiChu ?? null,
              },
            });
          return { id: Number(history.record.id) };
        });
        noteAudit(c, 'eduHocVienLenCap', row.id);
        return c.json({ data: row }, 201);
      },
    );

    // --- Parent ------------------------------------------------------------------------------------------------
    router.post(
      '/phuHuynh/taoMoi',
      declare('Add a parent to a student', 'createParent'),
      describeAudit({
        resource: 'eduPhuHuynh',
        action: 'createParent',
        redact: { fields: ['soDienThoai', 'zalo'] },
        resolveTargets: auditedTargets,
      }),
      needs('edu.phuHuynh', 'manage'),
      apiValidator('json', PhuHuynhInput),
      async (c) => {
        const input = c.req.valid('json');
        const phone = normalizePhone(input.soDienThoai);
        if (!/^0\d{8,10}$/u.test(phone)) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_INVALID_PHONE',
            'The phone number is not valid.',
            'soDienThoai',
          );
        }
        // The student must be one the caller may see; this is what keeps the new link inside the caller's scope.
        const studentPolicies = await policiesOf(c, 'edu.hocVien', 'view');
        const studentPolicy = studentPolicies.eduHocVien;
        if (!studentPolicy) {
          throw eduError(
            'PERMISSION_DENIED',
            'EDU_OUT_OF_SCOPE',
            'You may not add a parent here.',
          );
        }
        const add = async (connection: DatabaseConnection) => {
          const student = await connection
            .repository('eduHocVien')
            .withPolicy(studentPolicy)
            .findOne({ filter: { id: input.hocVienId } });
          if (!student) {
            throw eduError(
              'NOT_FOUND',
              'EDU_STUDENT_NOT_FOUND',
              'Student not found.',
            );
          }
          // One parent, several children: the same phone number reuses the existing parent record, but only one
          // the caller may already see. A parent of another branch is never reused (that would link the caller to
          // it and expose its details); a separate record is created instead and an administrator merges them. A merged
          // parent (D2-05) is never linked: the parent it was merged into is reused instead.
          const existing = await reusableParent(
            connection,
            policyOf(c, 'eduPhuHuynh'),
            phone,
          );
          let id: number;
          let ma: string;
          if (existing) {
            id = Number(existing.id);
            ma = asText(existing.ma);
          } else {
            const created = await connection
              .repository('eduPhuHuynh')
              .createOne({
                values: {
                  ma: tempCode(),
                  hoTen: input.hoTen,
                  soDienThoai: phone,
                  zalo: input.zalo ?? null,
                  ghiChu: input.ghiChu ?? null,
                },
              });
            id = Number(created.record.id);
            ma = codeFromId('PH', id);
            await connection.query
              .updateTable('eduPhuHuynh')
              .set({ ma })
              .where('id', '=', id)
              .execute();
          }
          const linked = await connection.query
            .selectFrom('eduHocVienPhuHuynh')
            .select('id')
            .where('hocVienId', '=', input.hocVienId)
            .where('phuHuynhId', '=', id)
            .executeTakeFirst();
          if (linked) {
            throw eduError(
              'ALREADY_EXISTS',
              'EDU_PARENT_ALREADY_LINKED',
              'This parent is already linked to the student.',
            );
          }
          // The parent may be another family's record under the same phone number: see `endAccessOnNewChild`.
          const thuHoiLinkCong = existing
            ? await endAccessOnNewChild(connection.query, id)
            : false;
          await connection.repository('eduHocVienPhuHuynh').createOne({
            values: {
              hocVienId: input.hocVienId,
              phuHuynhId: id,
              quanHe: input.quanHe,
              lienHeChinh: input.lienHeChinh,
            },
          });
          return { id, ma, ...(thuHoiLinkCong ? { thuHoiLinkCong } : {}) };
        };
        const result = await withPortalLock(concurrency, () =>
          database.transaction(add),
        );
        noteAudit(c, 'eduPhuHuynh', result.id);
        return c.json({ data: result }, 201);
      },
    );

    // A parent is deleted for good only when nothing points at it: no student link and no consent. Otherwise the
    // links are removed first (`/lienKet/deleteOne`); consents are kept as evidence and so block the deletion.
    router.post(
      '/phuHuynh/xoa',
      declare('Delete a parent that nothing refers to', 'deleteParent'),
      describeAudit({
        resource: 'eduPhuHuynh',
        action: 'deleteParent',
        resolveTargets: auditedTargets,
      }),
      needs('edu.phuHuynh', 'manage'),
      apiValidator('json', z.object({ id: Id })),
      async (c) => {
        const { id } = c.req.valid('json');
        await database.transaction(async (connection) => {
          const parent = await connection
            .repository('eduPhuHuynh')
            .withPolicy(policyOf(c, 'eduPhuHuynh'))
            .findOne({ filter: { id } });
          if (!parent) {
            throw eduError(
              'NOT_FOUND',
              'EDU_PARENT_NOT_FOUND',
              'Parent not found.',
            );
          }
          const link = await connection.query
            .selectFrom('eduHocVienPhuHuynh')
            .select('id')
            .where('phuHuynhId', '=', id)
            .executeTakeFirst();
          const consent = await connection.query
            .selectFrom('eduDongY')
            .select('id')
            .where('phuHuynhId', '=', id)
            .executeTakeFirst();
          if (link || consent) {
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_PARENT_IN_USE',
              'The parent is still linked to a student or has a consent on record.',
            );
          }
          // A renewal request (D4-05) says which parent asked: it is kept, and so is that parent.
          const renewal = await connection.query
            .selectFrom('eduYeuCauGiaHan')
            .select('id')
            .where('phuHuynhId', '=', id)
            .executeTakeFirst();
          if (renewal) {
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_PARENT_HAS_RENEWAL',
              'The parent has a renewal request on record.',
            );
          }
          // A merge (D2-05) is kept for good: the merged parent and the one it was merged into answer the old code.
          const merged = parent.gopVaoId != null;
          const mergedInto = await connection.query
            .selectFrom('eduPhuHuynh')
            .select('id')
            .where('gopVaoId', '=', id)
            .executeTakeFirst();
          if (merged || mergedInto) {
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_PARENT_MERGED',
              'The parent is part of a merge and is kept.',
            );
          }
          // Their portal link and sessions go with them (D4-01a).
          await deleteAccess(connection.query, id);
          // A contact they referred stays; it only forgets who sent it (V-15).
          await connection.query
            .updateTable('eduLienHe')
            .set({ gioiThieuPhuHuynhId: null })
            .where('gioiThieuPhuHuynhId', '=', id)
            .execute();
          // The care log of the parent goes with it (a foreign key points at the parent).
          await connection.query
            .deleteFrom('eduTuongTac')
            .where('phuHuynhId', '=', id)
            .execute();
          await connection.query
            .deleteFrom('eduPhuHuynh')
            .where('id', '=', id)
            .execute();
        });
        noteAudit(c, 'eduPhuHuynh', id);
        return c.json({ data: { id } });
      },
    );

    // --- Consent -----------------------------------------------------------------------------------------------
    router.post(
      '/dongY/ghiNhan',
      declare('Record a consent of a parent', 'recordConsent'),
      describeAudit({
        resource: 'eduDongY',
        action: 'recordConsent',
        resolveTargets: auditedTargets,
      }),
      needs('edu.dongY', 'record'),
      apiValidator('json', DongYInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const policy = policyOf(c, 'eduDongY');
        // The same wording as the parent portal (`server/edu/dieu-khoan.ts`): a consent names what was agreed to.
        if (input.phienBanDieuKhoan !== PHIEN_BAN_DONG_Y) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_CONSENT_TERMS_VERSION',
            `The current version of the terms is ${PHIEN_BAN_DONG_Y}.`,
            'phienBanDieuKhoan',
          );
        }
        const result = await database.transaction(async (connection) => {
          const link = await connection.query
            .selectFrom('eduHocVienPhuHuynh')
            .select('id')
            .where('hocVienId', '=', input.hocVienId)
            .where('phuHuynhId', '=', input.phuHuynhId)
            .executeTakeFirst();
          if (!link) {
            throw eduError(
              'INVALID_ARGUMENT',
              'EDU_PARENT_NOT_LINKED',
              'The parent is not linked to this student.',
              'phuHuynhId',
            );
          }
          const repository = connection
            .repository('eduDongY')
            .withPolicy(policy);
          const created = await repository.createOne({
            values: {
              hocVienId: input.hocVienId,
              phuHuynhId: input.phuHuynhId,
              mucDich: input.mucDich,
              dongY: input.dongY,
              treDongY: input.treDongY,
              phienBanDieuKhoan: input.phienBanDieuKhoan,
              thoiDiem: new Date(),
              kenh: input.kenh,
              nguoiGhiNhanId: userId,
              rutLaiLuc: null,
              lyDoRut: null,
            },
          });
          const id = Number(created.record.id);
          if (!(await repository.findOne({ filter: { id } }))) {
            throw eduError(
              'PERMISSION_DENIED',
              'EDU_OUT_OF_SCOPE',
              'You may not record a consent here.',
            );
          }
          // A "no" ends every "yes" given before it, in the same transaction: otherwise an older "yes" would be in
          // force again as soon as the "no" stopped counting.
          if (!input.dongY) {
            await withdrawEveryYes(connection.query, {
              hocVienId: input.hocVienId,
              mucDich: input.mucDich,
              lyDo: `Nhân viên ghi nhận không đồng ý (dòng ${id})`,
              now: new Date(),
            });
          }
          return { id };
        });
        noteAudit(c, 'eduDongY', result.id);
        return c.json({ data: result }, 201);
      },
    );

    router.post(
      '/dongY/rutLai',
      declare('Withdraw a consent', 'withdrawConsent'),
      describeAudit({
        resource: 'eduDongY',
        action: 'withdrawConsent',
        resolveTargets: auditedTargets,
      }),
      needs('edu.dongY', 'record'),
      apiValidator('json', RutLaiInput),
      async (c) => {
        const { id, lyDo } = c.req.valid('json');
        const repository = database
          .repository('eduDongY')
          .withPolicy(policyOf(c, 'eduDongY'));
        const consent = await repository.findOne({ filter: { id } });
        if (!consent) {
          throw eduError(
            'NOT_FOUND',
            'EDU_CONSENT_NOT_FOUND',
            'Consent not found.',
          );
        }
        if (consent.rutLaiLuc != null) {
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_CONSENT_ALREADY_WITHDRAWN',
            'This consent was already withdrawn.',
          );
        }
        // Only a "yes" is taken back. A "no" is changed by recording a new answer.
        if (!asBoolean(consent.dongY)) {
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_CONSENT_NOT_A_YES',
            'Only a consent can be withdrawn; record a new answer instead.',
          );
        }
        // The record is kept: a withdrawal only sets the time and the reason.
        await repository.updateOne({
          filter: (f) =>
            f.and([f.number('id').eq(id), f.date('rutLaiLuc').empty()]),
          values: { rutLaiLuc: new Date(), lyDoRut: lyDo ?? null },
        });
        noteAudit(c, 'eduDongY', id);
        return c.json({ data: { id } });
      },
    );

    return new Hono().route('/', router);
  }),
];
