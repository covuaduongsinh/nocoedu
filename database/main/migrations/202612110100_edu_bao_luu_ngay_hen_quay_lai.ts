import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The day a family says the student of a freeze will come back (V-13). Optional, and only a reminder to call: it never
 * moves the deadline (`hanCuoi`) or a session.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110100_edu_bao_luu_ngay_hen_quay_lai',

  async up({ builder }) {
    await builder.alterCollection('eduBaoLuu', (c) => {
      c.string('ngayHenQuayLai', { length: 10, nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduBaoLuu', (c) => {
      c.dropField('ngayHenQuayLai');
    });
  },
});

export default migration;
