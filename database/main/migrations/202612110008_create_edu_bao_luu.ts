import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The freeze of the sessions a student has left (L4-1 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 * It is a record of its own: the student status `tam_nghi` never makes one (many students imported from Lark are paused
 * with no freeze and no start day). `trangThai` is `dang_bao_luu`, `da_hoc_lai` or `het_han`. `soBuoiDongBang` is the
 * balance at the start plus the sessions of instalments still waiting (`soBuoiCho`), so what is frozen is what the family
 * paid for; `soBuoiMat` is what was lost when the deadline passed without the student coming back (once, no refund).
 * `ngayThuGanNhat` is the day of the latest payment the 6 months were counted from. No foreign key: the row remembers the
 * ids of a student, a branch and two classes, and it is never deleted.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110008_create_edu_bao_luu',

  async up({ builder }) {
    await builder.createCollection('eduBaoLuu', (c) => {
      c.increments('id');
      c.integer('hocVienId', { nullable: false });
      c.integer('coSoId', { nullable: false });
      c.integer('lopCuId', { nullable: true });
      c.integer('lopMoiId', { nullable: true });
      c.string('ngayBatDau', { length: 10, nullable: false });
      c.string('hanCuoi', { length: 10, nullable: false });
      c.string('ngayThuGanNhat', { length: 10, nullable: true });
      c.integer('soBuoiDongBang', { nullable: false });
      c.integer('soBuoiCho', { nullable: false, defaultValue: 0 });
      c.integer('soBuoiMat', { nullable: true });
      c.string('trangThai', {
        length: 16,
        nullable: false,
        defaultValue: 'dang_bao_luu',
      });
      c.string('lyDo', { length: 32, nullable: false });
      c.string('ghiChu', { length: 500, nullable: true });
      c.string('ngayHocLai', { length: 10, nullable: true });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.string('nguoiHocLaiId', { length: 64, nullable: true });
      c.datetime('createdAt', { nullable: false });
      c.index(['hocVienId', 'trangThai'], {
        name: 'ix_edu_bao_luu_hoc_vien',
      });
      c.index(['coSoId', 'trangThai'], { name: 'ix_edu_bao_luu_co_so' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduBaoLuu');
  },
});

export default migration;
