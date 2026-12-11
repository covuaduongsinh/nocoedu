import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The branch an expense is for (V-01). Not `coSoId`: that one follows the fund and decides who may see the entry. An
 * expense out of a branch fund carries that branch; out of a shared fund the person picks a branch, or the club as a
 * whole (`null`). Receipts and transfers leave it empty.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110110_edu_so_quy_co_so_chiu_chi',

  async up({ builder }) {
    await builder.alterCollection('eduSoQuy', (c) => {
      c.integer('coSoChiuChiId', { nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduSoQuy', (c) => {
      c.dropField('coSoChiuChiId');
    });
  },
});

export default migration;
