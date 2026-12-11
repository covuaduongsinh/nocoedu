import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Book money taken on its own becomes a receipt (V-04): how it was paid, its number (`NS-000001`) and, when the
 * administrator voids it, why. All empty on the rows from before and on those written by an instalment or imported:
 * only a row with a number is a receipt of its own.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110150_edu_nop_sach_phieu_thu',

  async up({ builder }) {
    await builder.alterCollection('eduNopSach', (c) => {
      c.string('hinhThuc', { length: 20, nullable: true });
      c.string('soPhieu', { length: 16, nullable: true });
      c.string('trangThai', { length: 16, nullable: true });
      c.string('lyDoHuy', { length: 500, nullable: true });
      c.string('huyBoiId', { length: 64, nullable: true });
      c.datetime('huyLuc', { nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduNopSach', (c) => {
      c.dropField('hinhThuc');
      c.dropField('soPhieu');
      c.dropField('trangThai');
      c.dropField('lyDoHuy');
      c.dropField('huyBoiId');
      c.dropField('huyLuc');
    });
  },
});

export default migration;
