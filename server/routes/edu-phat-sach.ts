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
  executeIdempotentMutation,
} from '@nocobase/app-server/router';
import { databaseManagerToken, type DatabaseConnection } from '@nocobase/db';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { monthLocked } from '../edu/ban-goi.js';
import { asText } from '../edu/names.js';
import { assertReceivedDay } from '../edu/ngay-thu.js';
import { asBoolean, todayVn } from '../edu/so-du.js';
import {
  ReceiptRefusal,
  cancelBookSaleReceipt,
  ensureCounters,
  recordBookSaleReceipt,
} from '../edu/so-quy.js';
import { nextBookReceiptNumber } from '../edu/thanh-toan.js';
import { instalmentTotals } from '../edu/thu-dot.js';
import {
  currentUserId,
  eduError,
  needs,
  optionalPolicy,
  policiesOf,
  policyOf,
  requiredPolicy,
  type EduEnv,
} from './edu-support.js';

/**
 * Books handed out to students (DS-61 phase E2). The caller must be allowed `edu.phatSach.manage` and must see the
 * student; the branch comes from the student and the price from the book (`giaBan`) at this moment, so the row says
 * what the parent was asked to pay even if the catalogue changes later. A handout is never edited or deleted here.
 */
const Id = z.coerce.number().int().positive();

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

const HandoutInput = z.object({
  hocVienId: Id,
  sachId: Id,
  ngay: z.iso.date().optional(),
  uuDai: z.number().int().min(0).max(100_000_000).default(0),
  ghiChu: z.string().trim().max(500).nullish(),
});

const PaymentInput = z.object({
  hocVienId: Id,
  soTien: z.number().int().min(1).max(1_000_000_000),
  hinhThuc: z.enum(['tien_mat', 'chuyen_khoan']),
  ngay: z.iso.date().optional(),
  /** Says this is a book bought besides the package, while the package's book money is still to be collected. */
  muaThem: z.boolean().default(false),
});

const VoidInput = z.object({
  id: Id,
  lyDo: z.string().trim().min(3).max(500),
});

/** How many receipts the list shows. */
const LISTED = 50;

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    /** The student, read inside the caller's scope. */
    const openStudent = async (c: Context<EduEnv>, hocVienId: number) => {
      const policy = (await policiesOf(c, 'edu.hocVien', 'view')).eduHocVien;
      const student = policy
        ? await database
            .repository('eduHocVien')
            .withPolicy(policy)
            .findOne({ filter: { id: hocVienId } })
        : null;
      if (!student)
        throw eduError(
          'NOT_FOUND',
          'EDU_STUDENT_NOT_FOUND',
          'Student not found.',
        );
      return student;
    };

    for (const path of [
      '/phatSach/ghi',
      '/quySach/xem',
      '/nopSach/ghi',
      '/nopSach/danhSach',
      '/nopSach/huy',
    ]) {
      router.use(
        path,
        auth.required(),
        authz.middleware(),
        bodyLimit({ maxSize: 16 * 1024 }),
      );
    }

    /** Whether the student of a package paid in instalments still owes its book money. */
    const owesBookMoney = async (
      connection: DatabaseConnection,
      hocVienId: number,
    ): Promise<boolean> => {
      const packs = await connection.query
        .selectFrom('eduGoiHoc')
        .select(['id', 'chiaDot', 'tienSach'])
        .where('hocVienId', '=', hocVienId)
        .where('trangThai', '=', 'hieu_luc')
        .execute();
      for (const pack of packs) {
        if (!asBoolean(pack.chiaDot) || Number(pack.tienSach ?? 0) <= 0)
          continue;
        const totals = await instalmentTotals(connection, Number(pack.id));
        if (totals.bookPaid < Number(pack.tienSach)) return true;
      }
      return false;
    };

    // Book money taken on its own: a book bought besides a package, or the books of an older package (V-04). The money
    // of a package sold in instalments is collected with the instalment. The caller must hold `edu.phatSach.manage` and
    // see the student; the branch comes from the student. It is a receipt with its own number and goes into the cash
    // book the way a tuition payment does.
    router.post(
      '/nopSach/ghi',
      declare('Take book money for a student', 'recordBookPayment'),
      describeAudit({ resource: 'eduNopSach', action: 'recordBookPayment' }),
      needs('edu.phatSach', 'manage'),
      apiValidator('json', PaymentInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const day = input.ngay ?? todayVn();
        if (input.ngay !== undefined) {
          const admin = await optionalPolicy(
            c,
            'edu.thanhToanHuy',
            'void',
            'eduThanhToan',
          );
          assertReceivedDay(input.ngay, todayVn(), Boolean(admin));
        }
        const student = await openStudent(c, input.hocVienId);
        await ensureCounters(database.connection().query);
        const write = async (connection: DatabaseConnection) => {
          if (
            !input.muaThem &&
            (await owesBookMoney(connection, input.hocVienId))
          )
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_BOOK_MONEY_IN_PACKAGE',
              'The book money of the package is collected with its instalment.',
              'muaThem',
            );
          const soPhieu = await nextBookReceiptNumber(connection.query);
          await connection.query
            .insertInto('eduNopSach')
            .values({
              hocVienId: input.hocVienId,
              coSoId: Number(student.coSoId),
              ngay: day,
              soTien: input.soTien,
              hinhThuc: input.hinhThuc,
              soPhieu,
              nguoiTaoId: userId,
              createdAt: new Date(),
            })
            .execute();
          const row = await connection.query
            .selectFrom('eduNopSach')
            .select('id')
            .where('soPhieu', '=', soPhieu)
            .executeTakeFirstOrThrow();
          const receipt = await recordBookSaleReceipt(
            connection.query,
            {
              id: Number(row.id),
              coSoId: Number(student.coSoId),
              soTien: input.soTien,
              hinhThuc: input.hinhThuc,
              ngay: day,
            },
            userId,
          );
          if (receipt === 'month_locked') throw monthLocked();
          return {
            id: Number(row.id),
            soPhieu,
            chuaVaoQuy: receipt === 'no_fund',
          };
        };
        const key = c.req.header('idempotency-key');
        if (!key)
          return c.json({ data: await database.transaction(write) }, 201);
        const result = await executeIdempotentMutation<
          Awaited<ReturnType<typeof write>>
        >({
          connection: database.connection(),
          key,
          principal: userId,
          operation: 'nopSach/ghi',
          input,
          authorize: async () => {
            await requiredPolicy(c, 'edu.phatSach', 'manage', 'eduPhatSach');
          },
          authorizeReplay: async () => {
            await openStudent(c, input.hocVienId);
          },
          execute: write,
        });
        c.header('Idempotency-Replayed', String(result.replayed));
        return c.json({ data: result.data }, 201);
      },
    );

    router.post(
      '/nopSach/danhSach',
      declare('The latest book receipts', 'listBookPayments'),
      needs('edu.phatSach', 'view'),
      async (c) => {
        const policy = await requiredPolicy(
          c,
          'edu.hocVien',
          'view',
          'eduHocVien',
        );
        const students = new Map(
          (
            await database
              .repository('eduHocVien')
              .withPolicy(policy)
              .findMany({ limit: 5000 })
          ).map((row) => [Number(row.id), asText(row.hoTen)]),
        );
        if (students.size === 0) return c.json({ data: { rows: [] } });
        const rows = await database
          .connection()
          .query.selectFrom('eduNopSach')
          .select([
            'id',
            'hocVienId',
            'soPhieu',
            'ngay',
            'soTien',
            'hinhThuc',
            'trangThai',
          ])
          .where('soPhieu', 'is not', null)
          .where('hocVienId', 'in', [...students.keys()])
          .orderBy('id', 'desc')
          .limit(LISTED)
          .execute();
        return c.json({
          data: {
            rows: rows.map((row) => ({
              id: Number(row.id),
              hoTen: students.get(Number(row.hocVienId)) ?? '',
              soPhieu: asText(row.soPhieu),
              ngay: asText(row.ngay),
              soTien: Number(row.soTien),
              hinhThuc: asText(row.hinhThuc),
              daHuy: row.trangThai === 'da_huy',
            })),
          },
        });
      },
    );

    // Voiding is the administrator's, like voiding a tuition payment. The row stays, with the reason.
    router.post(
      '/nopSach/huy',
      declare('Void a book receipt, with a reason', 'voidBookPayment'),
      describeAudit({ resource: 'eduNopSach', action: 'voidBookPayment' }),
      needs('edu.thanhToanHuy', 'void'),
      apiValidator('json', VoidInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        await ensureCounters(database.connection().query);
        await database.transaction(async (connection) => {
          const notOpen = () =>
            eduError(
              'FAILED_PRECONDITION',
              'EDU_BOOK_RECEIPT_NOT_OPEN',
              'This is not a book receipt that can be voided.',
            );
          // Guarded by its state, so a second request finds nothing to void.
          const updated = await connection.query
            .updateTable('eduNopSach')
            .set({
              trangThai: 'da_huy',
              lyDoHuy: input.lyDo,
              huyBoiId: userId,
              huyLuc: new Date(),
            })
            .where('id', '=', input.id)
            .where('soPhieu', 'is not', null)
            .where('trangThai', 'is', null)
            .execute();
          if (updated.updatedCount !== 1) throw notOpen();
          try {
            await cancelBookSaleReceipt(
              connection.query,
              input.id,
              input.lyDo,
              userId,
            );
          } catch (error) {
            if (error instanceof ReceiptRefusal)
              throw eduError(
                'FAILED_PRECONDITION',
                error.code,
                error.code === 'EDU_MONTH_LOCKED'
                  ? 'The month of this receipt is closed.'
                  : 'Voiding this receipt would leave the fund below zero.',
              );
            throw error;
          }
        });
        return c.json({ data: { id: input.id } });
      },
    );

    // The book fund: what a parent paid for books minus what was handed out, per student the caller sees. Only the
    // students of the caller's scope are summed (the sums read the two tables by those ids).
    router.post(
      '/quySach/xem',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Book fund of the students: paid, handed out, left',
        operationId: 'bookFund',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.phatSach', 'view'),
      async (c) => {
        const studentPolicy = (await policiesOf(c, 'edu.hocVien', 'view'))
          .eduHocVien;
        if (!studentPolicy) return c.json({ data: { rows: [] } });
        const students = await database
          .repository('eduHocVien')
          .withPolicy(studentPolicy)
          .findMany({ sort: (s) => s.field('id').asc(), limit: 5000 });
        const ids = students.map((row) => Number(row.id));
        if (ids.length === 0) return c.json({ data: { rows: [] } });
        const q = database.connection().query;
        const sum = (
          list: readonly { hocVienId: unknown; amount: unknown }[],
        ): Map<number, number> => {
          const totals = new Map<number, number>();
          for (const row of list)
            totals.set(
              Number(row.hocVienId),
              (totals.get(Number(row.hocVienId)) ?? 0) + Number(row.amount),
            );
          return totals;
        };
        const paidBy = sum(
          (
            await q
              .selectFrom('eduNopSach')
              .select(['hocVienId', 'soTien', 'trangThai'])
              .where('hocVienId', 'in', ids)
              .execute()
          )
            .filter((row) => row.trangThai !== 'da_huy')
            .map((row) => ({ hocVienId: row.hocVienId, amount: row.soTien })),
        );
        const givenBy = sum(
          (
            await q
              .selectFrom('eduPhatSach')
              .select(['hocVienId', 'tienSach', 'trangThai'])
              .where('hocVienId', 'in', ids)
              .execute()
          )
            // A cancelled handout takes nothing from the fund (V-23).
            .filter((row) => row.trangThai !== 'da_huy')
            .map((row) => ({ hocVienId: row.hocVienId, amount: row.tienSach })),
        );
        const rows = students
          .filter((s) => paidBy.has(Number(s.id)) || givenBy.has(Number(s.id)))
          .map((s) => {
            const daNop = paidBy.get(Number(s.id)) ?? 0;
            const daPhat = givenBy.get(Number(s.id)) ?? 0;
            return {
              hocVienId: Number(s.id),
              ma: asText(s.ma),
              hoTen: asText(s.hoTen),
              daNop,
              daPhat,
              conLai: daNop - daPhat,
            };
          });
        return c.json({ data: { rows } });
      },
    );

    router.post(
      '/phatSach/ghi',
      describeRoute({
        tags: ['NocoEdu'],
        summary: 'Hand a book out to a student',
        operationId: 'handOutBook',
        responses: {
          '200': dataResponse(z.object({}).passthrough()),
          ...apiErrorResponses,
        },
      }),
      needs('edu.phatSach', 'manage'),
      apiValidator('json', HandoutInput),
      async (c) => {
        const input = c.req.valid('json');
        const userId = currentUserId(c);
        const policy = policyOf(c, 'eduPhatSach');
        const studentPolicy = (await policiesOf(c, 'edu.hocVien', 'view'))
          .eduHocVien;
        if (!studentPolicy) {
          throw eduError(
            'PERMISSION_DENIED',
            'EDU_OUT_OF_SCOPE',
            'You may not hand a book out here.',
          );
        }
        const result = await database.transaction(async (connection) => {
          const student = await connection
            .repository('eduHocVien')
            .withPolicy(studentPolicy)
            .findOne({ filter: { id: input.hocVienId } });
          if (!student) {
            throw eduError(
              'NOT_FOUND',
              'EDU_STUDENT_NOT_FOUND',
              'Student not found.',
            );
          }
          const book = await connection.query
            .selectFrom('eduSach')
            .select(['id', 'giaBan', 'trangThai'])
            .where('id', '=', input.sachId)
            .executeTakeFirst();
          if (!book) {
            throw eduError(
              'NOT_FOUND',
              'EDU_BOOK_NOT_FOUND',
              'Book not found.',
            );
          }
          if (book.trangThai !== 'dang_ban') {
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_BOOK_WITHDRAWN',
              'This book is no longer sold.',
              'sachId',
            );
          }
          const price = Number(book.giaBan);
          if (input.uuDai > price) {
            throw eduError(
              'FAILED_PRECONDITION',
              'EDU_DISCOUNT_TOO_LARGE',
              'The discount is more than the price of the book.',
              'uuDai',
            );
          }
          const handouts = connection
            .repository('eduPhatSach')
            .withPolicy(policy);
          const created = await handouts.createOne({
            values: {
              hocVienId: input.hocVienId,
              sachId: input.sachId,
              coSoId: Number(student.coSoId),
              ngay: input.ngay ?? todayVn(),
              uuDai: input.uuDai,
              tienSach: price - input.uuDai,
              ghiChu: input.ghiChu ?? null,
              nguoiTaoId: userId,
              createdAt: new Date(),
            },
          });
          const id = Number(created.record.id);
          if (!(await handouts.findOne({ filter: { id } }))) {
            throw eduError(
              'PERMISSION_DENIED',
              'EDU_OUT_OF_SCOPE',
              'You may not hand a book out here.',
            );
          }
          return { id, tienSach: price - input.uuDai };
        });
        return c.json({ data: result }, 201);
      },
    );

    return new Hono().route('/', router);
  }),
];
