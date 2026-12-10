import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The trial lesson of a prospect (D2-02a of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * `eduHocThu` is one appointment: a student (made from a contact of the admissions, status `hoc_thu`), the class and the
 * day he comes. `trangThai` is `da_hen` or `huy`; the outcome (`ketQua`: `dang_ky`, `can_nhac`, `khong_dang_ky`) and the
 * short note of the coach are written later. Whether the child came is not stored: it is read from the attendance of
 * that day. No foreign key: the row remembers ids, and `lienHeId` is set to null when the contact is deleted.
 *
 * `eduLienHe` gains what the conversion leaves behind: the student and the parent made from it, who follows it, why it
 * did not enrol and when it was converted.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110013_create_edu_hoc_thu',

  async up({ builder }) {
    await builder.createCollection('eduHocThu', (c) => {
      c.increments('id');
      c.integer('lienHeId', { nullable: true });
      c.integer('hocVienId', { nullable: false });
      c.integer('lopId', { nullable: false });
      c.integer('coSoId', { nullable: false });
      c.string('ngay', { length: 10, nullable: false });
      c.string('gio', { length: 5, nullable: true });
      c.string('trangThai', {
        length: 8,
        nullable: false,
        defaultValue: 'da_hen',
      });
      c.string('ketQua', { length: 16, nullable: true });
      c.string('nhanXetNgan', { length: 500, nullable: true });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.string('externalId', { length: 64, nullable: true });
      c.datetime('createdAt', { nullable: false });
      c.unique(['hocVienId', 'ngay'], { name: 'uq_edu_hoc_thu_hoc_vien_ngay' });
      c.index(['lopId', 'ngay'], { name: 'ix_edu_hoc_thu_lop_ngay' });
      c.index(['coSoId', 'ngay'], { name: 'ix_edu_hoc_thu_co_so_ngay' });
      c.index(['lienHeId'], { name: 'ix_edu_hoc_thu_lien_he' });
    });
    await builder.alterCollection('eduLienHe', (c) => {
      c.integer('hocVienId', { nullable: true });
      c.integer('phuHuynhId', { nullable: true });
      c.string('nguoiPhuTrachId', { length: 64, nullable: true });
      c.string('lyDoKhongChot', { length: 32, nullable: true });
      c.datetime('chuyenDoiLuc', { nullable: true });
      c.index(['hocVienId'], { name: 'ix_edu_lien_he_hoc_vien' });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduLienHe', (c) => {
      c.dropIndex('ix_edu_lien_he_hoc_vien');
    });
    // A separate step: the index goes before the column it is on.
    await builder.alterCollection('eduLienHe', (c) => {
      c.dropField('chuyenDoiLuc');
      c.dropField('lyDoKhongChot');
      c.dropField('nguoiPhuTrachId');
      c.dropField('phuHuynhId');
      c.dropField('hocVienId');
    });
    await builder.dropCollection('eduHocThu');
  },
});

export default migration;
