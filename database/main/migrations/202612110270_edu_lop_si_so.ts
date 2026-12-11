import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The size a class can take (V-21 of `docs/plans/2026-12-10-ke-hoach-hoc-tu-seny-dotb-easyedu-eduspace.md`).
 * `eduLop.siSoToiDa` is empty for no limit; a full class only warns.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110270_edu_lop_si_so',

  async up({ builder }) {
    await builder.alterCollection('eduLop', (c) => {
      c.integer('siSoToiDa', { nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduLop', (c) => {
      c.dropField('siSoToiDa');
    });
  },
});

export default migration;
