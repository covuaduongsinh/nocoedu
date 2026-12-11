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

import {
  generateEduReport,
  MAX_REPORT_ROWS,
  readAllWithPolicy,
  ReportInput,
} from '../edu/bao-cao.js';
import { FORGOTTEN_LIST, isForgotten, oldestFirst } from '../edu/buoi-quen.js';
import { toCsv } from '../edu/csv.js';
import { missingData } from '../edu/du-lieu-thieu.js';
import { asText } from '../edu/names.js';
import { todayVn } from '../edu/so-du.js';
import {
  currentUserId,
  eduError,
  needs,
  optionalPolicy,
  policiesOf,
  type EduEnv,
} from './edu-support.js';

export const MAX_ROWS = MAX_REPORT_ROWS;

type Row = Record<string, unknown>;
const num = (value: unknown): number => Number(value);

const chunks = <T>(items: readonly T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
};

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

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();
    const q = () => database.connection().query;

    const denied = () =>
      eduError(
        'PERMISSION_DENIED',
        'EDU_PERMISSION_DENIED',
        'This report is not allowed.',
      );

    for (const path of [
      '/baoCao/xem',
      '/baoCao/xuatCsv',
      '/baoCao/duLieuThieu',
      '/trangChu/tomTat',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 8 * 1024 }),
      );
    }

    router.post(
      '/baoCao/xem',
      declare('Show a report', 'showReport'),
      apiValidator('json', ReportInput),
      async (c) => {
        const input = c.req.valid('json');
        const report = await generateEduReport(database, c.get('authz'), input);
        return c.json({ data: report });
      },
    );

    // What the import left incomplete (D1-12): counts and up to 50 sample rows per group. Each group is read through the
    // policy of its own table; a group the caller may not read is left out. Nothing at all to read is a 403.
    router.post(
      '/baoCao/duLieuThieu',
      declare('Data still to complete', 'missingDataReport'),
      apiValidator(
        'json',
        z.object({ coSoId: z.coerce.number().int().positive().optional() }),
      ),
      async (c) => {
        const { coSoId } = c.req.valid('json');
        const [students, parents, links, packages, payments] =
          await Promise.all([
            optionalPolicy(c, 'edu.hocVien', 'view', 'eduHocVien'),
            optionalPolicy(c, 'edu.phuHuynh', 'view', 'eduPhuHuynh'),
            optionalPolicy(c, 'edu.lienKet', 'view', 'eduHocVienPhuHuynh'),
            optionalPolicy(c, 'edu.goiHoc', 'view', 'eduGoiHoc'),
            optionalPolicy(c, 'edu.thanhToan', 'view', 'eduThanhToan'),
          ]);
        if (!students && !parents && !links && !packages && !payments) {
          throw denied();
        }
        const groups = await missingData(
          database.connection(),
          { students, parents, links, packages, payments },
          coSoId,
        );
        return c.json({ data: { nhom: groups } });
      },
    );

    router.post(
      '/baoCao/xuatCsv',
      declare('Export a report as CSV', 'exportReport'),
      apiValidator('json', ReportInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        await policiesOf(c, 'edu.baoCao', 'export');
        const report = await generateEduReport(database, c.get('authz'), input);
        await q()
          .insertInto('eduXuatDuLieuNhatKy')
          .values({
            userId,
            loai: `bao_cao_${input.loai}`,
            boLoc: {
              tuNgay: input.tuNgay ?? null,
              denNgay: input.denNgay ?? null,
              tuThang: input.tuThang ?? null,
              denThang: input.denThang ?? null,
            },
            soDong: report.rows.length,
            createdAt: new Date(),
          })
          .execute();
        const csv = toCsv(
          report.columns.map((column) => column.label),
          report.rows.map((row) =>
            report.columns.map((column) => row[column.key]),
          ),
        );
        return new Response(csv, {
          headers: {
            'content-type': 'text/csv; charset=utf-8',
            'content-disposition': `attachment; filename="bao-cao-${input.loai}.csv"`,
            'cache-control': 'no-store',
          },
        });
      },
    );

    router.post(
      '/trangChu/tomTat',
      declare('Today at a glance for the signed-in role', 'homeSummary'),
      needs('edu.buoiHoc', 'view'),
      async (c) => {
        const today = todayVn();
        const policies = await policiesOf(c, 'edu.buoiHoc', 'view');
        const sessionPolicy = policies.eduBuoiHoc;
        if (!sessionPolicy) throw denied();
        const sessions = await readAllWithPolicy(
          database,
          'eduBuoiHoc',
          sessionPolicy,
          (f: { string: (n: string) => { eq: (v: string) => unknown } }) =>
            f.string('ngay').eq(today),
        );
        const pending = await readAllWithPolicy(
          database,
          'eduBuoiHoc',
          sessionPolicy,
          (f: { string: (n: string) => { eq: (v: string) => unknown } }) =>
            f.string('trangThai').eq('du_kien'),
        );
        const lops = new Map<number, string>();
        for (const part of chunks(
          [...new Set([...sessions, ...pending].map((s) => num(s.lopId)))],
          200,
        )) {
          const rows = await q()
            .selectFrom('eduLop')
            .select(['id', 'ten'])
            .where('id', 'in', part)
            .execute();
          for (const row of rows) lops.set(num(row.id), asText(row.ten));
        }
        const view = (s: Row) => ({
          id: num(s.id),
          lopId: num(s.lopId),
          lop: lops.get(num(s.lopId)) ?? '',
          ngay: asText(s.ngay),
          gioBatDau: asText(s.gioBatDau),
          gioKetThuc: asText(s.gioKetThuc),
          daDiemDanh: s.trangThai === 'da_diem_danh',
        });
        // A holiday session keeps its stored status, so it is left out here rather than waiting forever.
        const { query } = database.connection();
        const holidays = await query
          .selectFrom('eduNgayNghi')
          .select(['tuNgay', 'denNgay', 'coSoId'])
          .where('trangThai', '=', 'hieu_luc')
          .execute();
        const lopBranches = await query
          .selectFrom('eduLop')
          .select(['id', 'coSoId'])
          .execute();
        const branchOf = new Map(
          lopBranches.map((row) => [Number(row.id), Number(row.coSoId)]),
        );
        const closed = (s: (typeof pending)[number]): boolean =>
          holidays.some(
            (h) =>
              asText(h.tuNgay) <= asText(s.ngay) &&
              asText(s.ngay) <= asText(h.denNgay) &&
              (h.coSoId === null ||
                Number(h.coSoId) === branchOf.get(Number(s.lopId))),
          );
        const now = new Date();
        const forgotten = pending
          .filter((s) => isForgotten(s, now) && !closed(s))
          .sort(oldestFirst);
        return c.json({
          data: {
            homNay: sessions.map(view),
            chuaDiemDanh: forgotten.slice(0, FORGOTTEN_LIST).map(view),
            tongChuaDiemDanh: forgotten.length,
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
