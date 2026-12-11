import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Pay for work outside lessons (V-24 of `docs/plans/2026-12-10-ke-hoach-hoc-tu-seny-dotb-easyedu-eduspace.md`).
 *
 * `eduKhoanLuong` is one amount added to the pay of one coach in one month: commentary, refereeing or something else
 * with a note. Rows are only added; a mistake is a second row of the opposite sign naming the first in `daoNguocId`,
 * which is unique so a row is undone once. Ids only, no foreign key.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110240_create_edu_khoan_luong',

  async up({ builder }) {
    await builder.createCollection('eduKhoanLuong', (c) => {
      c.increments('id');
      c.string('thang', { length: 7, nullable: false });
      c.string('userId', { length: 64, nullable: false });
      c.string('loai', { length: 16, nullable: false });
      c.integer('soTien', { nullable: false });
      c.string('ghiChu', { length: 500, nullable: true });
      c.integer('daoNguocId', { nullable: true });
      c.string('nguoiGhiId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.unique('daoNguocId', { name: 'uq_edu_khoan_luong_dao_nguoc' });
      c.index('thang', { name: 'ix_edu_khoan_luong_thang' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduKhoanLuong');
  },
});

export default migration;
