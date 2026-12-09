import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Reminder rules the administrator can change (D2-08 of docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md).
 *
 * `eduLuatNhac` holds at most one row per kind of reminder (`loai`, unique): `batDat` turns it on or off, `mocNgay` is
 * the list of days before the due day to remind on (`1,0`: the day before and the day itself; at most 5 values of 0-30),
 * `nguoiNhan` the permission sets whose holders are told besides the managers of the branch. A kind with no row keeps
 * the default written in code, which is what the reminders did before this table existed.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110010_create_edu_luat_nhac',

  async up({ builder }) {
    await builder.createCollection('eduLuatNhac', (c) => {
      c.increments('id');
      c.string('loai', { length: 32, nullable: false });
      c.boolean('batDat', { nullable: false, defaultValue: true });
      c.string('mocNgay', { length: 32, nullable: false, defaultValue: '0' });
      c.string('nguoiNhan', { length: 200, nullable: true });
      c.string('capNhatBoiId', { length: 64, nullable: true });
      c.datetime('capNhatLuc', { nullable: true });
      c.unique('loai', { name: 'uq_edu_luat_nhac_loai' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduLuatNhac');
  },
});

export default migration;
