import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Advances on pay (V-24 of `docs/plans/2026-12-10-ke-hoach-hoc-tu-seny-dotb-easyedu-eduspace.md`).
 *
 * - `eduUngLuong` is money handed to a coach ahead of their pay, with its entry in the cash book (`soQuyId`). It is
 *   cancelled (`da_huy`), never deleted.
 * - `eduTruUng` is the part of an advance taken out of one payout. A row counts only while its payout is in force, so
 *   cancelling the payout gives the amount back without touching any row.
 * Ids only, no foreign key.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110250_create_edu_ung_luong',

  async up({ builder }) {
    await builder.createCollection('eduUngLuong', (c) => {
      c.increments('id');
      c.string('userId', { length: 64, nullable: false });
      c.integer('soTien', { nullable: false });
      c.integer('quyId', { nullable: false });
      c.integer('soQuyId', { nullable: false });
      c.string('ngay', { length: 10, nullable: false });
      c.string('ghiChu', { length: 500, nullable: true });
      c.string('trangThai', {
        length: 16,
        nullable: false,
        defaultValue: 'hieu_luc',
      });
      c.string('lyDoHuy', { length: 500, nullable: true });
      c.string('huyBoiId', { length: 64, nullable: true });
      c.datetime('huyLuc', { nullable: true });
      c.string('nguoiChiId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.index('userId', { name: 'ix_edu_ung_luong_user' });
    });
    await builder.createCollection('eduTruUng', (c) => {
      c.increments('id');
      c.integer('ungLuongId', { nullable: false });
      c.integer('chiLuongId', { nullable: false });
      c.integer('soTien', { nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.unique(['chiLuongId', 'ungLuongId'], {
        name: 'uq_edu_tru_ung_chi_ung',
      });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduTruUng');
    await builder.dropCollection('eduUngLuong');
  },
});

export default migration;
