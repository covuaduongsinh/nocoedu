import {
  authorizationToken,
  type AuthorizationEnv,
} from '@nocobase/app-plugin-authorization';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  defineApiRoutes,
  defineRepositoryApiRoutes,
} from '@nocobase/app-server/router';
import { concurrencyServiceToken } from '@nocobase/app-plugin-concurrency/server';
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';

import {
  COLLECTIONS,
  FIELDS,
  buoiHoc,
  coSo,
  coSoQuanLy,
  diemDanh,
  dongY,
  goiHoc,
  hocVien,
  lienKet,
  lop,
  lopLich,
  lopNhom,
  nhanXet,
  phatSach,
  phuHuynh,
  sach,
  sachHoc,
  hoSoGv,
  soDu,
  tuyenSinh,
  thanhToan,
} from '../edu/permissions.js';
import { isLienHeStatus } from '../../shared/edu-lien-he-status.js';
import { cleanGroupName, GROUP_LOCK, GROUP_STATUSES } from '../edu/nhom.js';
import { checkUpdate } from '../edu/sua-ban-ghi.js';
import { isCoach } from '../edu/coach.js';
import { eduError, policiesOf, type EduEnv } from './edu-support.js';

/**
 * Standard record APIs (`POST /api/<name>/findMany|findOne|count|createOne|updateOne|deleteOne`) over the NocoEdu
 * collections. Every exposure is behind `auth.required()` and `authorizeRepository`, which binds each method to a
 * composite action of `server/edu/permissions.ts`; a method with no mapping answers 403. The record scope (all /
 * my branches / my classes) comes from the caller's permission set. Student and parent rows are created by the
 * business routes in `edu-actions.ts` instead, because they get their stable code (`ma`) there.
 */
interface Exposure {
  readonly name: string;
  readonly key: keyof typeof FIELDS;
  readonly resource: { reference(): unknown };
  /** The composite action that reads this exposure; `view` unless the resource has a separate one. */
  readonly readAction?: string;
  readonly create?: boolean;
  readonly update?: readonly string[];
  readonly remove?: boolean;
}

const EXPOSURES: readonly Exposure[] = [
  {
    name: 'coSo',
    key: 'coSo',
    resource: coSo,
    create: true,
    update: FIELDS.coSo.write,
  },
  {
    name: 'coSoQuanLy',
    key: 'coSoQuanLy',
    resource: coSoQuanLy,
    create: true,
    update: ['coSoId', 'userId'],
    remove: true,
  },
  {
    name: 'lop',
    key: 'lop',
    resource: lop,
    create: true,
    update: FIELDS.lop.edit,
  },
  // A timetable row is only added while the class has no session; a change afterwards is a milestone (E-07).
  {
    name: 'lopLich',
    key: 'lopLich',
    resource: lopLich,
    create: true,
  },
  // Groups of level inside a class: added, renamed and hidden here, never deleted; the class of a group never changes.
  {
    name: 'lopNhom',
    key: 'lopNhom',
    resource: lopNhom,
    create: true,
    update: FIELDS.lopNhom.edit,
  },
  // The moves of a student between groups: read only (written by `/hocVien/chuyenNhom` and `/hocVien/chuyenLop`).
  {
    name: 'chuyenNhom',
    key: 'chuyenNhom',
    resource: lopNhom,
    readAction: 'history',
  },
  {
    name: 'hocVien',
    key: 'hocVien',
    resource: hocVien,
    update: FIELDS.hocVien.edit,
  },
  {
    name: 'phuHuynh',
    key: 'phuHuynh',
    resource: phuHuynh,
    update: FIELDS.phuHuynh.edit,
  },
  {
    name: 'lienKet',
    key: 'lienKet',
    resource: lienKet,
    update: ['quanHe', 'lienHeChinh'],
    remove: true,
  },
  { name: 'dongY', key: 'dongY', resource: dongY },
  { name: 'buoiHoc', key: 'buoiHoc', resource: buoiHoc },
  { name: 'diemDanh', key: 'diemDanh', resource: diemDanh },
  { name: 'goiHoc', key: 'goiHoc', resource: goiHoc },
  { name: 'thanhToan', key: 'thanhToan', resource: thanhToan },
  { name: 'nhanXetThang', key: 'nhanXetThang', resource: nhanXet },
  { name: 'soDuNhatKy', key: 'soDuNhatKy', resource: soDu },
  // Books handed out: created by `/phatSach/ghi` (it takes the price and the branch from the book and the student).
  { name: 'phatSach', key: 'phatSach', resource: phatSach },
  // The books a student learns or has learned: read only (the Lark import writes it).
  { name: 'sachHoc', key: 'sachHoc', resource: sachHoc },
  // Coach profile and pay: the administrator only; the account of a profile never changes, and the rate changes only
  // through a milestone (E-05).
  {
    name: 'hoSoGv',
    key: 'hoSoGv',
    resource: hoSoGv,
    create: true,
    update: ['tenVietTat', 'viTri', 'tinhTrang'],
  },
  // Admissions: a family that has not enrolled; created and edited through the record API. It is deleted by
  // `POST /lienHe/xoa`, which removes the care log of the contact first (a foreign key points at the contact).
  {
    name: 'lienHe',
    key: 'lienHe',
    resource: tuyenSinh,
    create: true,
    update: FIELDS.lienHe.write,
  },
  // The books catalogue: a book is withdrawn by its status, never deleted.
  {
    name: 'sach',
    key: 'sach',
    resource: sach,
    create: true,
    update: FIELDS.sach.write,
  },
];

/**
 * A record created through the standard `createOne` must point at a parent the caller may see. The generated route
 * scopes reads and edits but not the parent a new row names, so these checks run before it: a new class needs a
 * branch in scope, a new timetable row needs a class in scope.
 */
const PARENT_OF_CREATE = {
  lop: { field: 'coSoId', resource: 'edu.coSo', collection: 'eduCoSo' },
  lopLich: { field: 'lopId', resource: 'edu.lop', collection: 'eduLop' },
  lopNhom: { field: 'lopId', resource: 'edu.lop', collection: 'eduLop' },
  lienHe: { field: 'coSoId', resource: 'edu.coSo', collection: 'eduCoSo' },
} as const;

const repositoryRoutes = defineRepositoryApiRoutes({
  repositories: EXPOSURES.map((e) => ({
    name: e.name,
    collection: COLLECTIONS[e.key].name,
    policy: {
      read: { scope: true, fields: [...FIELDS[e.key].read] },
      create: e.create
        ? { scope: true, fields: [...FIELDS[e.key].write] }
        : false,
      update: e.update ? { scope: true, fields: [...e.update] } : false,
      delete: e.remove ? { scope: true } : false,
    },
    actions: {
      findMany: { maxLimit: 100 },
      findOne: {},
      count: {},
      ...(e.create ? { createOne: {} } : {}),
      ...(e.update ? { updateOne: {} } : {}),
      ...(e.remove ? { deleteOne: {} } : {}),
    },
  })),
});

export default [
  defineApiRoutes<AppPluginApplication>(async (app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const concurrency = app.container.resolve(concurrencyServiceToken);
    const router = new Hono<AuthorizationEnv & EduEnv>();

    for (const e of EXPOSURES) {
      // Only the generated method paths: the business routes in `edu-actions.ts` share the first path segment and
      // carry their own authorization.
      const methods = [
        'findMany',
        'findOne',
        'count',
        ...(e.create ? ['createOne'] : []),
        ...(e.update ? ['updateOne'] : []),
        ...(e.remove ? ['deleteOne'] : []),
      ];
      // The reference types name each resource's own actions; the mapping is checked when the router is built.
      const guard = authz.database.authorizeRepository({
        repository: e.name,
        resource: e.resource.reference(),
        actions: {
          findMany: e.readAction ?? 'view',
          findOne: e.readAction ?? 'view',
          count: e.readAction ?? 'view',
          ...(e.create ? { createOne: 'manage' } : {}),
          ...(e.update ? { updateOne: 'manage' } : {}),
          ...(e.remove ? { deleteOne: 'manage' } : {}),
        },
      } as never);
      // Scoped to the exposure's own method paths: a global `*` guard would answer 401 for paths no route owns.
      for (const method of methods) {
        router.use(
          `/${e.name}/${method}`,
          auth.required(),
          bodyLimit({ maxSize: 64 * 1024 }),
          guard,
        );
      }
    }
    // A new class or timetable row must name a parent in scope; so must an edit that moves it to another parent
    // (a branch manager must not move a class into a branch they do not manage).
    for (const [name, parent] of Object.entries(PARENT_OF_CREATE)) {
      const exposure = EXPOSURES.find((e) => e.name === name);
      // Only the methods the exposure has: a guard on a path no route owns would answer 500 instead of 404 (the
      // timetable has no `updateOne` since E-07).
      for (const method of [
        ...(exposure?.create ? ['createOne'] : []),
        ...(exposure?.update ? ['updateOne'] : []),
      ]) {
        router.use(
          `/${name}/${method}`,
          authz.middleware(),
          async (c, next) => {
            const body = (await c.req.raw
              .clone()
              .json()
              .catch(() => null)) as {
              values?: Record<string, unknown>;
            } | null;
            const named = body?.values?.[parent.field];
            // An edit that leaves the parent alone has nothing to check here.
            if (method === 'updateOne' && named === undefined) {
              await next();
              return;
            }
            const parentId = Number(named);
            const policy = (await policiesOf(c, parent.resource, 'view'))[
              parent.collection
            ];
            const visible =
              policy && Number.isInteger(parentId) && parentId > 0
                ? await database
                    .repository(parent.collection)
                    .withPolicy(policy)
                    .findOne({ filter: { id: parentId } })
                : null;
            if (!visible) {
              throw eduError(
                'PERMISSION_DENIED',
                'EDU_OUT_OF_SCOPE',
                'You may not create a record here.',
              );
            }
            await next();
          },
        );
      }
    }
    // A timetable row is added through the record API only while the class is being set up, before it has a session;
    // afterwards the timetable changes with a day it applies from, through `/lop/moc/tao` (E-07), which keeps the change
    // in the class's log and brings the sessions already made in step.
    router.use('/lopLich/createOne', authz.middleware(), async (c, next) => {
      const body = (await c.req.raw
        .clone()
        .json()
        .catch(() => null)) as { values?: Record<string, unknown> } | null;
      const lopId = Number(body?.values?.lopId);
      if (Number.isInteger(lopId) && lopId > 0) {
        const session = await database
          .connection()
          .query.selectFrom('eduBuoiHoc')
          .select('id')
          .where('lopId', '=', lopId)
          .limit(1)
          .executeTakeFirst();
        if (session)
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_USE_CLASS_MILESTONE',
            'Change the timetable of this class with the day it applies from.',
            'lopId',
          );
      }
      await next();
    });
    // What an edit holds: a status from the allowed list, a phone number in its stored form, a level key that agrees
    // with its order. The field list of the generated route says which fields may change, not what they may become.
    for (const name of ['coSo', 'lop', 'hocVien', 'phuHuynh'] as const) {
      router.use(`/${name}/updateOne`, authz.middleware(), async (c, next) => {
        const body = (await c.req.raw
          .clone()
          .json()
          .catch(() => null)) as { values?: Record<string, unknown> } | null;
        const problem = checkUpdate(name, body?.values ?? {});
        if (problem) {
          throw eduError(
            'INVALID_ARGUMENT',
            problem.reason,
            'The value is not valid.',
            problem.field,
          );
        }
        await next();
      });
    }
    // The rates of a profile move only through a milestone (E-05): an edit naming them is refused with a reason, before
    // the generated route would refuse the field anyway.
    router.use('/hoSoGv/updateOne', authz.middleware(), async (c, next) => {
      const body = (await c.req.raw
        .clone()
        .json()
        .catch(() => null)) as { values?: Record<string, unknown> } | null;
      for (const field of ['thuLaoMotBuoi', 'thuLaoTroGiang'])
        if (body?.values && field in body.values)
          throw eduError(
            'FAILED_PRECONDITION',
            'EDU_RATE_VIA_MILESTONE',
            'A pay rate changes only through a milestone with a day.',
            field,
          );
      await next();
    });
    // What a group holds: a name that is not empty and unique inside its class, a known status, an order. A group that
    // still has active students is not hidden: they must be moved first.
    for (const method of ['createOne', 'updateOne']) {
      router.use(`/lopNhom/${method}`, authz.middleware(), async (c, next) => {
        const body = (await c.req.raw
          .clone()
          .json()
          .catch(() => null)) as {
          values?: Record<string, unknown>;
          filter?: { id?: unknown };
        } | null;
        const values = body?.values ?? {};
        const bad = (field: string, reason: string) =>
          eduError(
            'INVALID_ARGUMENT',
            reason,
            'The value is not valid.',
            field,
          );
        if (
          values.ten !== undefined &&
          cleanGroupName(values.ten) === undefined
        )
          throw bad('ten', 'EDU_INVALID_VALUE');
        if (
          values.trangThai !== undefined &&
          !GROUP_STATUSES.includes(values.trangThai as never)
        )
          throw bad('trangThai', 'EDU_INVALID_STATUS');
        if (
          values.thuTu !== undefined &&
          !(
            Number.isInteger(values.thuTu) &&
            (values.thuTu as number) >= 0 &&
            (values.thuTu as number) <= 999
          )
        )
          throw bad('thuTu', 'EDU_INVALID_VALUE');
        if (
          typeof values.ten === 'string' &&
          values.ten !== cleanGroupName(values.ten)
        )
          throw bad('ten', 'EDU_INVALID_VALUE');
        // The name is unique inside the class: answered here, not left to the database error.
        if (typeof values.ten === 'string') {
          let lopId: number | undefined;
          let ownId = 0;
          if (method === 'createOne') {
            lopId = Number(values.lopId);
          } else {
            ownId = Number(body?.filter?.id);
            const policy = (await policiesOf(c, 'edu.lopNhom', 'view'))
              .eduLopNhom;
            const own =
              policy && Number.isInteger(ownId) && ownId > 0
                ? await database
                    .repository('eduLopNhom')
                    .withPolicy(policy)
                    .findOne({ filter: { id: ownId } })
                : null;
            lopId = own ? Number(own.lopId) : undefined;
          }
          const taken =
            lopId && Number.isInteger(lopId)
              ? await database
                  .connection()
                  .query.selectFrom('eduLopNhom')
                  .select('id')
                  .where('lopId', '=', lopId)
                  .where('ten', '=', values.ten)
                  .where('id', '!=', ownId)
                  .executeTakeFirst()
              : undefined;
          if (taken) {
            throw eduError(
              'ALREADY_EXISTS',
              'EDU_GROUP_NAME_TAKEN',
              'A group of this class already has this name.',
              'ten',
            );
          }
        }
        if (method === 'updateOne' && values.trangThai === 'an') {
          const groupId = Number(body?.filter?.id);
          const policy = (await policiesOf(c, 'edu.lopNhom', 'view'))
            .eduLopNhom;
          // Only a group the caller sees is looked into: no probing of another class's groups.
          const group =
            policy && Number.isInteger(groupId) && groupId > 0
              ? await database
                  .repository('eduLopNhom')
                  .withPolicy(policy)
                  .findOne({ filter: { id: groupId } })
              : null;
          if (group) {
            // The check and the update are one step under the lock that `/hocVien/chuyenNhom` also takes.
            await (
              await (
                await concurrency.getManager()
              ).createSynchronous(GROUP_LOCK)
            ).run(async () => {
              const member = await database
                .connection()
                .query.selectFrom('eduHocVien')
                .select('id')
                .where('nhomId', '=', groupId)
                .where('trangThai', '=', 'dang_hoc')
                .executeTakeFirst();
              if (member) {
                throw eduError(
                  'FAILED_PRECONDITION',
                  'EDU_GROUP_NOT_EMPTY',
                  'Move the students out of this group before hiding it.',
                  'trangThai',
                );
              }
              await next();
            });
            return;
          }
        }
        await next();
      });
    }
    // A student's status changes through `/hocVien/doiTrangThai` (or the cell route) only: they write the history and
    // ask for a reason. The generic update keeps every other field.
    for (const method of ['updateOne']) {
      router.use(`/hocVien/${method}`, authz.middleware(), async (c, next) => {
        const body = (await c.req.raw
          .clone()
          .json()
          .catch(() => null)) as { values?: Record<string, unknown> } | null;
        if (body?.values && 'trangThai' in body.values) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_USE_STATUS_ROUTE',
            'Change the status through the status route.',
            'trangThai',
          );
        }
        await next();
      });
    }
    // What an admissions record holds: a known status, a phone with digits only, a reminder day that is a date.
    for (const method of ['createOne', 'updateOne']) {
      router.use(`/lienHe/${method}`, authz.middleware(), async (c, next) => {
        const body = (await c.req.raw
          .clone()
          .json()
          .catch(() => null)) as { values?: Record<string, unknown> } | null;
        const values = body?.values ?? {};
        const bad = (field: string, reason: string) =>
          eduError(
            'INVALID_ARGUMENT',
            reason,
            'The value is not valid.',
            field,
          );
        if (values.trangThai !== undefined && !isLienHeStatus(values.trangThai))
          throw bad('trangThai', 'EDU_INVALID_STATUS');
        // The status changes through `/lienHe/doiTrangThai` only, and a new contact is not born lost (V-15).
        if (method === 'updateOne' && 'trangThai' in values)
          throw bad('trangThai', 'EDU_USE_STATUS_ROUTE');
        if (values.trangThai === 'khong_chot')
          throw bad('trangThai', 'EDU_CONTACT_LOST_REASON_REQUIRED');
        if (
          typeof values.soDienThoai === 'string' &&
          values.soDienThoai !== '' &&
          !/^[0-9+ ().-]{6,20}$/u.test(values.soDienThoai)
        )
          throw bad('soDienThoai', 'EDU_INVALID_PHONE');
        if (
          typeof values.ngayNhac === 'string' &&
          values.ngayNhac !== '' &&
          !/^\d{4}-\d{2}-\d{2}$/u.test(values.ngayNhac)
        )
          throw bad('ngayNhac', 'EDU_INVALID_VALUE');
        await next();
      });
    }
    // `lop.hlvId` names a coach: only a person who holds the coach permission set may be named. Without this a branch
    // manager could make any account the coach of a class and so give it that class's students.
    for (const method of ['createOne', 'updateOne']) {
      router.use(`/lop/${method}`, authz.middleware(), async (c, next) => {
        const body = (await c.req.raw
          .clone()
          .json()
          .catch(() => null)) as { values?: Record<string, unknown> } | null;
        const hlvId = body?.values?.hlvId;
        if (hlvId !== undefined && hlvId !== null) {
          const assigned =
            typeof hlvId === 'string' && (await isCoach(database, hlvId));
          if (!assigned) {
            throw eduError(
              'INVALID_ARGUMENT',
              'EDU_NOT_A_COACH',
              'The coach must be a person who holds the coach role.',
              'hlvId',
            );
          }
        }
        await next();
      });
    }
    router.route('/', await repositoryRoutes.createRouter(app));
    return new Hono().route('/', router);
  }),
];
