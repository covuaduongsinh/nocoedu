import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Pay periods, the headcount bonus and the payout of the coaches (L5-2 of
 * docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md).
 *
 * - `eduKyLuong` is a closed month (`thang`, once): who closed it and when, and the total frozen at that moment. A month
 *   with no row is open. While it is closed, the work and the attendance of that month cannot change.
 * - `eduBacThuong` is the bonus table: "from `tuHocVien` students present, add `tienMotBuoi` dong for that session". A set of
 *   rows shares a `tuThang` and applies to every month from it until a later set; a set only applies to months that are not
 *   closed yet, so a table changed today moves no period already closed.
 * - `eduChiLuong` is the payout of one coach for one closed period (once), linked to its entry in the cash book
 *   (`soQuyId`); the entry itself is made in the same transaction, from a fund that holds enough.
 * - `eduChamCong` gains `soCoMat` (students present in the session) and `thuong` (the bonus of the session), written when a
 *   period is closed so that the pay of a closed month never has to be worked out again.
 * None of these tables keeps a foreign key: like `eduBuoiHocGiaoVien` they remember ids.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110006_create_edu_ky_luong',

  async up({ builder }) {
    await builder.createCollection('eduKyLuong', (c) => {
      c.increments('id');
      c.string('thang', { length: 7, nullable: false });
      c.integer('tongTien', { nullable: false });
      c.string('khoaBoiId', { length: 64, nullable: false });
      c.datetime('khoaLuc', { nullable: false });
      c.unique('thang', { name: 'uq_edu_ky_luong_thang' });
    });
    await builder.createCollection('eduBacThuong', (c) => {
      c.increments('id');
      c.string('tuThang', { length: 7, nullable: false });
      c.integer('tuHocVien', { nullable: false });
      c.integer('tienMotBuoi', { nullable: false });
      c.string('nguoiGhiId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.unique(['tuThang', 'tuHocVien'], {
        name: 'uq_edu_bac_thuong_thang_hoc_vien',
      });
    });
    await builder.createCollection('eduChiLuong', (c) => {
      c.increments('id');
      c.integer('kyLuongId', { nullable: false });
      c.string('userId', { length: 64, nullable: false });
      c.integer('soTien', { nullable: false });
      c.integer('quyId', { nullable: false });
      c.integer('soQuyId', { nullable: false });
      c.string('ngay', { length: 10, nullable: false });
      c.string('nguoiChiId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.unique(['kyLuongId', 'userId'], {
        name: 'uq_edu_chi_luong_ky_user',
      });
    });
    await builder.alterCollection('eduChamCong', (c) => {
      c.integer('soCoMat', { nullable: true });
      c.integer('thuong', { nullable: false, defaultValue: 0 });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduChamCong', (c) => {
      c.dropField('thuong');
      c.dropField('soCoMat');
    });
    await builder.dropCollection('eduChiLuong');
    await builder.dropCollection('eduBacThuong');
    await builder.dropCollection('eduKyLuong');
  },
});

export default migration;
