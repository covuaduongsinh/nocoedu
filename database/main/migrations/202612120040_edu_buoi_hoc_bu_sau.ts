import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * A postponed session must choose its make-up (E-03 PR2, `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`):
 * either a make-up session at once (`buoiBuChoId` on the new session) or "make up later" with a deadline. `buSauHan`
 * is that deadline, a Vietnam day `YYYY-MM-DD`; null on every session called off before this change and on every
 * cancelled one. No index: the list of postponed sessions waiting for a make-up reads `trangThai = 'hoan'`.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612120040_edu_buoi_hoc_bu_sau',

  async up({ builder }) {
    await builder.alterCollection('eduBuoiHoc', (c) => {
      c.string('buSauHan', { length: 10, nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduBuoiHoc', (c) => {
      c.dropField('buSauHan');
    });
  },
});

export default migration;
