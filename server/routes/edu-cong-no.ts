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

import { debtsOf, owedOf } from '../edu/cong-no.js';
import { asText } from '../edu/names.js';
import { chunksOf, readAllRows } from '../edu/read-all.js';
import {
  auditedTargets,
  currentUserId,
  eduError,
  needs,
  noteAudit,
  policiesOf,
  type EduEnv,
} from './edu-support.js';

/**
 * Debts (L3-3b): the list of packages that still owe money, and the entry of "còn nợ" for a package that was already
 * partly paid before the ledger (a package loaded from Lark).
 *
 * Entering "còn nợ" keeps the sessions the package already added: it only records how much of the tuition was collected
 * before (`daThuTruoc`). It writes no payment, no receipt and no cash-book entry, and it can be done once per package.
 */
const Id = z.coerce.number().int().positive();

const ListInput = z.object({
  trang: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  /** Only the packages loaded from Lark (the ones the accountant has to enter "còn nợ" for). */
  tuLark: z.boolean().default(false),
});

const EnterInput = z.object({
  goiHocId: Id,
  /** What the package still owes, in dong. */
  conNo: z.number().int().min(0).max(1_000_000_000),
  xemTruoc: z.boolean().default(false),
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

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of ['/congNo/danhSach', '/congNo/nhapConNo']) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 16 * 1024 }),
      );
    }

    // --- The packages that still owe money --------------------------------------------------------------------------
    router.post(
      '/congNo/danhSach',
      declare('List the packages that still owe money', 'listDebts'),
      needs('edu.thanhToan', 'view'),
      apiValidator('json', ListInput),
      async (c) => {
        const input = c.req.valid('json');
        const packagePolicy = (await policiesOf(c, 'edu.goiHoc', 'view'))
          .eduGoiHoc;
        if (!packagePolicy)
          throw eduError(
            'PERMISSION_DENIED',
            'EDU_OUT_OF_SCOPE',
            'You may not see the debts.',
          );
        const packages = (
          await readAllRows(
            database,
            'eduGoiHoc',
            packagePolicy,
            undefined,
            20000,
          )
        ).filter((pack) => asText(pack.trangThai) === 'hieu_luc');
        const debts = await debtsOf(
          database.connection(),
          packages.map((pack) => ({
            id: Number(pack.id),
            thanhTien: Number(pack.thanhTien || 0),
          })),
        );
        const owing = packages
          .map((pack) => ({ pack, debt: debts.get(Number(pack.id)) }))
          .filter(
            (entry) =>
              entry.debt !== undefined &&
              entry.debt.conNo > 0 &&
              (!input.tuLark || entry.debt.tuLark),
          )
          .sort(
            (a, b) =>
              (b.debt?.conNo ?? 0) - (a.debt?.conNo ?? 0) ||
              Number(a.pack.id) - Number(b.pack.id),
          );
        const page = owing.slice(
          (input.trang - 1) * input.limit,
          input.trang * input.limit,
        );
        const students = new Map<number, { ma: string; hoTen: string }>();
        for (const part of chunksOf(
          [...new Set(page.map((entry) => Number(entry.pack.hocVienId)))],
          200,
        ))
          for (const row of await database
            .connection()
            .query.selectFrom('eduHocVien')
            .select(['id', 'ma', 'hoTen'])
            .where('id', 'in', part)
            .execute())
            students.set(Number(row.id), {
              ma: asText(row.ma),
              hoTen: asText(row.hoTen),
            });
        return c.json({
          data: {
            tong: owing.length,
            tongNo: owing.reduce(
              (sum, entry) => sum + (entry.debt?.conNo ?? 0),
              0,
            ),
            goi: page.map(({ pack, debt }) => ({
              goiHocId: Number(pack.id),
              hocVienId: Number(pack.hocVienId),
              ma: students.get(Number(pack.hocVienId))?.ma ?? '',
              hoTen: students.get(Number(pack.hocVienId))?.hoTen ?? '',
              soBuoi: Number(pack.soBuoi || 0),
              ngayMua: asText(pack.ngayMua),
              phaiThu: debt?.phaiThu ?? 0,
              daThu: debt?.daThu ?? 0,
              conNo: debt?.conNo ?? 0,
              tuLark: debt?.tuLark ?? false,
              daNhapNo: (debt?.daThuTruoc ?? 0) > 0,
            })),
          },
        });
      },
    );

    // --- The accountant enters what a package still owes ----------------------------------------------------------
    router.post(
      '/congNo/nhapConNo',
      declare('Enter how much a package still owes', 'enterPackageDebt'),
      describeAudit({
        resource: 'eduGoiHoc',
        action: 'enterPackageDebt',
        resolveTargets: auditedTargets,
      }),
      needs('edu.thanhToan', 'manage'),
      apiValidator('json', EnterInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const packagePolicy = (await policiesOf(c, 'edu.goiHoc', 'view'))
          .eduGoiHoc;
        if (!packagePolicy)
          throw eduError(
            'PERMISSION_DENIED',
            'EDU_OUT_OF_SCOPE',
            'You may not enter a debt here.',
          );
        const result = await database.transaction(async (connection) => {
          const pack = await connection
            .repository('eduGoiHoc')
            .withPolicy(packagePolicy)
            .findOne({ filter: { id: input.goiHocId } });
          if (!pack)
            throw eduError(
              'NOT_FOUND',
              'EDU_PACKAGE_NOT_FOUND',
              'Package not found.',
            );
          // Lock the package row before the paid total is read, the way a payment does.
          await connection.query
            .updateTable('eduGoiHoc')
            .set({ trangThai: asText(pack.trangThai) })
            .where('id', '=', input.goiHocId)
            .execute();
          const debt = (
            await debtsOf(connection, [
              { id: input.goiHocId, thanhTien: Number(pack.thanhTien || 0) },
            ])
          ).get(input.goiHocId);
          if (!debt || asText(pack.trangThai) !== 'hieu_luc')
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_PACKAGE_NOT_IN_FORCE',
              'The package is not in force.',
            );
          if (debt.chiaDot)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_DEBT_IS_INSTALMENTS',
              'A package paid in instalments keeps its own debt.',
            );
          if (debt.daThuTruoc > 0)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_DEBT_ALREADY_ENTERED',
              'The debt of this package was already entered.',
            );
          if (debt.phaiThu <= 0)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_PRICE_UNKNOWN',
              'The price of this package is unknown: set it before entering a debt.',
            );
          // What the payments in force already cover, so the debt cannot be more than what is left.
          const open = owedOf(debt.phaiThu, debt.daThuPhieu);
          if (input.conNo > open)
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_DEBT_MORE_THAN_DUE',
              'The debt is more than what the package has left to pay.',
              'conNo',
            );
          const daThuTruoc = open - input.conNo;
          const preview = {
            xemTruoc: input.xemTruoc,
            phaiThu: debt.phaiThu,
            daThuPhieu: debt.daThuPhieu,
            daThuTruoc,
            conNo: input.conNo,
          };
          if (input.xemTruoc) return { ...preview, goiHocId: input.goiHocId };
          await connection.query
            .updateTable('eduGoiHoc')
            .set({
              daThuTruoc,
              nhapNoBoiId: userId,
              nhapNoLuc: new Date(),
            })
            .where('id', '=', input.goiHocId)
            .execute();
          return { ...preview, goiHocId: input.goiHocId };
        });
        if (!result.xemTruoc) noteAudit(c, 'eduGoiHoc', result.goiHocId);
        return c.json({ data: result });
      },
    );

    return new Hono().route('/', router);
  }),
];
