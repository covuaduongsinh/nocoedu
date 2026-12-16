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

import { LY_DO_KHONG_CHOT } from '../../shared/edu-hoc-thu.js';
import { LIEN_HE_STATUSES } from '../../shared/edu-lien-he-status.js';
import { recordContactStatus } from '../edu/lien-he-lich-su.js';
import { asText, normalizePhone } from '../edu/names.js';
import { addDays, todayVn } from '../edu/so-du.js';
import {
  auditedTargets,
  eduError,
  currentUserId,
  needs,
  noteAudit,
  optionalPolicy,
  policyOf,
  type EduEnv,
} from './edu-support.js';

/** A contact of the admissions is kept for a year at most (`.agents/rules/edu.md`): older ones are deleted on request. */
export const RETENTION_DAYS = 365;

/**
 * The tables with a foreign key to `eduLienHe`, whose rows must go before a contact is deleted: the care log. A table
 * that adds such a key is added here and handled by `/lienHe/xoa` and `/lienHe/donQuaHan` in the same change:
 * `tests/server/edu-backup-guard.test.ts` fails when a foreign key points at a contact and the table is missing here.
 */
export const CONTACT_DEPENDENTS: readonly string[] = [
  'eduTuongTac',
  'eduLienHeLichSu',
];
// `eduViec.lienHeId` has no foreign key: both routes below clear it (the task stays) instead of deleting the task.

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of [
      '/lienHe/donQuaHan',
      '/lienHe/xoa',
      '/lienHe/doiTrangThai',
      '/lienHe/trungSo',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 1024 }),
      );
    }
    // The one way the status of a contact changes by hand (V-15): closing it without enrolling says why.
    router.post(
      '/lienHe/doiTrangThai',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Change the status of an admissions contact',
        operationId: 'changeContactStatus',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      describeAudit({
        resource: 'eduLienHe',
        action: 'changeContactStatus',
        resolveTargets: auditedTargets,
      }),
      needs('edu.tuyenSinh', 'manage'),
      apiValidator(
        'json',
        z.object({
          id: z.coerce.number().int().positive(),
          trangThai: z.enum(LIEN_HE_STATUSES),
          lyDoKhongChot: z.enum(LY_DO_KHONG_CHOT).nullish(),
        }),
      ),
      async (c) => {
        const input = c.req.valid('json');
        const lost = input.trangThai === 'khong_chot';
        if (lost && !input.lyDoKhongChot) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_CONTACT_LOST_REASON_REQUIRED',
            'Say why the family did not enrol.',
            'lyDoKhongChot',
          );
        }
        await database.transaction(async (connection) => {
          const contacts = connection
            .repository('eduLienHe')
            .withPolicy(policyOf(c, 'eduLienHe'));
          const before = await contacts.findOne({ filter: { id: input.id } });
          if (!before) {
            throw eduError(
              'NOT_FOUND',
              'EDU_CONTACT_NOT_FOUND',
              'Contact not found.',
            );
          }
          await recordContactStatus(connection.query, {
            lienHeId: input.id,
            coSoId: Number(before.coSoId),
            tuTrangThai: asText(before.trangThai),
            denTrangThai: input.trangThai,
            lyDoKhongChot: lost ? input.lyDoKhongChot : null,
            nguon: 'giao_dien',
            nguoiThucHienId: currentUserId(c),
          });
          await connection.query
            .updateTable('eduLienHe')
            .set({
              trangThai: input.trangThai,
              lyDoKhongChot: lost ? input.lyDoKhongChot : null,
              // A closed contact has nothing left to be reminded of.
              ...(lost || input.trangThai === 'da_chot'
                ? { ngayNhac: null }
                : {}),
            })
            .where('id', '=', input.id)
            .execute();
        });
        noteAudit(c, 'eduLienHe', input.id, 'trangThai');
        return c.json({ data: { id: input.id } });
      },
    );
    // Who already has this number, among what the caller may see: a warning for the form, it refuses nothing.
    router.post(
      '/lienHe/trungSo',
      describeRoute({
        tags: ['NocoEdu'],
        summary:
          'Find the contacts and parents that already have a phone number',
        operationId: 'findContactsByPhone',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.tuyenSinh', 'manage'),
      apiValidator('json', z.object({ soDienThoai: z.string().max(20) })),
      async (c) => {
        const phone = normalizePhone(c.req.valid('json').soDienThoai);
        if (phone.length < 8)
          return c.json({ data: { lienHe: [], phuHuynh: [] } });
        const same = (row: Record<string, unknown>): boolean =>
          normalizePhone(asText(row.soDienThoai)) === phone;
        const contacts = await database
          .repository('eduLienHe')
          .withPolicy(policyOf(c, 'eduLienHe'))
          .findMany({ sort: (s) => s.field('id').desc(), limit: 5000 });
        const parentPolicy = await optionalPolicy(
          c,
          'edu.phuHuynh',
          'view',
          'eduPhuHuynh',
        );
        const parents = parentPolicy
          ? await database
              .repository('eduPhuHuynh')
              .withPolicy(parentPolicy)
              .findMany({ sort: (s) => s.field('id').desc(), limit: 5000 })
          : [];
        return c.json({
          data: {
            lienHe: contacts
              .filter(same)
              .slice(0, 5)
              .map((row) => ({
                id: Number(row.id),
                hoTen: asText(row.hoTen),
                trangThai: asText(row.trangThai),
              })),
            phuHuynh: parents
              .filter(same)
              .slice(0, 5)
              .map((row) => ({
                id: Number(row.id),
                hoTen: asText(row.hoTen),
              })),
          },
        });
      },
    );
    router.post(
      '/lienHe/xoa',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Delete an admissions contact and its care log',
        operationId: 'deleteContact',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      describeAudit({
        resource: 'eduLienHe',
        action: 'deleteContact',
        resolveTargets: auditedTargets,
      }),
      needs('edu.tuyenSinh', 'manage'),
      apiValidator(
        'json',
        z.object({ id: z.coerce.number().int().positive() }),
      ),
      async (c) => {
        const { id } = c.req.valid('json');
        await database.transaction(async (connection) => {
          const contacts = connection
            .repository('eduLienHe')
            .withPolicy(policyOf(c, 'eduLienHe'));
          if (!(await contacts.findOne({ filter: { id } }))) {
            throw eduError(
              'NOT_FOUND',
              'EDU_CONTACT_NOT_FOUND',
              'Contact not found.',
            );
          }
          await connection.query
            .deleteFrom('eduTuongTac')
            .where('lienHeId', '=', id)
            .execute();
          await connection.query
            .deleteFrom('eduLienHeLichSu')
            .where('lienHeId', '=', id)
            .execute();
          // The trial lessons and event registrations stay; they only forget the contact.
          await connection.query
            .updateTable('eduHocThu')
            .set({ lienHeId: null })
            .where('lienHeId', '=', id)
            .execute();
          await connection.query
            .updateTable('eduSuKienDangKy')
            .set({ lienHeId: null })
            .where('lienHeId', '=', id)
            .execute();
          // A task about the contact stays, it only forgets it (G1, M13: a task is never deleted).
          await connection.query
            .updateTable('eduViec')
            .set({ lienHeId: null })
            .where('lienHeId', '=', id)
            .execute();
          await contacts.deleteOne({ filter: { id } });
        });
        noteAudit(c, 'eduLienHe', id);
        return c.json({ data: { id } });
      },
    );
    router.post(
      '/lienHe/donQuaHan',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Delete the admissions contacts older than a year',
        operationId: 'purgeOldContacts',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.tuyenSinh', 'manage'),
      async (c) => {
        const cutoff = addDays(todayVn(), -RETENTION_DAYS);
        const policy = policyOf(c, 'eduLienHe');
        const removed = await database.transaction(async (connection) => {
          const contacts = connection
            .repository('eduLienHe')
            .withPolicy(policy);
          const rows = await contacts.findMany({
            sort: (s) => s.field('id').asc(),
            limit: 5000,
          });
          const old = rows.filter((row) => asText(row.ngayTao) < cutoff);
          for (const row of old) {
            // The care log of a contact goes with it (a foreign key points at the contact).
            await connection.query
              .deleteFrom('eduTuongTac')
              .where('lienHeId', '=', Number(row.id))
              .execute();
            await connection.query
              .deleteFrom('eduLienHeLichSu')
              .where('lienHeId', '=', Number(row.id))
              .execute();
            await connection.query
              .updateTable('eduHocThu')
              .set({ lienHeId: null })
              .where('lienHeId', '=', Number(row.id))
              .execute();
            await connection.query
              .updateTable('eduSuKienDangKy')
              .set({ lienHeId: null })
              .where('lienHeId', '=', Number(row.id))
              .execute();
            await connection.query
              .updateTable('eduViec')
              .set({ lienHeId: null })
              .where('lienHeId', '=', Number(row.id))
              .execute();
            await contacts.deleteOne({ filter: { id: Number(row.id) } });
          }
          return old.length;
        });
        return c.json({ data: { daXoa: removed } });
      },
    );
    return new Hono().route('/', router);
  }),
];
