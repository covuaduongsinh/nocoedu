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
import {
  buildFilter,
  buildSort,
  type FilterNode,
} from '@nocobase/repository-input';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  QUICK_SEARCH_GROUP_LIMIT,
  QUICK_SEARCH_MAX,
  QUICK_SEARCH_MIN,
} from '../../shared/edu-tim-nhanh.js';
import { asText, normalizePhone } from '../edu/names.js';
import { eduError, optionalPolicy, type EduEnv } from './edu-support.js';

const Input = z.object({
  q: z.string().trim().min(QUICK_SEARCH_MIN).max(QUICK_SEARCH_MAX),
  limit: z.number().int().min(1).max(QUICK_SEARCH_GROUP_LIMIT).default(5),
});

const numberOrNull = (value: unknown): number | null =>
  value == null ? null : Number(value);

/** A phone number is never returned whole: only the last four digits, enough to tell two families apart. */
export function phoneTail(value: unknown): string | null {
  const digits = normalizePhone(asText(value));
  return digits.length === 0 ? null : digits.slice(-4);
}

/** The search is by phone when the text is only digits and the usual separators and has at least three digits. */
export function phoneQuery(q: string): string | null {
  if (!/^[\d\s.+()-]+$/u.test(q)) return null;
  const digits = normalizePhone(q);
  return digits.length >= 3 ? digits : null;
}

/**
 * `POST /timNhanh`: one search box over contacts, parents, students and classes (M17 of
 * `docs/plans/2026-12-16-ke-hoach-dua-nococrm-b2c-vao-nocoedu.md`). It is read-only and adds no permission: every group
 * is read through the policy of the action that owns it (`edu.tuyenSinh`, `edu.phuHuynh`, `edu.hocVien`, `edu.lop`,
 * each `view`), so a branch, a role or a scope the caller does not hold simply yields no group. A caller who holds none
 * of the four is refused. Answers hold the kind, the id, a code or a name, the branch and the last four digits of a
 * phone; never a full phone number, and the search text is never logged.
 */
export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use(
      '/timNhanh',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 1024 }),
    );

    async function search(
      policy: RepositoryPolicy,
      collection: string,
      filter: FilterNode,
      limit: number,
    ): Promise<Record<string, unknown>[]> {
      const rows = await database
        .repository(collection)
        .withPolicy(policy)
        .findMany({
          filter,
          sort: buildSort((s) => [s.field('id').desc()]),
          limit,
        });
      return rows;
    }

    router.post(
      '/timNhanh',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Quick search over contacts, parents, students and classes',
        operationId: 'quickSearch',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      apiValidator('json', Input),
      async (c) => {
        const input = c.req.valid('json');
        const [contactPolicy, parentPolicy, studentPolicy, classPolicy] =
          await Promise.all([
            optionalPolicy(c, 'edu.tuyenSinh', 'view', 'eduLienHe'),
            optionalPolicy(c, 'edu.phuHuynh', 'view', 'eduPhuHuynh'),
            optionalPolicy(c, 'edu.hocVien', 'view', 'eduHocVien'),
            optionalPolicy(c, 'edu.lop', 'view', 'eduLop'),
          ]);
        if (!contactPolicy && !parentPolicy && !studentPolicy && !classPolicy) {
          throw eduError(
            'PERMISSION_DENIED',
            'EDU_PERMISSION_DENIED',
            'This action is not allowed.',
          );
        }

        const phone = phoneQuery(input.q);
        const named = (fields: readonly string[], phoneField?: string) =>
          buildFilter((f) =>
            f.or([
              ...fields.map((field) =>
                f.string(field).includes(input.q, { mode: 'insensitive' }),
              ),
              ...(phone && phoneField
                ? [f.string(phoneField).includes(phone)]
                : []),
            ]),
          );

        const [contacts, parents, students, classes] = await Promise.all([
          contactPolicy
            ? search(
                contactPolicy,
                'eduLienHe',
                named(['hoTen'], 'soDienThoai'),
                input.limit,
              )
            : [],
          parentPolicy
            ? search(
                parentPolicy,
                'eduPhuHuynh',
                named(['hoTen', 'ma'], 'soDienThoai'),
                input.limit,
              )
            : [],
          studentPolicy
            ? search(
                studentPolicy,
                'eduHocVien',
                named(['hoTen', 'ma']),
                input.limit,
              )
            : [],
          classPolicy
            ? search(classPolicy, 'eduLop', named(['ten', 'ma']), input.limit)
            : [],
        ]);

        return c.json({
          data: {
            lienHe: contacts.map((row) => ({
              id: Number(row.id),
              hoTen: asText(row.hoTen),
              coSoId: numberOrNull(row.coSoId),
              trangThai: asText(row.trangThai),
              dienThoaiCuoi: phoneTail(row.soDienThoai),
            })),
            phuHuynh: parents.map((row) => ({
              id: Number(row.id),
              ma: asText(row.ma),
              hoTen: asText(row.hoTen),
              dienThoaiCuoi: phoneTail(row.soDienThoai),
            })),
            hocVien: students.map((row) => ({
              id: Number(row.id),
              ma: asText(row.ma),
              hoTen: asText(row.hoTen),
              coSoId: numberOrNull(row.coSoId),
              trangThai: asText(row.trangThai),
            })),
            lop: classes.map((row) => ({
              id: Number(row.id),
              ma: asText(row.ma),
              ten: asText(row.ten),
              coSoId: numberOrNull(row.coSoId),
              trangThai: asText(row.trangThai),
            })),
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
