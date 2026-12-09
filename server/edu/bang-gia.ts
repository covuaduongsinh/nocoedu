import type { DatabaseManager } from '@nocobase/db';

/**
 * The price list of the tuition packages (L3-1). A price is a version: the row with the latest `tuNgay` on or before a
 * day, among the rows that were not stopped (`trangThai` `hoat_dong`). The server prices every package from here; the
 * client's number is never trusted.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

const num = (value: unknown): number => Number(value);
const orNull = (value: unknown): string | null =>
  typeof value === 'string' ? value : null;

export interface PriceRow {
  readonly id: number;
  readonly soBuoi: number;
  /** The whole tuition of the package. */
  readonly hocPhi: number;
  /** The book money, paid apart (0 = the books are free). */
  readonly tienSach: number;
  readonly qua: string | null;
  readonly giaTriQua: number;
  readonly giaTriSachMien: number;
  /** Days a second instalment may wait (the 40-session package); empty for the others. */
  readonly soNgayHanNop: number | null;
  readonly tuNgay: string;
  readonly trangThai: string;
}

const COLUMNS = [
  'id',
  'soBuoi',
  'hocPhi',
  'tienSach',
  'qua',
  'giaTriQua',
  'giaTriSachMien',
  'soNgayHanNop',
  'tuNgay',
  'trangThai',
] as const;

export function priceRowOf(row: Record<string, unknown>): PriceRow {
  return {
    id: num(row.id),
    soBuoi: num(row.soBuoi),
    hocPhi: num(row.hocPhi),
    tienSach: num(row.tienSach),
    qua: orNull(row.qua),
    giaTriQua: num(row.giaTriQua),
    giaTriSachMien: num(row.giaTriSachMien),
    soNgayHanNop:
      row.soNgayHanNop === null || row.soNgayHanNop === undefined
        ? null
        : num(row.soNgayHanNop),
    tuNgay: typeof row.tuNgay === 'string' ? row.tuNgay : '',
    trangThai: typeof row.trangThai === 'string' ? row.trangThai : '',
  };
}

/** The tuition of a package is a whole multiple of its sessions, so a unit price is a whole number of dong. */
export const donGiaOf = (price: Pick<PriceRow, 'soBuoi' | 'hocPhi'>): number =>
  price.hocPhi / price.soBuoi;

/** The price of a package of `soBuoi` sessions on `day`, or `undefined` when the list has none for it. */
export async function priceOn(
  query: Query,
  soBuoi: number,
  day: string,
): Promise<PriceRow | undefined> {
  const row = await query
    .selectFrom('eduBangGia')
    .select(COLUMNS)
    .where('soBuoi', '=', soBuoi)
    .where('trangThai', '=', 'hoat_dong')
    .where('tuNgay', '<=', day)
    .orderBy('tuNgay', 'desc')
    .limit(1)
    .executeTakeFirst();
  return row ? priceRowOf(row) : undefined;
}

/** The price in force on `day` for every session count that has one, smallest package first. */
export async function pricesOn(query: Query, day: string): Promise<PriceRow[]> {
  const rows = await query
    .selectFrom('eduBangGia')
    .select(COLUMNS)
    .where('trangThai', '=', 'hoat_dong')
    .where('tuNgay', '<=', day)
    .orderBy('tuNgay', 'desc')
    .execute();
  const seen = new Map<number, PriceRow>();
  for (const row of rows) {
    const price = priceRowOf(row);
    if (!seen.has(price.soBuoi)) seen.set(price.soBuoi, price);
  }
  return [...seen.values()].sort((a, b) => a.soBuoi - b.soBuoi);
}

/** What a package is sold with, written into `eduGoiHoc` so a later price change never reaches it. */
export function snapshotOf(price: PriceRow) {
  return {
    bangGiaId: price.id,
    tienSach: price.tienSach,
    qua: price.qua,
    giaTriQua: price.giaTriQua,
    giaTriSachMien: price.giaTriSachMien,
    giaNgoaiBang: false,
    lyDoGiaNgoai: null,
  } as const;
}
