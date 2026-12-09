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

import { donGiaOf, priceOn, snapshotOf } from '../edu/bang-gia.js';
import { debtsOf } from '../edu/cong-no.js';
import { asText } from '../edu/names.js';
import { chunksOf, readAllRows } from '../edu/read-all.js';
import { todayVn } from '../edu/so-du.js';
import { GOI_40_FIRST, addDays } from '../edu/thu-dot.js';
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
 * The 40-session package (L3-4): the second instalment's deadline, the overdue list, the conversion of an overdue 40 into
 * a 20, the gift handed over, and the monthly cost of gifts.
 *
 * The system never converts a package by itself: the list shows the overdue ones, and the manager (or the administrator)
 * presses "Chuyển thành gói 20", after a preview. A gift and a waived book are not money: nothing here writes a cash-book
 * entry.
 */
const Id = z.coerce.number().int().positive();

const ConvertInput = z.object({
  goiHocId: Id,
  xemTruoc: z.boolean().default(false),
});
const GiftInput = z.object({ goiHocId: Id });
const CostInput = z.object({
  tuThang: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  denThang: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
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

/** The gift of a package is worth showing only when there is one. */
const hasGift = (qua: unknown, value: unknown): boolean =>
  asText(qua) !== '' && Number(value || 0) > 0;

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    for (const path of [
      '/goi40/danhSach',
      '/goi40/chuyenGoi20',
      '/goiHoc/traoQua',
      '/baoCao/chiPhiQua',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 16 * 1024 }),
      );
    }

    // --- 40-session packages waiting for their second instalment, overdue first ---------------------------------
    router.post(
      '/goi40/danhSach',
      declare(
        'List the 40-session packages waiting for the second instalment',
        'listFortyPackages',
      ),
      needs('edu.goiHoc', 'view'),
      async (c) => {
        const packagePolicy = (await policiesOf(c, 'edu.goiHoc', 'view'))
          .eduGoiHoc;
        if (!packagePolicy)
          throw eduError(
            'PERMISSION_DENIED',
            'EDU_OUT_OF_SCOPE',
            'You may not see the packages here.',
          );
        const connection = database.connection();
        const waiting = await connection.query
          .selectFrom('eduGoiHoc')
          .select(['id', 'hanNopDot2'])
          .where('hanNopDot2', 'is not', null)
          .where('chuyenGoi20Luc', 'is', null)
          .where('trangThai', '=', 'hieu_luc')
          .execute();
        if (waiting.length === 0)
          return c.json({ data: { tong: 0, quaHan: 0, goi: [] } });
        const dueOf = new Map(
          waiting.map((row) => [Number(row.id), asText(row.hanNopDot2)]),
        );
        const packages = (
          await readAllRows(
            database,
            'eduGoiHoc',
            packagePolicy,
            undefined,
            20000,
          )
        ).filter((pack) => dueOf.has(Number(pack.id)));
        const debts = await debtsOf(
          connection,
          packages.map((pack) => ({
            id: Number(pack.id),
            thanhTien: Number(pack.thanhTien || 0),
          })),
        );
        const day = todayVn();
        const owing = packages
          .map((pack) => ({
            pack,
            conNo: debts.get(Number(pack.id))?.conNo ?? 0,
            han: dueOf.get(Number(pack.id)) ?? '',
          }))
          // Paid up before the deadline or after it, it stays a 40 and leaves this list.
          .filter((entry) => entry.conNo > 0)
          .sort(
            (a, b) =>
              a.han.localeCompare(b.han) ||
              Number(a.pack.id) - Number(b.pack.id),
          );
        const students = new Map<number, { ma: string; hoTen: string }>();
        for (const part of chunksOf(
          [...new Set(owing.map((entry) => Number(entry.pack.hocVienId)))],
          200,
        ))
          for (const row of await connection.query
            .selectFrom('eduHocVien')
            .select(['id', 'ma', 'hoTen'])
            .where('id', 'in', part)
            .execute())
            students.set(Number(row.id), {
              ma: asText(row.ma),
              hoTen: asText(row.hoTen),
            });
        const goi = owing.map(({ pack, conNo, han }) => ({
          goiHocId: Number(pack.id),
          hocVienId: Number(pack.hocVienId),
          ma: students.get(Number(pack.hocVienId))?.ma ?? '',
          hoTen: students.get(Number(pack.hocVienId))?.hoTen ?? '',
          hanNop: han,
          conNo,
          quaHan: han < day,
          // The "Hôm nay" page reminds from two days before the deadline.
          sapDenHan: han >= day && han <= addDays(day, 2),
        }));
        return c.json({
          data: {
            tong: goi.length,
            quaHan: goi.filter((row) => row.quaHan).length,
            goi,
          },
        });
      },
    );

    // --- Turn an overdue 40 into a 20: never by itself, only when somebody presses the button ------------------
    router.post(
      '/goi40/chuyenGoi20',
      declare(
        'Turn an overdue 40-session package into a 20',
        'convertFortyToTwenty',
      ),
      describeAudit({
        resource: 'eduGoiHoc',
        action: 'convertFortyToTwenty',
        resolveTargets: auditedTargets,
      }),
      needs('edu.goiHocChuyen', 'convert'),
      apiValidator('json', ConvertInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const packagePolicy = (
          await policiesOf(c, 'edu.goiHocChuyen', 'convert')
        ).eduGoiHoc;
        if (!packagePolicy)
          throw eduError(
            'PERMISSION_DENIED',
            'EDU_OUT_OF_SCOPE',
            'You may not convert a package here.',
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
          // The lock a payment takes, so a payment cannot slip in between the checks and the change.
          await connection.query
            .updateTable('eduGoiHoc')
            .set({ trangThai: asText(pack.trangThai) })
            .where('id', '=', input.goiHocId)
            .execute();
          const extra = await connection.query
            .selectFrom('eduGoiHoc')
            .select(['soNgayHanNop', 'hanNopDot2', 'chuyenGoi20Luc', 'qua'])
            .where('id', '=', input.goiHocId)
            .executeTakeFirstOrThrow();
          const refuse = (code: string, message: string): never => {
            throw eduError('FAILED_PRECONDITION', code, message);
          };
          if (asText(pack.trangThai) !== 'hieu_luc')
            refuse('EDU_PACKAGE_NOT_IN_FORCE', 'The package is not in force.');
          if (extra.soNgayHanNop === null || extra.soNgayHanNop === undefined)
            refuse(
              'EDU_NOT_FORTY_PACKAGE',
              'This is not a 40-session package.',
            );
          if (extra.chuyenGoi20Luc)
            refuse(
              'EDU_ALREADY_CONVERTED',
              'The package was already turned into a 20.',
            );
          if (!extra.hanNopDot2)
            refuse(
              'EDU_FORTY_NOT_STARTED',
              'The first instalment of this package was not paid.',
            );
          const day = todayVn();
          if (asText(extra.hanNopDot2) >= day)
            refuse(
              'EDU_FORTY_NOT_OVERDUE',
              'The second instalment is not overdue yet.',
            );
          const debt = (
            await debtsOf(connection, [
              { id: input.goiHocId, thanhTien: Number(pack.thanhTien || 0) },
            ])
          ).get(input.goiHocId);
          // Paid up before the button was pressed: it stays a 40 and the button is gone.
          if (!debt || debt.conNo <= 0)
            refuse(
              'EDU_FORTY_ALREADY_PAID',
              'The package is paid up: it stays a 40.',
            );
          if (debt && debt.daThuPhieu !== GOI_40_FIRST.soTien)
            refuse(
              'EDU_CONVERT_NEEDS_FIRST_INSTALMENT_ONLY',
              'Only the first instalment may be paid: void the other payments first.',
            );
          const price = await priceOn(connection.query, 20, day);
          if (!price)
            refuse(
              'EDU_PRICE_UNKNOWN',
              'The price list has no 20-session package.',
            );
          const twenty = price as NonNullable<typeof price>;
          const paid = debt?.daThuPhieu ?? 0;
          const preview = {
            goiHocId: input.goiHocId,
            xemTruoc: input.xemTruoc,
            soBuoi: twenty.soBuoi,
            hocPhi: twenty.hocPhi,
            daThu: paid,
            tienSachPhaiNop: twenty.tienSach,
            conNo: twenty.hocPhi + twenty.tienSach - paid,
            quaCu: asText(extra.qua) || null,
            quaMoi: twenty.qua,
          };
          if (input.xemTruoc) return preview;
          await connection.query
            .updateTable('eduGoiHoc')
            .set({
              soBuoi: twenty.soBuoi,
              donGia: donGiaOf(twenty),
              thanhTien: twenty.hocPhi,
              ...snapshotOf(twenty),
              soNgayHanNop: null,
              hanNopDot2: null,
              chuyenGoi20Luc: new Date(),
              chuyenGoi20BoiId: userId,
            })
            .where('id', '=', input.goiHocId)
            .execute();
          return preview;
        });
        if (!result.xemTruoc) noteAudit(c, 'eduGoiHoc', result.goiHocId);
        return c.json({ data: result });
      },
    );

    // --- Mark the gift handed over (only when the package is paid up) ----------------------------------------------
    router.post(
      '/goiHoc/traoQua',
      declare('Mark the gift of a package as handed over', 'handOverGift'),
      describeAudit({
        resource: 'eduGoiHoc',
        action: 'handOverGift',
        resolveTargets: auditedTargets,
      }),
      needs('edu.goiHoc', 'manage'),
      apiValidator('json', GiftInput),
      async (c) => {
        const { goiHocId } = c.req.valid('json');
        const userId = currentUserId(c);
        const packagePolicy = (await policiesOf(c, 'edu.goiHoc', 'view'))
          .eduGoiHoc;
        if (!packagePolicy)
          throw eduError(
            'PERMISSION_DENIED',
            'EDU_OUT_OF_SCOPE',
            'You may not hand over a gift here.',
          );
        await database.transaction(async (connection) => {
          const pack = await connection
            .repository('eduGoiHoc')
            .withPolicy(packagePolicy)
            .findOne({ filter: { id: goiHocId } });
          if (!pack)
            throw eduError(
              'NOT_FOUND',
              'EDU_PACKAGE_NOT_FOUND',
              'Package not found.',
            );
          await connection.query
            .updateTable('eduGoiHoc')
            .set({ trangThai: asText(pack.trangThai) })
            .where('id', '=', goiHocId)
            .execute();
          const extra = await connection.query
            .selectFrom('eduGoiHoc')
            .select('quaDaTraoLuc')
            .where('id', '=', goiHocId)
            .executeTakeFirstOrThrow();
          const refuse = (code: string, message: string): never => {
            throw eduError('FAILED_PRECONDITION', code, message);
          };
          if (!hasGift(pack.qua, pack.giaTriQua))
            refuse('EDU_NO_GIFT', 'This package has no gift.');
          if (extra.quaDaTraoLuc)
            refuse(
              'EDU_GIFT_ALREADY_HANDED',
              'The gift was already handed over.',
            );
          if (asText(pack.trangThai) !== 'hieu_luc')
            refuse('EDU_PACKAGE_NOT_IN_FORCE', 'The package is not in force.');
          const debt = (
            await debtsOf(connection, [
              { id: goiHocId, thanhTien: Number(pack.thanhTien || 0) },
            ])
          ).get(goiHocId);
          if (!debt || debt.conNo > 0 || debt.phaiThu <= 0)
            refuse(
              'EDU_PACKAGE_NOT_PAID_UP',
              'The gift is handed over once the package is paid up.',
            );
          await connection.query
            .updateTable('eduGoiHoc')
            .set({ quaDaTraoLuc: new Date(), quaDaTraoBoiId: userId })
            .where('id', '=', goiHocId)
            .execute();
        });
        noteAudit(c, 'eduGoiHoc', goiHocId);
        return c.json({ data: { goiHocId } });
      },
    );

    // --- What the gifts and the waived books cost, by month of sale ------------------------------------------------
    router.post(
      '/baoCao/chiPhiQua',
      declare(
        'Cost of the gifts and the waived books by month',
        'giftCostReport',
      ),
      needs('edu.goiHoc', 'view'),
      apiValidator('json', CostInput),
      async (c) => {
        const input = c.req.valid('json');
        const packagePolicy = (await policiesOf(c, 'edu.goiHoc', 'view'))
          .eduGoiHoc;
        if (!packagePolicy) return c.json({ data: { thang: [] } });
        const packages = await readAllRows(
          database,
          'eduGoiHoc',
          packagePolicy,
          undefined,
          20000,
        );
        const months = new Map<
          string,
          { soGoi: number; giaTriQua: number; giaTriSachMien: number }
        >();
        for (const pack of packages) {
          if (asText(pack.trangThai) !== 'hieu_luc') continue;
          const gift = hasGift(pack.qua, pack.giaTriQua)
            ? Number(pack.giaTriQua)
            : 0;
          const waived = Number(pack.giaTriSachMien || 0);
          if (gift === 0 && waived === 0) continue;
          const month = asText(pack.ngayMua).slice(0, 7);
          if (input.tuThang && month < input.tuThang) continue;
          if (input.denThang && month > input.denThang) continue;
          const row = months.get(month) ?? {
            soGoi: 0,
            giaTriQua: 0,
            giaTriSachMien: 0,
          };
          row.soGoi += 1;
          row.giaTriQua += gift;
          row.giaTriSachMien += waived;
          months.set(month, row);
        }
        return c.json({
          data: {
            thang: [...months.entries()]
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([thang, row]) => ({ thang, ...row })),
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
