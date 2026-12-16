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
import { databaseManagerToken, type RepositoryPolicy } from '@nocobase/db';
import { buildFilter } from '@nocobase/repository-input';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  LIEN_HE_OPEN_STATUSES,
  isOpenLienHe,
} from '../../shared/edu-lien-he-status.js';
import {
  claimLead,
  LEAD_REASON_MAX,
  leadOwner,
  leadTakers,
  releaseLead,
} from '../edu/kho-lead.js';
import { asText } from '../edu/names.js';
import { chunksOf } from '../edu/read-all.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  optionalPolicy,
  policyOf,
  type EduEnv,
} from './edu-support.js';

const Id = z.coerce.number().int().positive();
const OneLead = z.object({ lienHeId: Id });
const GiveLead = z.object({
  lienHeId: Id,
  nguoiId: z.string().trim().min(1).max(64),
});
const ReleaseLead = z.object({
  lienHeId: Id,
  lyDo: z.string().trim().min(1).max(LEAD_REASON_MAX),
});
const OwnersInput = z.object({
  lienHeIds: z.array(Id).min(1).max(100),
});
const ResultSchema = z.object({}).passthrough();

/**
 * The lead pool of a branch (G5, M04 of `docs/plans/2026-12-16-ke-hoach-dua-nococrm-b2c-vao-nocoedu.md`). A lead is an
 * open admissions contact, "in the pool" while nobody is in charge of it (`eduLienHe.nguoiPhuTrachId` empty).
 *
 * - `POST /khoLead/nhan`: take a lead for oneself (`edu.khoLead` `nhan`). One conditional write decides, so two people
 *   taking the same lead at once give one 200 and one 409 (`EDU_LEAD_TAKEN`); taking one's own lead again is a no-op.
 * - `POST /khoLead/giao`: give a lead to another person in charge (`giao`); the receiver must be an administrator or a
 *   manager of the branch of the lead.
 * - `POST /khoLead/tha`: put a lead back in the pool with a short reason. `giao` may put back any lead of its scope, `nhan`
 *   only a lead the caller has.
 * - `POST /khoLead/nguoiPhuTrach`, `POST /khoLead/nguoiNhan`: the names the board shows and the people a lead can be
 *   given to.
 *
 * Every contact is found through the data scope of the action, so a branch the caller does not hold is "not found". The
 * reason is free text and is never written into the audit trail or a log. Ownership is not writable through the record API.
 */
export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();
    const query = () => database.connection().query;

    for (const path of [
      '/khoLead/nhan',
      '/khoLead/giao',
      '/khoLead/tha',
      '/khoLead/nguoiPhuTrach',
      '/khoLead/nguoiNhan',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 4 * 1024 }),
      );
    }

    const audit = (action: string) =>
      describeAudit({
        resource: 'eduLienHe',
        action,
        captureBody: false,
        redact: { fields: ['lyDo'] },
        resolveTargets: auditedTargets,
      });

    async function staffNames(
      ids: readonly string[],
    ): Promise<Map<string, string>> {
      const names = new Map<string, string>();
      for (const part of chunksOf([...new Set(ids)], 200)) {
        const users = await query()
          .selectFrom('user')
          .select(['id', 'name'])
          .where('id', 'in', part)
          .execute();
        for (const user of users) names.set(asText(user.id), asText(user.name));
      }
      return names;
    }

    /** The contact through the data scope of the action, or 404. */
    async function leadOf(
      policy: RepositoryPolicy,
      id: number,
    ): Promise<Record<string, unknown>> {
      const contact = await database
        .repository('eduLienHe')
        .withPolicy(policy)
        .findOne({ filter: { id } });
      if (!contact) {
        throw eduError(
          'NOT_FOUND',
          'EDU_CONTACT_NOT_FOUND',
          'Contact not found.',
        );
      }
      return contact;
    }

    const closed = () =>
      eduError(
        'FAILED_PRECONDITION',
        'EDU_LEAD_CLOSED',
        'A closed contact is not in the lead pool.',
      );

    router.post(
      '/khoLead/nhan',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Take a lead from the pool of a branch',
        operationId: 'takeLead',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      audit('takeLead'),
      needs('edu.khoLead', 'nhan'),
      apiValidator('json', OneLead),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const contact = await leadOf(policyOf(c, 'eduLienHe'), input.lienHeId);
        if (!isOpenLienHe(contact.trangThai)) throw closed();
        await claimLead(query(), input.lienHeId, userId, new Date());
        const owner = await leadOwner(query(), input.lienHeId);
        if (owner !== userId) {
          throw eduError(
            'ALREADY_EXISTS',
            'EDU_LEAD_TAKEN',
            'Somebody else has taken this lead.',
          );
        }
        noteAudit(c, 'eduLienHe', input.lienHeId);
        return c.json({ data: { id: input.lienHeId } });
      },
    );

    router.post(
      '/khoLead/giao',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Give a lead to another person in charge',
        operationId: 'giveLead',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      audit('giveLead'),
      needs('edu.khoLead', 'giao'),
      apiValidator('json', GiveLead),
      async (c) => {
        const input = c.req.valid('json');
        const contact = await leadOf(policyOf(c, 'eduLienHe'), input.lienHeId);
        if (!isOpenLienHe(contact.trangThai)) throw closed();
        const takers = await leadTakers(database, Number(contact.coSoId));
        if (!takers.includes(input.nguoiId)) {
          throw eduError(
            'INVALID_ARGUMENT',
            'EDU_LEAD_RECEIVER_NOT_ALLOWED',
            'This person cannot take a lead of this branch.',
            'nguoiId',
          );
        }
        await query()
          .updateTable('eduLienHe')
          .set({
            nguoiPhuTrachId: input.nguoiId,
            phuTrachLuc: new Date(),
            daThaLuc: null,
            lyDoTha: null,
          })
          .where('id', '=', input.lienHeId)
          .where('trangThai', 'in', [...LIEN_HE_OPEN_STATUSES])
          .execute();
        noteAudit(c, 'eduLienHe', input.lienHeId);
        return c.json({ data: { id: input.lienHeId } });
      },
    );

    router.post(
      '/khoLead/tha',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Put a lead back in the pool of its branch, with a reason',
        operationId: 'releaseLead',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      audit('releaseLead'),
      apiValidator('json', ReleaseLead),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const giveGate = await optionalPolicy(
          c,
          'edu.khoLead',
          'giao',
          'eduLienHe',
        );
        const takeGate = await optionalPolicy(
          c,
          'edu.khoLead',
          'nhan',
          'eduLienHe',
        );
        const policy = giveGate ?? takeGate;
        if (!policy) {
          throw eduError(
            'PERMISSION_DENIED',
            'EDU_PERMISSION_DENIED',
            'This action is not allowed.',
          );
        }
        const contact = await leadOf(policy, input.lienHeId);
        if (!isOpenLienHe(contact.trangThai)) throw closed();
        const owner = await leadOwner(query(), input.lienHeId);
        if (owner == null) {
          throw eduError(
            'ALREADY_EXISTS',
            'EDU_LEAD_IN_POOL',
            'This lead is already in the pool.',
          );
        }
        // Whoever only holds `nhan` puts back a lead of their own, never somebody else's.
        if (!giveGate && owner !== userId) {
          throw eduError(
            'PERMISSION_DENIED',
            'EDU_PERMISSION_DENIED',
            'This action is not allowed.',
          );
        }
        const released = await releaseLead(
          query(),
          input.lienHeId,
          owner,
          input.lyDo,
          new Date(),
        );
        if (!released) {
          throw eduError(
            'ALREADY_EXISTS',
            'EDU_LEAD_TAKEN',
            'Somebody else has taken this lead.',
          );
        }
        noteAudit(c, 'eduLienHe', input.lienHeId);
        return c.json({ data: { id: input.lienHeId } });
      },
    );

    router.post(
      '/khoLead/nguoiPhuTrach',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'The person in charge of each contact the caller sees',
        operationId: 'leadOwners',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      needs('edu.tuyenSinh', 'view'),
      apiValidator('json', OwnersInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const seen = await database
          .repository('eduLienHe')
          .withPolicy(policyOf(c, 'eduLienHe'))
          .findMany({
            filter: buildFilter((f) =>
              f.or(input.lienHeIds.map((id) => f.number('id').eq(id))),
            ),
            limit: input.lienHeIds.length,
          });
        const owners = new Map<number, string>();
        for (const row of seen) {
          const owner = asText(row.nguoiPhuTrachId);
          if (owner) owners.set(Number(row.id), owner);
        }
        const names = await staffNames([...owners.values()]);
        return c.json({
          data: {
            nguoi: [...owners].map(([lienHeId, nguoiId]) => ({
              lienHeId,
              nguoiId,
              ten: names.get(nguoiId) ?? '',
              laToi: nguoiId === userId,
            })),
          },
        });
      },
    );

    router.post(
      '/khoLead/nguoiNhan',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Who a lead can be given to',
        operationId: 'leadReceivers',
        responses: { '200': dataResponse(ResultSchema), ...apiErrorResponses },
      }),
      needs('edu.khoLead', 'giao'),
      apiValidator('json', OneLead),
      async (c) => {
        const input = c.req.valid('json');
        const contact = await leadOf(policyOf(c, 'eduLienHe'), input.lienHeId);
        const ids = await leadTakers(database, Number(contact.coSoId));
        const names = await staffNames(ids);
        return c.json({
          data: {
            nguoi: ids
              .map((id) => ({ id, ten: names.get(id) ?? '' }))
              .sort((a, b) => a.ten.localeCompare(b.ten, 'vi')),
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
