import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * When the family told the club (V-09): an absence notice is in time or late by this moment, not by the moment a person
 * typed it in. Empty for the other kinds of booking.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110130_edu_dang_ky_buoi_bao_luc',

  async up({ builder }) {
    await builder.alterCollection('eduDangKyBuoi', (c) => {
      c.datetime('baoLuc', { nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduDangKyBuoi', (c) => {
      c.dropField('baoLuc');
    });
  },
});

export default migration;
