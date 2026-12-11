import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Reopening a pay period (V-02 of `docs/plans/2026-12-10-ke-hoach-hoc-tu-seny-dotb-easyedu-eduspace.md`).
 *
 * The row of a reopened period stays, so the payouts that were cancelled keep their period: it is closed while `moLuc` is
 * empty. Closing it again empties `moLuc`; `moBoiId` and `lyDoMo` keep the last reopening.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110210_edu_ky_luong_mo_lai',

  async up({ builder }) {
    await builder.alterCollection('eduKyLuong', (c) => {
      c.datetime('moLuc', { nullable: true });
      c.string('moBoiId', { length: 64, nullable: true });
      c.string('lyDoMo', { length: 500, nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduKyLuong', (c) => {
      c.dropField('lyDoMo');
      c.dropField('moBoiId');
      c.dropField('moLuc');
    });
  },
});

export default migration;
