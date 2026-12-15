import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import {
  parseViewQuery,
  viewFilter,
  viewSort,
} from '@nocobase/app-plugin-table-views/server';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import {
  buildFilter,
  buildSort,
  type FilterBuilder,
  type FilterNode,
} from '@nocobase/repository-input';
import { Hono } from 'hono';
import { z } from 'zod';

import {
  canThuTableSource,
  hocVienTableSource,
  lopTableSource,
  thanhToanTableSource,
} from '../../shared/edu-table-sources.js';
import { STUDENT_GROUP_FIELDS } from '../../shared/edu-table-plus.js';
import { readNeedCollectionWithMarks } from '../edu/can-thu.js';
import { asText } from '../edu/names.js';
import { readCurrentMarks } from '../edu/phieu-bao.js';
import { LOW_BALANCE_THRESHOLD, todayVn } from '../edu/so-du.js';
import { withRunOutDay } from '../edu/du-bao-thu-doc.js';
import { needs, optionalPolicy, policyOf, type EduEnv } from './edu-support.js';

const StudentListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  filter: z.string().optional(),
  orderBy: z.string().optional(),
  search: z.string().optional(),
  tab: z.enum(['all', 'dang_hoc', 'cho_xep_lop', 'other']).optional(),
  groupBy: z.enum(STUDENT_GROUP_FIELDS).optional(),
});

const PaymentListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  filter: z.string().optional(),
  orderBy: z.string().optional(),
  search: z.string().optional(),
  thang: z
    .string()
    .regex(/^(all|\d{4}-\d{2})$/u)
    .optional(),
});

const ClassListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  filter: z.string().optional(),
  orderBy: z.string().optional(),
  search: z.string().optional(),
  tab: z.enum(['all', 'active', 'closed']).optional(),
});

const NeedCollectionListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  filter: z.string().optional(),
  orderBy: z.string().optional(),
  search: z.string().optional(),
  /** Same meaning as `baoPhuHuynh` of `/soDu/canhBao`; ignored for a caller who sees no tuition. */
  bao: z.enum(['tat_ca', 'chua_bao', 'da_bao']).default('tat_ca'),
});

const PagedListResponse = z.object({
  data: z.array(z.record(z.string(), z.unknown())),
  meta: z.object({
    page: z.number(),
    pageSize: z.number(),
    total: z.number(),
  }),
});

type FilterFn = (f: FilterBuilder) => FilterNode;

function combineFilters(
  parts: readonly (FilterFn | undefined)[],
): ReturnType<typeof buildFilter> | undefined {
  const active = parts.filter((part): part is FilterFn => Boolean(part));
  if (active.length === 0) return undefined;
  return buildFilter((f) =>
    active.length === 1 ? active[0](f) : f.and(active.map((part) => part(f))),
  );
}

/** Waiting for a class: marked so, or studying / on trial without one. Someone on break or gone is not waiting. */
const waitingForClass: FilterFn = (f) =>
  f.or([
    f.string('trangThai').eq('cho_xep_lop'),
    f.and([
      f.number('lopId').empty(),
      f.or([
        f.string('trangThai').eq('dang_hoc'),
        f.string('trangThai').eq('hoc_thu'),
      ]),
    ]),
  ]);

/** Everyone who is neither studying nor waiting for a class. */
const otherStudents: FilterFn = (f) =>
  f.and([
    f.string('trangThai').ne('dang_hoc'),
    f.string('trangThai').ne('cho_xep_lop'),
    f.or([f.string('trangThai').ne('hoc_thu'), f.number('lopId').notEmpty()]),
  ]);

function studentTabFilter(
  tab: 'all' | 'dang_hoc' | 'cho_xep_lop' | 'other' | undefined,
): FilterFn | undefined {
  if (!tab || tab === 'all') return undefined;
  if (tab === 'dang_hoc') return (f) => f.string('trangThai').eq('dang_hoc');
  return tab === 'cho_xep_lop' ? waitingForClass : otherStudents;
}

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of [
      '/hocVien/bang',
      '/thanhToan/bang',
      '/lop/bang',
      '/soDu/canThu/bang',
    ]) {
      router.use(path, auth.required(), authz.middleware());
    }

    router.get(
      '/hocVien/bang',
      describeRoute({
        'x-agent-read-opt-out':
          'Saved table views belong to the signed-in person and are reserved for the table UI.',
        tags: ['NocoEdu'],
        summary:
          'List students with server-side Table Views filter, sort and paging',
        operationId: 'listStudentsTableView',
        responses: {
          '200': dataResponse(PagedListResponse),
          ...apiErrorResponses,
        },
      }),
      needs('edu.hocVien', 'view'),
      apiValidator('query', StudentListQuery),
      async (c) => {
        const q = c.req.valid('query');
        const viewQuery = parseViewQuery(hocVienTableSource, {
          filter: q.filter,
          orderBy: q.orderBy,
          search: q.search,
        });
        const students = database
          .repository('eduHocVien')
          .withPolicy(policyOf(c, 'eduHocVien'));
        const filter = combineFilters([
          studentTabFilter(q.tab),
          viewFilter(hocVienTableSource, viewQuery),
        ]);
        // Rows of one group stay together across pages: the group column leads the order.
        const group = q.groupBy;
        const chosen = viewQuery.sort.length
          ? viewQuery.sort
          : [{ id: 'id', desc: false }];
        const sort = buildSort(
          viewSort(
            group
              ? [
                  { id: group, desc: false },
                  ...chosen.filter((item) => item.id !== group),
                ]
              : chosen,
            { tiebreak: 'id' },
          ),
        );
        const offset = (q.page - 1) * q.pageSize;

        const [rows, total, totalAll, dangHoc, choXepLop, other] =
          await Promise.all([
            students.findMany({ filter, sort, limit: q.pageSize, offset }),
            students.count({ filter }),
            students.count({}),
            students.count({
              filter: buildFilter((f) => f.string('trangThai').eq('dang_hoc')),
            }),
            students.count({ filter: buildFilter(waitingForClass) }),
            students.count({ filter: buildFilter(otherStudents) }),
          ]);
        // Totals and groups cover the whole filtered result inside the caller's record scope, not just this page.
        const sums = await students.aggregate({
          filter,
          aggregate: (a) => ({ soBuoiConLai: a.sum('soBuoiConLai') }),
        });
        const groups = group
          ? await students.groupBy({
              by: [group],
              filter,
              aggregate: (a) => ({
                count: a.count(),
                soBuoiConLai: a.sum('soBuoiConLai'),
              }),
            })
          : undefined;

        const totalAllCount = Number(totalAll) || 0;
        const dangHocCount = Number(dangHoc) || 0;
        const choXepLopCount = Number(choXepLop) || 0;

        return c.json({
          data: rows,
          meta: {
            page: q.page,
            pageSize: q.pageSize,
            total: Number(total) || 0,
            totals: { soBuoiConLai: Number(sums.soBuoiConLai ?? 0) },
            groups: groups?.map((row) => ({
              value: row[group!] ?? null,
              count: Number(row.count),
              soBuoiConLai: Number(row.soBuoiConLai ?? 0),
            })),
            summary: {
              totalAll: totalAllCount,
              dangHoc: dangHocCount,
              choXepLop: choXepLopCount,
              other: Number(other) || 0,
            },
          },
        });
      },
    );

    router.get(
      '/thanhToan/bang',
      describeRoute({
        'x-agent-read-opt-out':
          'Saved table views belong to the signed-in person and are reserved for the table UI.',
        tags: ['NocoEdu'],
        summary:
          'List payments with server-side Table Views filter, sort and paging',
        operationId: 'listPaymentsTableView',
        responses: {
          '200': dataResponse(PagedListResponse),
          ...apiErrorResponses,
        },
      }),
      needs('edu.thanhToan', 'view'),
      apiValidator('query', PaymentListQuery),
      async (c) => {
        const q = c.req.valid('query');
        const viewQuery = parseViewQuery(thanhToanTableSource, {
          filter: q.filter,
          orderBy: q.orderBy,
          search: q.search,
        });
        const payments = database
          .repository('eduThanhToan')
          .withPolicy(policyOf(c, 'eduThanhToan'));
        const monthNode: FilterFn | undefined =
          q.thang && q.thang !== 'all'
            ? (f) => f.string('thang').eq(q.thang!)
            : undefined;
        const filter = combineFilters([
          monthNode,
          viewFilter(thanhToanTableSource, viewQuery),
        ]);
        const sort = buildSort(
          viewSort(viewQuery.sort, {
            tiebreak: 'id',
            fallback: [
              { id: 'ngay', desc: true },
              { id: 'id', desc: true },
            ],
          }),
        );
        const offset = (q.page - 1) * q.pageSize;

        const [rows, total] = await Promise.all([
          payments.findMany({ filter, sort, limit: q.pageSize, offset }),
          payments.count({ filter }),
        ]);

        const studentIds = [
          ...new Set(
            rows
              .map((row) => Number(row.hocVienId))
              .filter((id) => Number.isFinite(id) && id > 0),
          ),
        ];
        const studentMap = new Map<number, { ma: string; hoTen: string }>();
        if (studentIds.length > 0) {
          const studentPolicy = await optionalPolicy(
            c,
            'edu.hocVien',
            'view',
            'eduHocVien',
          );
          if (studentPolicy) {
            const [firstStudentId] = studentIds;
            const students = await database
              .repository('eduHocVien')
              .withPolicy(studentPolicy)
              .findMany({
                filter: buildFilter((f) =>
                  studentIds.length === 1 && firstStudentId !== undefined
                    ? f.number('id').eq(firstStudentId)
                    : f.or(studentIds.map((id) => f.number('id').eq(id))),
                ),
              });
            for (const student of students) {
              studentMap.set(Number(student.id), {
                ma: asText(student.ma),
                hoTen: asText(student.hoTen),
              });
            }
          }
        }

        const data = rows.map((row) => {
          const student = studentMap.get(Number(row.hocVienId));
          return {
            ...row,
            hocVienMa: student?.ma ?? null,
            hocVienTen: student?.hoTen ?? null,
          };
        });

        return c.json({
          data,
          meta: {
            page: q.page,
            pageSize: q.pageSize,
            total: Number(total) || 0,
          },
        });
      },
    );

    router.get(
      '/lop/bang',
      describeRoute({
        'x-agent-read-opt-out':
          'Saved table views belong to the signed-in person and are reserved for the table UI.',
        tags: ['NocoEdu'],
        summary:
          'List classes with server-side Table Views filter, sort and paging',
        operationId: 'listClassesTableView',
        responses: {
          '200': dataResponse(PagedListResponse),
          ...apiErrorResponses,
        },
      }),
      needs('edu.lop', 'view'),
      apiValidator('query', ClassListQuery),
      async (c) => {
        const q = c.req.valid('query');
        const viewQuery = parseViewQuery(lopTableSource, {
          filter: q.filter,
          orderBy: q.orderBy,
          search: q.search,
        });
        const classes = database
          .repository('eduLop')
          .withPolicy(policyOf(c, 'eduLop'));
        const open: FilterFn = (f) => f.string('trangThai').eq('dang_mo');
        const tabNode: FilterFn | undefined =
          q.tab === 'active'
            ? open
            : q.tab === 'closed'
              ? (f) => f.string('trangThai').ne('dang_mo')
              : undefined;
        const filter = combineFilters([
          tabNode,
          viewFilter(lopTableSource, viewQuery),
        ]);
        const sort = buildSort(
          viewSort(
            viewQuery.sort.map((entry) =>
              entry.id === 'levelKey' ? { ...entry, id: 'levelOrder' } : entry,
            ),
            {
              tiebreak: 'id',
              fallback: [{ id: 'id', desc: false }],
            },
          ),
        );
        const offset = (q.page - 1) * q.pageSize;

        // The tab counters cover every class the caller may see, whatever the page or the filters.
        const [rows, total, totalAll, dangMo] = await Promise.all([
          classes.findMany({ filter, sort, limit: q.pageSize, offset }),
          classes.count({ filter }),
          classes.count({}),
          classes.count({ filter: buildFilter(open) }),
        ]);
        const all = Number(totalAll) || 0;
        const openCount = Number(dangMo) || 0;

        return c.json({
          data: rows,
          meta: {
            page: q.page,
            pageSize: q.pageSize,
            total: Number(total) || 0,
            summary: {
              totalAll: all,
              dangMo: openCount,
              daDong: Math.max(0, all - openCount),
            },
          },
        });
      },
    );

    router.get(
      '/soDu/canThu/bang',
      describeRoute({
        'x-agent-read-opt-out':
          'Saved table views belong to the signed-in person and are reserved for the table UI.',
        tags: ['NocoEdu'],
        summary:
          'Students who need to pay, with server-side Table Views filter, sort and paging',
        operationId: 'listNeedCollectionTableView',
        responses: {
          '200': dataResponse(PagedListResponse),
          ...apiErrorResponses,
        },
      }),
      needs('edu.hocVien', 'view'),
      apiValidator('query', NeedCollectionListQuery),
      async (c) => {
        const q = c.req.valid('query');
        const viewQuery = parseViewQuery(canThuTableSource, {
          filter: q.filter,
          orderBy: q.orderBy,
          search: q.search,
        });
        const [payPolicy, packagePolicy] = await Promise.all([
          optionalPolicy(c, 'edu.thanhToan', 'view', 'eduThanhToan'),
          optionalPolicy(c, 'edu.goiHoc', 'view', 'eduGoiHoc'),
        ]);
        const seesMarks = Boolean(payPolicy && packagePolicy);
        const { rows, total } = await readNeedCollectionWithMarks(
          database,
          policyOf(c, 'eduHocVien'),
          {
            limit: q.pageSize,
            offset: (q.page - 1) * q.pageSize,
            where: viewFilter(canThuTableSource, viewQuery),
            sort: buildSort(
              viewSort(viewQuery.sort, {
                tiebreak: 'id',
                fallback: [{ id: 'soBuoiConLai', desc: false }],
              }),
            ),
            told: q.bao,
          },
          seesMarks
            ? (ids) => readCurrentMarks(database.connection(), ids)
            : undefined,
        );

        // The day each student runs out of sessions (D1-07); the day only, never money.
        const withDay = await withRunOutDay(
          database.connection().query,
          rows,
          todayVn(),
        );
        return c.json({
          data: withDay.rows,
          meta: {
            page: q.page,
            pageSize: q.pageSize,
            total,
            summary: {
              nguong: LOW_BALANCE_THRESHOLD,
              coBaoPhuHuynh: seesMarks ? 1 : 0,
              coLichNghi: withDay.coLichNghi ? 1 : 0,
            },
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
