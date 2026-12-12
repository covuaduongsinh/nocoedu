import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The day from which a branch may mark "excused, no make-up" (`vang_co_phep_khong_bu`, `YYYY-MM-DD`; `null` = never,
 * the button is hidden and the server refuses the status). Chosen by the head coach in the branch dialog
 * (docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md, E-03). Left empty by this migration.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612120030_edu_co_so_vang_khong_bu',

  async up({ builder }) {
    await builder.alterCollection('eduCoSo', (c) => {
      c.string('vangKhongBuTuNgay', { length: 10, nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduCoSo', (c) => {
      c.dropField('vangKhongBuTuNgay');
    });
  },
});

export default migration;
