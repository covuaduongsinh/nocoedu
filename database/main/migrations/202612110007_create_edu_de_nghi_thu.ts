import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The demand to pay (D1-09a of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`): what a parent is asked to
 * pay, how much, until when and whether it was paid. `ma` is the code `DN-YYYY-NNNNN` and `noiDungCk` the transfer note
 * `HP <student code> <ma>`; both are unique so a bank line can be matched to one demand (D1-08). `trangThai` is `mo`,
 * `da_thu`, `da_huy` or `het_han`. A demand never moves money on its own: confirming it runs the instalment payment,
 * and `thanhToanId` is the receipt that payment wrote. No foreign key: it remembers the ids of a student, a branch, a
 * package and a payment, and a cancelled demand stays as a row with who and why.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110007_create_edu_de_nghi_thu',

  async up({ builder }) {
    await builder.createCollection('eduDeNghiThu', (c) => {
      c.increments('id');
      c.string('ma', { length: 20, nullable: false });
      c.integer('hocVienId', { nullable: false });
      c.integer('coSoId', { nullable: false });
      c.integer('bangGiaId', { nullable: true });
      c.integer('goiHocId', { nullable: true });
      c.integer('dotThu', { nullable: false, defaultValue: 1 });
      c.string('tenGoi', { length: 255, nullable: false });
      c.integer('soBuoiGoi', { nullable: false });
      c.integer('soBuoi', { nullable: false });
      c.integer('donGia', { nullable: false });
      c.integer('giamGia', { nullable: false, defaultValue: 0 });
      c.integer('soTien', { nullable: false });
      c.integer('tienSach', { nullable: false, defaultValue: 0 });
      c.string('hanNop', { length: 10, nullable: true });
      c.string('noiDungCk', { length: 191, nullable: false });
      c.string('trangThai', { length: 12, nullable: false, defaultValue: 'mo' });
      c.integer('thanhToanId', { nullable: true });
      c.string('lyDoHuy', { length: 500, nullable: true });
      c.string('huyBoiId', { length: 64, nullable: true });
      c.datetime('huyLuc', { nullable: true });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.unique('ma', { name: 'uq_edu_de_nghi_thu_ma' });
      c.unique('noiDungCk', { name: 'uq_edu_de_nghi_thu_noi_dung_ck' });
      c.index(['hocVienId', 'trangThai'], {
        name: 'ix_edu_de_nghi_thu_hoc_vien',
      });
      c.index(['coSoId', 'trangThai'], { name: 'ix_edu_de_nghi_thu_co_so' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduDeNghiThu');
  },
});

export default migration;
