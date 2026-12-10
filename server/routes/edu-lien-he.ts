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

import { asText } from '../edu/names.js';
import { addDays, todayVn } from '../edu/so-du.js';
import {
  auditedTargets,
  eduError,
  needs,
  noteAudit,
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
export const CONTACT_DEPENDENTS: readonly string[] = ['eduTuongTac'];

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of ['/lienHe/donQuaHan', '/lienHe/xoa']) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 1024 }),
      );
    }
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
              .updateTable('eduHocThu')
              .set({ lienHeId: null })
              .where('lienHeId', '=', Number(row.id))
              .execute();
            await connection.query
              .updateTable('eduSuKienDangKy')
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
