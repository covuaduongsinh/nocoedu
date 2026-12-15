import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
  listResponse,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';
import { z } from 'zod';

import { studentsWithConsent } from '../edu/dong-y.js';
import { anyOf, byId } from '../edu/filters.js';
import { resolveChain } from '../edu/gop-trung.js';
import { asText, shortName } from '../edu/names.js';
import { eduError, needs, policyOf, type EduEnv } from './edu-support.js';

/**
 * Read-only API for the other applications of the club (NocoLMS, NocoFEN). NocoEdu owns student and parent data;
 * they only read what they need: a student code, a short name, the level and the class, and a parent code. Only
 * students with a valid learning consent are listed. The routes are GET only and paginated; the callers are service
 * accounts that hold nothing but the `edu_api_doc` permission set, so every other NocoEdu route answers them 403.
 */
const Page = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const StudentSchema = z.object({
  ma: z.string(),
  tenVietTat: z.string(),
  levelKey: z.string(),
  levelOrder: z.number(),
  lop: z.object({ ma: z.string(), ten: z.string() }).nullable(),
});
const ParentSchema = z.object({ ma: z.string() });

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use('/ext/hocVien', auth.required(), authz.middleware());
    router.use('/ext/phuHuynh', auth.required(), authz.middleware());
    router.use('/ext/phuHuynh/maGiu', auth.required(), authz.middleware());

    /** Student ids whose learning consent is in force. */
    const consentedStudentIds = async (): Promise<number[]> => [
      ...(await studentsWithConsent(database.query(), 'hoc_tap')),
    ];

    router.get(
      '/ext/hocVien',
      describeRoute({
        'x-agent-read-opt-out':
          'Read by other NocoEdu-connected applications through their own integration key, not by the Agent.',
        tags: ['NocoEdu API'],
        summary: 'List students for other applications',
        operationId: 'extListStudents',
        responses: { '200': listResponse(StudentSchema), ...apiErrorResponses },
      }),
      needs('edu.ext', 'readStudents'),
      apiValidator('query', Page),
      async (c) => {
        const { page, pageSize } = c.req.valid('query');
        const ids = await consentedStudentIds();
        if (!ids.length)
          return c.json({ data: [], meta: { page, pageSize, total: 0 } });
        const students = database
          .repository('eduHocVien')
          .withPolicy(policyOf(c, 'eduHocVien'));
        const filter = anyOf('id', ids);
        const [rows, total] = await Promise.all([
          students.findMany({
            filter,
            sort: byId,
            limit: pageSize,
            offset: (page - 1) * pageSize,
          }),
          students.count({ filter }),
        ]);
        const lopIds = [
          ...new Set(
            rows
              .map((row) => row.lopId)
              .filter((v) => v != null)
              .map(Number),
          ),
        ];
        const lops = new Map<number, { ma: string; ten: string }>();
        if (lopIds.length) {
          const found = await database
            .repository('eduLop')
            .withPolicy(policyOf(c, 'eduLop'))
            .findMany({ filter: anyOf('id', lopIds) });
          for (const lop of found)
            lops.set(Number(lop.id), {
              ma: asText(lop.ma),
              ten: asText(lop.ten),
            });
        }
        return c.json({
          data: rows.map((row) => ({
            ma: asText(row.ma),
            tenVietTat: shortName(asText(row.hoTen)),
            levelKey: asText(row.levelKey),
            levelOrder: Number(row.levelOrder),
            lop:
              row.lopId == null ? null : (lops.get(Number(row.lopId)) ?? null),
          })),
          meta: { page, pageSize, total },
        });
      },
    );

    router.get(
      '/ext/phuHuynh',
      describeRoute({
        'x-agent-read-opt-out':
          'Read by other NocoEdu-connected applications through their own integration key, not by the Agent.',
        tags: ['NocoEdu API'],
        summary: 'List parent codes for other applications',
        operationId: 'extListParents',
        responses: { '200': listResponse(ParentSchema), ...apiErrorResponses },
      }),
      needs('edu.ext', 'readParents'),
      apiValidator('query', Page),
      async (c) => {
        const { page, pageSize } = c.req.valid('query');
        const studentIds = await consentedStudentIds();
        if (!studentIds.length)
          return c.json({ data: [], meta: { page, pageSize, total: 0 } });
        const links = await database
          .query()
          .selectFrom('eduHocVienPhuHuynh')
          .select('phuHuynhId')
          .where('hocVienId', 'in', studentIds)
          .execute();
        // A merged parent (D2-05) is never listed: its code is answered by `/ext/phuHuynh/maGiu`.
        const merged = new Set(
          (
            await database
              .query()
              .selectFrom('eduPhuHuynh')
              .select('id')
              .where('gopVaoId', 'is not', null)
              .execute()
          ).map((row) => Number(row.id)),
        );
        const ids = [
          ...new Set(links.map((row) => Number(row.phuHuynhId))),
        ].filter((id) => !merged.has(id));
        if (!ids.length)
          return c.json({ data: [], meta: { page, pageSize, total: 0 } });
        const parents = database
          .repository('eduPhuHuynh')
          .withPolicy(policyOf(c, 'eduPhuHuynh'));
        const filter = anyOf('id', ids);
        const [rows, total] = await Promise.all([
          parents.findMany({
            filter,
            sort: byId,
            limit: pageSize,
            offset: (page - 1) * pageSize,
          }),
          parents.count({ filter }),
        ]);
        return c.json({
          data: rows.map((row) => ({ ma: asText(row.ma) })),
          meta: { page, pageSize, total },
        });
      },
    );

    // D2-05: another application that kept the code of a parent merged since asks which code stands for it now. The
    // answer is the code of the parent kept at the end of the chain, and only when that parent is one the list above
    // would return (a child with a learning consent): any other code is 404, so codes cannot be probed.
    router.get(
      '/ext/phuHuynh/maGiu',
      describeRoute({
        'x-agent-read-opt-out':
          'Read by other NocoEdu-connected applications through their own integration key, not by the Agent.',
        tags: ['NocoEdu API'],
        summary: 'The code a parent code stands for after a merge',
        operationId: 'extResolveParentCode',
        responses: {
          '200': dataResponse(ParentSchema),
          ...apiErrorResponses,
        },
      }),
      needs('edu.ext', 'readParents'),
      apiValidator('query', z.object({ ma: z.string().trim().min(1).max(32) })),
      async (c) => {
        const { ma } = c.req.valid('query');
        const notFound = () =>
          eduError('NOT_FOUND', 'EDU_PARENT_NOT_FOUND', 'Parent not found.');
        const start = await database
          .query()
          .selectFrom('eduPhuHuynh')
          .select('id')
          .where('ma', '=', ma)
          .executeTakeFirst();
        if (!start) throw notFound();
        // The merged parents are few: one read, then the chain is followed in memory.
        const mergedInto = new Map(
          (
            await database
              .query()
              .selectFrom('eduPhuHuynh')
              .select(['id', 'gopVaoId'])
              .where('gopVaoId', 'is not', null)
              .execute()
          ).map((row) => [Number(row.id), Number(row.gopVaoId)]),
        );
        const found = resolveChain(
          Number(start.id),
          (id) => mergedInto.get(id) ?? null,
        );
        if (found === undefined) throw notFound();
        const studentIds = await consentedStudentIds();
        const linked = studentIds.length
          ? await database
              .query()
              .selectFrom('eduHocVienPhuHuynh')
              .select('id')
              .where('phuHuynhId', '=', found)
              .where('hocVienId', 'in', studentIds)
              .executeTakeFirst()
          : undefined;
        if (!linked) throw notFound();
        const kept = await database
          .repository('eduPhuHuynh')
          .withPolicy(policyOf(c, 'eduPhuHuynh'))
          .findOne({ filter: { id: found } });
        if (!kept) throw notFound();
        return c.json({ data: { ma: asText(kept.ma) } });
      },
    );

    return new Hono().route('/', router);
  }),
];
