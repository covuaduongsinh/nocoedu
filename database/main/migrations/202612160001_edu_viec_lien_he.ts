import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * A task about an admissions contact (G1 of `docs/plans/2026-12-16-ke-hoach-dua-nococrm-b2c-vao-nocoedu.md`, M13).
 *
 * `lienHeId` is nullable: a task made from the card of a contact remembers which one. Like `hocVienId` and `lopId` it is
 * only an id, with no foreign key, so a task never stops a contact from being deleted; `/lienHe/xoa` and
 * `/lienHe/donQuaHan` clear it instead (the task stays, it only forgets the contact). The index serves the list of the
 * tasks of one contact.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612160001_edu_viec_lien_he',

  async up({ builder }) {
    await builder.alterCollection('eduViec', (c) => {
      c.integer('lienHeId', { nullable: true });
      c.index('lienHeId', { name: 'ix_edu_viec_lien_he' });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduViec', (c) => {
      c.dropIndex('ix_edu_viec_lien_he');
    });
    await builder.alterCollection('eduViec', (c) => {
      c.dropField('lienHeId');
    });
  },
});

export default migration;
