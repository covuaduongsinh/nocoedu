import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Voiding a package sold by mistake (D1-06a of docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md).
 *
 * A voided package keeps its row, marked `trangThai = da_huy`, with the reason a person typed (`lyDoHuy`), who voided it
 * (`huyBoiId`) and when (`huyLuc`). All three are empty for every package that is in force.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110003_edu_goi_hoc_huy',

  async up({ builder }) {
    await builder.alterCollection('eduGoiHoc', (c) => {
      c.string('lyDoHuy', { length: 500, nullable: true });
      c.string('huyBoiId', { length: 64, nullable: true });
      c.datetime('huyLuc', { nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduGoiHoc', (c) => {
      c.dropField('huyLuc');
      c.dropField('huyBoiId');
      c.dropField('lyDoHuy');
    });
  },
});

export default migration;
