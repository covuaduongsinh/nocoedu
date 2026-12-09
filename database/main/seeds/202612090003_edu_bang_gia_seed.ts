import { defineSeed } from '@nocobase/db';

/**
 * The three standard packages (L3-1 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`, LOPONE-12 §7c),
 * written once into an empty price list:
 *
 * - 10 sessions: tuition 1.500.000, books 200.000;
 * - 20 sessions: tuition 3.000.000, books 200.000, a chess set worth 200.000;
 * - 40 sessions: tuition 5.500.000, books waived (worth 300.000), a domino set worth 100.000; the second instalment
 *   may wait 7 days.
 *
 * They start on 2026-01-01 so every package sold before a later price applies to them. Nothing is written when the list
 * already holds a row, so a price an administrator changed is never put back.
 */
const PACKAGES = [
  {
    soBuoi: 10,
    hocPhi: 1_500_000,
    tienSach: 200_000,
    qua: null,
    giaTriQua: 0,
    giaTriSachMien: 0,
    soNgayHanNop: null,
  },
  {
    soBuoi: 20,
    hocPhi: 3_000_000,
    tienSach: 200_000,
    qua: 'Bộ cờ',
    giaTriQua: 200_000,
    giaTriSachMien: 0,
    soNgayHanNop: null,
  },
  {
    soBuoi: 40,
    hocPhi: 5_500_000,
    tienSach: 0,
    qua: 'Bộ domino',
    giaTriQua: 100_000,
    giaTriSachMien: 300_000,
    soNgayHanNop: 7,
  },
] as const;

export default defineSeed({
  name: '202612090003_edu_bang_gia_seed',
  transaction: true,
  async run({ query }) {
    const existing = await query
      .selectFrom('eduBangGia')
      .select('id')
      .limit(1)
      .executeTakeFirst();
    if (existing) return;
    for (const pack of PACKAGES) {
      await query
        .insertInto('eduBangGia')
        .values({
          ...pack,
          tuNgay: '2026-01-01',
          trangThai: 'hoat_dong',
          ghiChu: 'Bảng giá chuẩn (LOPONE-12 mục 7c)',
          createdAt: new Date(),
        })
        .execute();
    }
  },
});
