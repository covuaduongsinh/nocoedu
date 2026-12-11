import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Counts of the cash in a fund (V-19 of `docs/plans/2026-12-10-ke-hoach-hoc-tu-seny-dotb-easyedu-eduspace.md`).
 *
 * `eduDemQuy` is one count: what was in the drawer (`soDem`), what the book said at that moment (`soSo`), the
 * difference (`lech`) with its reason, and the last entry of the fund counted in (`chungTuCuoiId`). A count is a
 * record only: it moves no money. Ids only, no foreign key.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110260_create_edu_dem_quy',

  async up({ builder }) {
    await builder.createCollection('eduDemQuy', (c) => {
      c.increments('id');
      c.integer('quyId', { nullable: false });
      c.string('ngay', { length: 10, nullable: false });
      c.integer('soDem', { nullable: false });
      c.integer('soSo', { nullable: false });
      c.integer('lech', { nullable: false });
      c.string('lyDo', { length: 500, nullable: true });
      c.integer('chungTuCuoiId', { nullable: true });
      c.string('nguoiDemId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.index('quyId', { name: 'ix_edu_dem_quy_quy' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduDemQuy');
  },
});

export default migration;
