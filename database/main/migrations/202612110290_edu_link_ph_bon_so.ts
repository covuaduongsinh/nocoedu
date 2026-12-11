import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The last four digits of the phone number, asked before a parent link opens (V-18).
 *
 * `soDienThoaiHash` is a salted hash of the parent's number as it was when the link was made: once the number on the
 * parent record differs, by whatever way it was changed, the link and its sessions open nothing. `soLanSai` counts the
 * wrong answers in a row and `khoaDen` says until when no answer is taken. A link made before this migration has no
 * hash and no longer opens (the portal was never switched on).
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110290_edu_link_ph_bon_so',

  async up({ builder }) {
    await builder.alterCollection('eduLinkPhuHuynh', (c) => {
      c.string('soDienThoaiHash', { length: 64, nullable: true });
      c.integer('soLanSai', { nullable: false, defaultValue: 0 });
      c.datetime('khoaDen', { nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduLinkPhuHuynh', (c) => {
      c.dropField('khoaDen');
      c.dropField('soLanSai');
      c.dropField('soDienThoaiHash');
    });
  },
});

export default migration;
