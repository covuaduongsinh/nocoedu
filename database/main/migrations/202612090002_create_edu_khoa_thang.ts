import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The month lock of the cash book (L2-3 of docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md).
 *
 * One row per month that was ever closed (`thang` is `YYYY-MM`, unique). A month is locked while `moLuc` is empty: no
 * entry can be recorded in it and none of its entries can be cancelled. Reopening it fills `moLuc`, `moBoiId` and the
 * reason `lyDoMo` (a reason is required); closing it again clears them.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612090002_create_edu_khoa_thang',

  async up({ builder }) {
    await builder.createCollection('eduKhoaThang', (c) => {
      c.increments('id');
      c.string('thang', { length: 7, nullable: false });
      c.string('khoaBoiId', { length: 64, nullable: false });
      c.datetime('khoaLuc', { nullable: false });
      c.string('moBoiId', { length: 64, nullable: true });
      c.datetime('moLuc', { nullable: true });
      c.string('lyDoMo', { length: 500, nullable: true });
      c.unique('thang', { name: 'uq_edu_khoa_thang_thang' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduKhoaThang');
  },
});

export default migration;
