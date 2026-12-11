import type { DatabaseConnection, RepositoryPolicy } from '@nocobase/db';

import { eduError } from '../routes/edu-support.js';
import { balanceOf, moveBalance } from './balance.js';
import { donGiaOf, priceOn, snapshotOf } from './bang-gia.js';
import { cleanText } from './kien-thuc.js';
import { asText } from './names.js';
import { asBoolean, todayVn } from './so-du.js';
import { recordPaymentReceipt } from './so-quy.js';
import { nextReceiptNumber } from './thanh-toan.js';
import {
  GOI_40_FIRST,
  addDays,
  dotThuCuaGoi,
  instalmentTotals,
  isForty,
  splitInstalment,
  totalDueOf,
  writeInstalment,
} from './thu-dot.js';

/**
 * The two writes that sell a package and collect an instalment of it. They live here, not in the route, because more
 * than one way in ends in them: the sales screen (`/goiHoc/taoMoi`, `/thanhToan/thuDot`) and the confirmation of a
 * demand to pay (`/deNghiThu/xacNhanDaThu`, D1-09a). One rule, one place: a demand never moves money or sessions on its
 * own. Both run inside the caller's transaction.
 */

export interface PackageSale {
  readonly hocVienId: number;
  readonly soBuoi: number;
  readonly donGia?: number | undefined;
  readonly lyDo?: string | undefined;
  readonly ngayMua?: string | undefined;
  readonly chiaDot: boolean;
}

export interface PackageSaleContext {
  readonly input: PackageSale;
  readonly userId: string;
  readonly packagePolicy: RepositoryPolicy;
  readonly studentPolicy: RepositoryPolicy | undefined;
  readonly canPriceFreely: boolean;
}

const notFound = (reason: string, message: string) =>
  eduError('NOT_FOUND', reason, message);

/**
 * What the policy of a package does not return: whether it is paid in instalments (`chiaDot`) and its book money.
 * Read for a package the caller's policy already returned.
 */
export async function packageExtras(
  connection: Pick<DatabaseConnection, 'query'>,
  goiHocId: number,
): Promise<{
  chiaDot: boolean;
  tienSach: number;
  soNgayHanNop: number | null;
}> {
  const row = await connection.query
    .selectFrom('eduGoiHoc')
    .select(['chiaDot', 'tienSach', 'soNgayHanNop'])
    .where('id', '=', goiHocId)
    .executeTakeFirst();
  return {
    chiaDot: row ? asBoolean(row.chiaDot) : false,
    tienSach: row?.tienSach == null ? 0 : Number(row.tienSach),
    soNgayHanNop: row?.soNgayHanNop == null ? null : Number(row.soNgayHanNop),
  };
}

/** Sells a package of sessions to a student, priced by the server from the price list. */
export async function sellPackage(
  connection: DatabaseConnection,
  context: PackageSaleContext,
): Promise<{ id: number; thanhTien: number; soBuoiConLai: number }> {
  const { input, userId, packagePolicy, studentPolicy, canPriceFreely } =
    context;
  const student = studentPolicy
    ? await connection
        .repository('eduHocVien')
        .withPolicy(studentPolicy)
        .findOne({ filter: { id: input.hocVienId } })
    : null;
  if (!student) throw notFound('EDU_STUDENT_NOT_FOUND', 'Student not found.');
  const packages = connection.repository('eduGoiHoc').withPolicy(packagePolicy);
  const day = input.ngayMua ?? todayVn();
  const price = await priceOn(connection.query, input.soBuoi, day);
  let donGia: number;
  let thanhTien: number;
  let snapshot: Record<string, unknown>;
  if (price) {
    donGia = donGiaOf(price);
    thanhTien = price.hocPhi;
    snapshot = snapshotOf(price);
  } else {
    // Not on the list: only who manages the price list may sell it, and says why.
    if (!canPriceFreely)
      throw eduError(
        'PERMISSION_DENIED',
        'EDU_PRICE_NOT_IN_LIST',
        'This package is not on the price list.',
        'soBuoi',
      );
    const lyDo = input.lyDo ? cleanText(input.lyDo, 255) : undefined;
    if (input.donGia === undefined || lyDo === undefined || lyDo.length < 3)
      throw eduError(
        'INVALID_ARGUMENT',
        'EDU_OFF_LIST_NEEDS_REASON',
        'A package outside the price list needs a unit price and a reason.',
        'lyDo',
      );
    donGia = input.donGia;
    thanhTien = input.soBuoi * donGia;
    snapshot = {
      bangGiaId: null,
      giaNgoaiBang: true,
      lyDoGiaNgoai: lyDo,
    };
  }
  const created = await packages.createOne({
    values: {
      hocVienId: input.hocVienId,
      soBuoi: input.soBuoi,
      donGia,
      thanhTien,
      ngayMua: day,
      trangThai: 'hieu_luc',
      nguoiTaoId: userId,
      ...snapshot,
    },
  });
  const id = Number(created.record.id);
  if (!(await packages.findOne({ filter: { id } }))) {
    throw eduError(
      'PERMISSION_DENIED',
      'EDU_OUT_OF_SCOPE',
      'You may not sell a package here.',
    );
  }
  const before = await balanceOf(connection, input.hocVienId);
  // A package sold in instalments adds its sessions by instalment (`/thanhToan/thuDot`), not now.
  // The 40-session package carries a deadline for its second instalment (L3-4), so it is always paid in
  // instalments: the days are copied onto the package, and the deadline starts with the first instalment.
  const deadlineDays = price?.soNgayHanNop ?? null;
  if (input.chiaDot || deadlineDays !== null) {
    await connection.query
      .updateTable('eduGoiHoc')
      .set({ chiaDot: true, soNgayHanNop: deadlineDays })
      .where('id', '=', id)
      .execute();
    return { id, thanhTien, soBuoiConLai: before };
  }
  const after = before + input.soBuoi;
  await moveBalance(connection, {
    hocVienId: input.hocVienId,
    before,
    after,
    reason: 'mua_goi',
    goiHocId: id,
    userId,
  });
  return { id, thanhTien, soBuoiConLai: after };
}

export interface InstalmentPayment {
  readonly goiHocId: number;
  readonly soTien: number;
  readonly hinhThuc: 'tien_mat' | 'chuyen_khoan';
  readonly ngay?: string | undefined;
  readonly noiDungCk?: string | null | undefined;
  readonly xemTruoc: boolean;
}

export interface InstalmentContext {
  readonly input: InstalmentPayment;
  readonly userId: string;
  readonly paymentPolicy: RepositoryPolicy;
  readonly packagePolicy: RepositoryPolicy;
}

/**
 * One payment on a package sold in instalments: the receipt number, the instalment, the sessions and the cash book.
 * With `xemTruoc` nothing is written, the split is only shown. The caller must have run `ensureCounters` first.
 */
export async function collectInstalment(
  connection: DatabaseConnection,
  context: InstalmentContext,
) {
  const { input, userId, paymentPolicy, packagePolicy } = context;
  const pack = await connection
    .repository('eduGoiHoc')
    .withPolicy(packagePolicy)
    .findOne({ filter: { id: input.goiHocId } });
  if (!pack) throw notFound('EDU_PACKAGE_NOT_FOUND', 'Package not found.');
  const extra = await packageExtras(connection, input.goiHocId);
  if (!extra.chiaDot)
    throw eduError(
      'FAILED_PRECONDITION',
      'EDU_NOT_INSTALMENT_PACKAGE',
      'This package is not paid in instalments.',
    );
  const student = await connection.query
    .selectFrom('eduHocVien')
    .select('coSoId')
    .where('id', '=', Number(pack.hocVienId))
    .executeTakeFirstOrThrow();
  // The same lock a payment takes, before the instalments are read.
  await connection.query
    .updateTable('eduGoiHoc')
    .set({ trangThai: asText(pack.trangThai) })
    .where('id', '=', input.goiHocId)
    .execute();
  const instalmentPack = {
    soBuoi: Number(pack.soBuoi),
    donGia: Number(pack.donGia),
    thanhTien: Number(pack.thanhTien),
    tienSach: extra.tienSach,
    ...(isForty(extra) ? { dotDau: GOI_40_FIRST } : {}),
  };
  const totals = await instalmentTotals(connection, input.goiHocId);
  const firstOfForty =
    isForty(extra) && totals.paid === 0 && totals.allocated === 0;
  if (firstOfForty && input.soTien !== GOI_40_FIRST.soTien)
    throw eduError(
      'FAILED_PRECONDITION',
      'EDU_FORTY_FIRST_INSTALMENT',
      'The first instalment of a 40-session package is exactly 3.000.000; sell a 20 or a 10 for less.',
      'soTien',
    );
  const due = totalDueOf(instalmentPack) - totals.paid;
  if (input.soTien > due) {
    throw eduError(
      'FAILED_PRECONDITION',
      'EDU_OVERPAYMENT',
      'The payment is more than the amount still due.',
      'soTien',
    );
  }
  const split = splitInstalment(instalmentPack, totals, input.soTien);
  if (input.xemTruoc) {
    const balance = await balanceOf(connection, Number(pack.hocVienId));
    const next =
      (await dotThuCuaGoi(connection, input.goiHocId)).reduce(
        (max, row) => Math.max(max, row.thuTu),
        0,
      ) + 1;
    return {
      xemTruoc: true as const,
      thuTu: next,
      ...split,
      congNgay: split.soBuoi === 0 || next === 1 || balance <= 0,
    };
  }
  const date = input.ngay ?? todayVn();
  const payments = connection
    .repository('eduThanhToan')
    .withPolicy(paymentPolicy);
  const created = await payments.createOne({
    values: {
      goiHocId: input.goiHocId,
      hocVienId: Number(pack.hocVienId),
      coSoId: Number(student.coSoId),
      soTien: input.soTien,
      hinhThuc: input.hinhThuc,
      ngay: date,
      thang: date.slice(0, 7),
      noiDungCk: input.noiDungCk ?? null,
      nguoiGhiNhanId: userId,
    },
  });
  const id = Number(created.record.id);
  if (!(await payments.findOne({ filter: { id } }))) {
    throw eduError(
      'PERMISSION_DENIED',
      'EDU_OUT_OF_SCOPE',
      'You may not record a payment here.',
    );
  }
  const soPhieu = await nextReceiptNumber(connection.query);
  await connection.query
    .updateTable('eduThanhToan')
    .set({ soPhieu, tienSach: split.tienSach })
    .where('id', '=', id)
    .execute();
  const receipt = await recordPaymentReceipt(
    connection.query,
    {
      id,
      coSoId: Number(student.coSoId),
      soTien: input.soTien,
      tienSach: split.tienSach,
      hinhThuc: input.hinhThuc,
      ngay: date,
    },
    userId,
  );
  // V-03: no money is taken into a closed month; the error undoes everything above.
  if (receipt === 'month_locked') throw monthLocked();
  const written = await writeInstalment(connection, {
    goiHocId: input.goiHocId,
    hocVienId: Number(pack.hocVienId),
    thanhToanId: id,
    split,
    userId,
  });
  // The second instalment of a 40 is due `soNgayHanNop` days after the first one.
  let hanNopDot2: string | null = null;
  if (firstOfForty && extra.soNgayHanNop !== null) {
    hanNopDot2 = addDays(date, extra.soNgayHanNop);
    await connection.query
      .updateTable('eduGoiHoc')
      .set({ hanNopDot2 })
      .where('id', '=', input.goiHocId)
      .execute();
  }
  return {
    xemTruoc: false as const,
    id,
    soPhieu,
    ...split,
    ...written,
    hanNopDot2,
    /** The payment is saved but no fund can take it yet: the screen says so. */
    chuaVaoQuy: receipt === 'no_fund',
  };
}

export const monthLocked = () =>
  eduError(
    'FAILED_PRECONDITION',
    'EDU_MONTH_LOCKED',
    'The month of this payment is closed.',
    'ngay',
  );
