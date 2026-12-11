import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Level-up certificates with a verification code (D4-06 of
 * `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * `eduChungNhan` is one certificate: its code (`ma`, ten random characters, unique), the level-up it was issued for
 * (`lenCapId`, unique: one certificate per level-up), the student, the branch of the student when it was issued, a copy
 * of the two levels and the day of the level-up, the day it was issued and by whom, and whether it still stands
 * (`trangThai`: `hieu_luc`, `da_thu_hoi`) with who took it back, when and why.
 *
 * **It holds no name**: the name is read from the student and shown abbreviated. No foreign key: the rows remember ids.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110090_create_edu_chung_nhan',

  async up({ builder }) {
    await builder.createCollection('eduChungNhan', (c) => {
      c.increments('id');
      c.string('ma', { length: 16, nullable: false });
      c.integer('lenCapId', { nullable: false });
      c.integer('hocVienId', { nullable: false });
      c.integer('coSoId', { nullable: false });
      c.string('tuLevelKey', { length: 16, nullable: true });
      c.string('denLevelKey', { length: 16, nullable: false });
      c.string('ngayLenCap', { length: 10, nullable: false });
      c.string('ngayCap', { length: 10, nullable: false });
      c.string('nguoiCapId', { length: 64, nullable: false });
      c.string('trangThai', {
        length: 16,
        nullable: false,
        defaultValue: 'hieu_luc',
      });
      c.datetime('thuHoiLuc', { nullable: true });
      c.string('nguoiThuHoiId', { length: 64, nullable: true });
      c.string('lyDoThuHoi', { length: 500, nullable: true });
      c.datetime('createdAt', { nullable: false });
      c.unique(['ma'], { name: 'uq_edu_chung_nhan_ma' });
      c.unique(['lenCapId'], { name: 'uq_edu_chung_nhan_len_cap' });
      c.index(['hocVienId'], { name: 'ix_edu_chung_nhan_hoc_vien' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduChungNhan');
  },
});

export default migration;
