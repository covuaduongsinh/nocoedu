import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Cancelling the payout of a coach and paying again (V-02 of
 * `docs/plans/2026-12-10-ke-hoach-hoc-tu-seny-dotb-easyedu-eduspace.md`).
 *
 * `eduChiLuong` gets a state: `hieu_luc` (the default, so every existing payout stays in force) or `da_huy` with the
 * reason, who cancelled it and when. A cancelled payout stays in the table, and paying again adds a row, so the unique
 * key becomes period + coach + `lanChi` (1 for every existing row).
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110190_edu_chi_luong_huy',

  async up({ builder }) {
    await builder.alterCollection('eduChiLuong', (c) => {
      c.dropConstraint('uq_edu_chi_luong_ky_user');
    });
    await builder.alterCollection('eduChiLuong', (c) => {
      c.integer('lanChi', { nullable: false, defaultValue: 1 });
      c.string('trangThai', {
        length: 16,
        nullable: false,
        defaultValue: 'hieu_luc',
      });
      c.string('lyDoHuy', { length: 500, nullable: true });
      c.string('huyBoiId', { length: 64, nullable: true });
      c.datetime('huyLuc', { nullable: true });
    });
    await builder.alterCollection('eduChiLuong', (c) => {
      c.unique(['kyLuongId', 'userId', 'lanChi'], {
        name: 'uq_edu_chi_luong_ky_user_lan',
      });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduChiLuong', (c) => {
      c.dropConstraint('uq_edu_chi_luong_ky_user_lan');
    });
    // A separate step: the constraint goes before the column it is on.
    await builder.alterCollection('eduChiLuong', (c) => {
      c.dropField('huyLuc');
      c.dropField('huyBoiId');
      c.dropField('lyDoHuy');
      c.dropField('trangThai');
      c.dropField('lanChi');
    });
    // Fails, on purpose, when a coach was paid again after a cancellation: that history has no place in the old table.
    await builder.alterCollection('eduChiLuong', (c) => {
      c.unique(['kyLuongId', 'userId'], { name: 'uq_edu_chi_luong_ky_user' });
    });
  },
});

export default migration;
