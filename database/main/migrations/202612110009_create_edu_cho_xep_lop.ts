import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The waiting list (L4-3 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`). The list itself is the
 * students whose status is `cho_xep_lop` (decision 16: "Chờ xếp lớp" is the waiting list); this small table only adds
 * what a status cannot say: where the student came from (`nguon`: `nhap_tay`, `lead_chot` for a lead closed in NocoCRM,
 * `quay_lai_sau_nghi`), the day he joined, and, once placed, the class and the day. `trangThai` is `cho` or `da_xep`.
 * There is no deposit and no money here. No foreign key: the row remembers the ids of a student, a branch and a class,
 * and it is never deleted.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110009_create_edu_cho_xep_lop',

  async up({ builder }) {
    await builder.createCollection('eduChoXepLop', (c) => {
      c.increments('id');
      c.integer('hocVienId', { nullable: false });
      c.integer('coSoId', { nullable: false });
      c.string('nguon', { length: 24, nullable: false });
      c.string('ngayVaoCho', { length: 10, nullable: false });
      c.string('ghiChu', { length: 500, nullable: true });
      c.string('trangThai', {
        length: 8,
        nullable: false,
        defaultValue: 'cho',
      });
      c.integer('lopId', { nullable: true });
      c.string('ngayXepLop', { length: 10, nullable: true });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.string('nguoiXepId', { length: 64, nullable: true });
      c.datetime('createdAt', { nullable: false });
      c.index(['hocVienId', 'trangThai'], {
        name: 'ix_edu_cho_xep_lop_hoc_vien',
      });
      c.index(['coSoId', 'trangThai'], { name: 'ix_edu_cho_xep_lop_co_so' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduChoXepLop');
  },
});

export default migration;
