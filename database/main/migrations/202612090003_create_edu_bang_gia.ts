import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The price list of the tuition packages (L3-1 of docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md).
 *
 * `eduBangGia` holds versions of a price: a row says "from `tuNgay`, a package of `soBuoi` sessions costs `hocPhi` (the
 * tuition) plus `tienSach` (the book money, paid apart), comes with the gift `qua` worth `giaTriQua`, and waives books
 * worth `giaTriSachMien`". A price is changed by adding a row with a later `tuNgay`, never by editing one: the price
 * of a package on a day is the row with the latest `tuNgay` on or before that day. `soNgayHanNop` is the days a
 * second instalment may wait (the 40-session package: 7; empty for the others). `hocPhi` is a whole multiple of
 * `soBuoi`, checked by the route, so a unit price is a whole number of dong.
 *
 * `eduGoiHoc` keeps a snapshot of what the package was sold with, so a later price change never reaches a package that
 * was sold: `bangGiaId` (the row used, empty for a price outside the list), `tienSach`, `qua`, `giaTriQua`,
 * `giaTriSachMien`, and for a package outside the list (`giaNgoaiBang`) the reason `lyDoGiaNgoai`. The old rows keep
 * the columns empty.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612090003_create_edu_bang_gia',

  async up({ builder }) {
    await builder.createCollection('eduBangGia', (c) => {
      c.increments('id');
      c.integer('soBuoi', { nullable: false });
      c.integer('hocPhi', { nullable: false });
      c.integer('tienSach', { nullable: false, defaultValue: 0 });
      c.string('qua', { length: 120, nullable: true });
      c.integer('giaTriQua', { nullable: false, defaultValue: 0 });
      c.integer('giaTriSachMien', { nullable: false, defaultValue: 0 });
      c.integer('soNgayHanNop', { nullable: true });
      c.string('tuNgay', { length: 10, nullable: false });
      c.string('trangThai', {
        length: 16,
        nullable: false,
        defaultValue: 'hoat_dong',
      });
      c.string('ghiChu', { length: 255, nullable: true });
      c.string('nguoiTaoId', { length: 64, nullable: true });
      c.datetime('createdAt', { nullable: false });
      c.unique(['soBuoi', 'tuNgay'], { name: 'uq_edu_bang_gia_so_buoi_tu_ngay' });
    });

    await builder.alterCollection('eduGoiHoc', (c) => {
      c.integer('bangGiaId', { nullable: true });
      c.integer('tienSach', { nullable: true });
      c.string('qua', { length: 120, nullable: true });
      c.integer('giaTriQua', { nullable: true });
      c.integer('giaTriSachMien', { nullable: true });
      c.boolean('giaNgoaiBang', { nullable: false, defaultValue: false });
      c.string('lyDoGiaNgoai', { length: 255, nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduGoiHoc', (c) => {
      c.dropField('lyDoGiaNgoai');
      c.dropField('giaNgoaiBang');
      c.dropField('giaTriSachMien');
      c.dropField('giaTriQua');
      c.dropField('qua');
      c.dropField('tienSach');
      c.dropField('bangGiaId');
    });
    await builder.dropCollection('eduBangGia');
  },
});

export default migration;
