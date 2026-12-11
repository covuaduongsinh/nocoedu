import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Who sent a family our way (V-15 of `docs/plans/2026-12-10-ke-hoach-hoc-tu-seny-dotb-easyedu-eduspace.md`).
 *
 * An admissions contact may name the parent who referred it (`gioiThieuPhuHuynhId`). Optional, no foreign key, no report
 * and no reward. Empty for the contacts before.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110230_edu_lien_he_gioi_thieu',

  async up({ builder }) {
    await builder.alterCollection('eduLienHe', (c) => {
      c.integer('gioiThieuPhuHuynhId', { nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduLienHe', (c) => {
      c.dropField('gioiThieuPhuHuynhId');
    });
  },
});

export default migration;
