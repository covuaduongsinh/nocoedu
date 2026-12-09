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

import { priceOn } from '../edu/bang-gia.js';
import { debtsOf } from '../edu/cong-no.js';
import { docSoTien } from '../edu/doc-so-tien.js';
import { asText } from '../edu/names.js';
import { asBoolean } from '../edu/so-du.js';
import { VOIDED_PAYMENT } from '../edu/thanh-toan.js';
import {
  eduError,
  needs,
  optionalPolicy,
  policyOf,
  type EduEnv,
} from './edu-support.js';

/**
 * The data of a printed receipt (L3-5): everything the 80 mm and A5 sheets show, worked out on the server so that the two
 * sheets and the amount in words can never disagree. Read through the policies of the caller: a student, a parent or a
 * payment the caller may not see is not returned.
 *
 * The sheet shows the student, the parent's name and phone, the club, the receipt number, the day, the package and its
 * instalment, the amount in figures and in words, how it was paid and who took it. Not the address of the branch, a tax
 * code, or the sessions left.
 */
const ReceiptInput = z.object({ id: z.coerce.number().int().positive() });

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

interface ReceiptLine {
  /** `hocPhi` | `sach` | `sachMien` | `qua`. */
  readonly loai: string;
  readonly ten: string | null;
  /** The money of the line (0 for a gift and a waived book). */
  readonly soTien: number;
  /** The worth of a gift or of a waived book (shown, never money). */
  readonly giaTri: number;
}

export default [
  defineApiRoutes<AppPluginApplication>((app) => {
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const database = app.container.resolve(databaseManagerToken);
    const router = new Hono<EduEnv>();

    router.use(
      '/thanhToan/bienNhan',
      auth.required(),
      authz.middleware(),
      bodyLimit({ maxSize: 4 * 1024 }),
    );

    router.post(
      '/thanhToan/bienNhan',
      declare('Data of the printed receipt of a payment', 'paymentReceipt'),
      needs('edu.thanhToan', 'view'),
      apiValidator('json', ReceiptInput),
      async (c) => {
        const { id } = c.req.valid('json');
        const connection = database.connection();
        const payment = await database
          .repository('eduThanhToan')
          .withPolicy(policyOf(c, 'eduThanhToan'))
          .findOne({ filter: { id } });
        if (!payment)
          throw eduError(
            'NOT_FOUND',
            'EDU_PAYMENT_NOT_FOUND',
            'Payment not found.',
          );
        const query = connection.query;
        const extra = await query
          .selectFrom('eduThanhToan')
          .select(['tienSach', 'soPhieu', 'trangThai', 'nguoiGhiNhanId'])
          .where('id', '=', id)
          .executeTakeFirstOrThrow();
        const goiHocId = Number(payment.goiHocId);
        const pack = await query
          .selectFrom('eduGoiHoc')
          .select([
            'soBuoi',
            'thanhTien',
            'ngayMua',
            'qua',
            'giaTriQua',
            'giaTriSachMien',
            'soNgayHanNop',
            'hanNopDot2',
            'chiaDot',
            'hocVienId',
          ])
          .where('id', '=', goiHocId)
          .executeTakeFirstOrThrow();
        const instalment = await query
          .selectFrom('eduDotThu')
          .select(['thuTu', 'soBuoi', 'hocPhi', 'tienSach'])
          .where('thanhToanId', '=', id)
          .executeTakeFirst();

        // The student, the parent and the collector, each through what the caller may read.
        const studentPolicy = await optionalPolicy(
          c,
          'edu.hocVien',
          'view',
          'eduHocVien',
        );
        const student = studentPolicy
          ? await database
              .repository('eduHocVien')
              .withPolicy(studentPolicy)
              .findOne({ filter: { id: Number(pack.hocVienId) } })
          : null;
        let parent: { hoTen: string; soDienThoai: string } | null = null;
        const [linkPolicy, parentPolicy] = await Promise.all([
          optionalPolicy(c, 'edu.lienKet', 'view', 'eduHocVienPhuHuynh'),
          optionalPolicy(c, 'edu.phuHuynh', 'view', 'eduPhuHuynh'),
        ]);
        if (linkPolicy && parentPolicy) {
          const links = await database
            .repository('eduHocVienPhuHuynh')
            .withPolicy(linkPolicy)
            .findMany({
              filter: { hocVienId: Number(pack.hocVienId) },
              limit: 50,
            });
          const ordered = [
            ...links.filter((link) => asBoolean(link.lienHeChinh)),
            ...links.filter((link) => !asBoolean(link.lienHeChinh)),
          ];
          for (const link of ordered) {
            const found = await database
              .repository('eduPhuHuynh')
              .withPolicy(parentPolicy)
              .findOne({ filter: { id: Number(link.phuHuynhId) } });
            if (!found) continue;
            parent = {
              hoTen: asText(found.hoTen),
              soDienThoai: asText(found.soDienThoai),
            };
            break;
          }
        }
        let collector: string | null = null;
        if (extra.nguoiGhiNhanId) {
          const user = await query
            .selectFrom('user')
            .select('name')
            .where('id', '=', asText(extra.nguoiGhiNhanId))
            .executeTakeFirst();
          collector = user ? asText(user.name) : null;
        }

        // What the payment paid for. A payment on an instalment package splits into books and tuition; an older
        // payment is all tuition.
        const total = Number(payment.soTien);
        const book = instalment
          ? Number(instalment.tienSach)
          : Number(extra.tienSach || 0);
        const hasGift = asText(pack.qua) !== '' && Number(pack.giaTriQua) > 0;
        const lines: ReceiptLine[] = [
          { loai: 'hocPhi', ten: null, soTien: total - book, giaTri: 0 },
        ];
        if (book > 0)
          lines.push({ loai: 'sach', ten: null, soTien: book, giaTri: 0 });
        else if (Number(pack.giaTriSachMien) > 0)
          lines.push({
            loai: 'sachMien',
            ten: null,
            soTien: 0,
            giaTri: Number(pack.giaTriSachMien),
          });
        if (hasGift)
          lines.push({
            loai: 'qua',
            ten: asText(pack.qua),
            soTien: 0,
            giaTri: Number(pack.giaTriQua),
          });

        const debt = (
          await debtsOf(connection, [
            { id: goiHocId, thanhTien: Number(pack.thanhTien || 0) },
          ])
        ).get(goiHocId);
        // "Tiết kiệm" of the 40 is a line to show, not an entry: two 20s minus the 40.
        let tietKiem: number | null = null;
        if (pack.soNgayHanNop !== null && pack.soNgayHanNop !== undefined) {
          const twenty = await priceOn(query, 20, asText(pack.ngayMua));
          const saved = twenty ? twenty.hocPhi * 2 - Number(pack.thanhTien) : 0;
          tietKiem = saved > 0 ? saved : null;
        }
        return c.json({
          data: {
            id,
            soPhieu: extra.soPhieu === null ? null : asText(extra.soPhieu),
            ngay: asText(payment.ngay),
            hinhThuc: asText(payment.hinhThuc),
            daHuy: asText(extra.trangThai) === VOIDED_PAYMENT,
            soTien: total,
            soTienBangChu: docSoTien(total),
            hocVien: student
              ? { ma: asText(student.ma), hoTen: asText(student.hoTen) }
              : null,
            phuHuynh: parent,
            nguoiThu: collector,
            goi: {
              soBuoi: Number(pack.soBuoi),
              dot: instalment ? Number(instalment.thuTu) : null,
              hanNopDot2: pack.hanNopDot2 ? asText(pack.hanNopDot2) : null,
              tietKiem,
            },
            dong: lines,
            daThu: debt?.daThu ?? total,
            conNo: debt?.conNo ?? 0,
          },
        });
      },
    );

    return new Hono().route('/', router);
  }),
];
