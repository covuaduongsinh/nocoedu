import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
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
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  commitLarkBaseAttendance,
  MAX_LARK_BASE_ROWS,
  previewLarkBaseAttendance,
  type LarkBasePolicies,
} from '../edu/lark-base-diem-danh.js';
import {
  currentUserId,
  needs,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * Direct visual import of attendance records unpacked from a Lark Base `.base` export file.
 *
 * - `POST /diemDanh/nhapLarkBase/xemTruoc`: read-only dry-run plan + balance impact simulation.
 * - `POST /diemDanh/nhapLarkBase/xacNhan`: atomic transaction under `edu:nhap-lark-base` mutex for selected record IDs.
 *
 * Both endpoints require `edu.hocVien` `import`, `edu.diemDanh` `record`, and `edu.buoiHoc` `manage` — matching
 * Administrator (all branches) and Branch Manager (scoped strictly to assigned branches). Coaches and accountants are
 * refused (403).
 */

const Scalar = z
  .union([z.string().max(200), z.number(), z.boolean()])
  .nullable();

const AttendanceRowInput = z.object({
  recordId: z.string().trim().min(1).max(128),
  ngay: z.string().trim().max(32).nullable(),
  lopRecId: z.string().trim().max(128).nullable().default(null),
  lopTen: z.string().trim().max(200).nullable().default(null),
  hocVienRecId: z.string().trim().max(128).nullable().default(null),
  hocVienMa: z.string().trim().max(64).nullable().default(null),
  hocVienTen: z.string().trim().max(200).nullable().default(null),
  coMatRaw: Scalar.default(null),
  lamBtvnRaw: Scalar.default(null),
  yThucRaw: z
    .union([z.string().max(64), z.number()])
    .nullable()
    .default(null),
  nhanXet: z.string().max(2000).nullable().default(null),
  ghiChu: z.string().max(2000).nullable().default(null),
  keHoachDay: z.string().max(4000).nullable().default(null),
  kienThucMoi: z.string().max(4000).nullable().default(null),
  giaoBtvn: z.string().max(4000).nullable().default(null),
  keHoachBuoiSau: z.string().max(4000).nullable().default(null),
});

const PreviewInput = z.object({
  baseTen: z.string().trim().max(200).default('Lark Base'),
  bangTen: z.string().trim().min(1).max(200),
  capNhatDongLark: z.boolean().default(false),
  dong: z.array(AttendanceRowInput).min(1).max(MAX_LARK_BASE_ROWS),
});

const CommitInput = PreviewInput.extend({
  selectedRecordIds: z
    .array(z.string().trim().min(1).max(128))
    .min(1)
    .max(MAX_LARK_BASE_ROWS),
});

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

const PATHS = [
  '/diemDanh/nhapLarkBase/xemTruoc',
  '/diemDanh/nhapLarkBase/xacNhan',
];

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const concurrency = app.container.resolve(concurrencyServiceToken);
    const router = new Hono<EduEnv>();

    for (const path of PATHS) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 8 * 1024 * 1024 }),
      );
    }

    async function resolvePolicies(
      c: Parameters<typeof requiredPolicy>[0],
    ): Promise<LarkBasePolicies> {
      const [
        coSo,
        lop,
        hocVien,
        buoiHocView,
        buoiHocManage,
        diemDanhView,
        diemDanhRecord,
      ] = await Promise.all([
        requiredPolicy(c, 'edu.coSo', 'view', 'eduCoSo'),
        requiredPolicy(c, 'edu.lop', 'view', 'eduLop'),
        requiredPolicy(c, 'edu.hocVien', 'view', 'eduHocVien'),
        requiredPolicy(c, 'edu.buoiHoc', 'view', 'eduBuoiHoc'),
        requiredPolicy(c, 'edu.buoiHoc', 'manage', 'eduBuoiHoc'),
        requiredPolicy(c, 'edu.diemDanh', 'view', 'eduDiemDanh'),
        requiredPolicy(c, 'edu.diemDanh', 'record', 'eduDiemDanh'),
      ]);
      return {
        coSo,
        lop,
        hocVien,
        buoiHocView,
        buoiHocManage,
        diemDanhView,
        diemDanhRecord,
      };
    }

    router.post(
      '/diemDanh/nhapLarkBase/xemTruoc',
      declare(
        'Preview attendance import from a Lark Base (.base) table; writes nothing',
        'previewLarkBaseAttendance',
      ),
      needs('edu.hocVien', 'import'),
      apiValidator('json', PreviewInput),
      async (c) => {
        const policies = await resolvePolicies(c);
        const input = c.req.valid('json');
        const { result } = await previewLarkBaseAttendance(
          database,
          policies,
          input,
        );
        return c.json({ data: result });
      },
    );

    router.post(
      '/diemDanh/nhapLarkBase/xacNhan',
      declare(
        'Commit selected attendance rows from a Lark Base (.base) table atomically',
        'commitLarkBaseAttendance',
      ),
      needs('edu.hocVien', 'import'),
      apiValidator('json', CommitInput),
      async (c) => {
        const policies = await resolvePolicies(c);
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const executor = await (
          await concurrency.getManager()
        ).createSynchronous('edu:nhap-lark-base');
        const summary = await executor.run(() =>
          commitLarkBaseAttendance(database, policies, input, userId),
        );
        return c.json({ data: summary });
      },
    );

    return new Hono().route('/', router);
  }),
];
