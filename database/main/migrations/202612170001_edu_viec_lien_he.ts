import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * A task of the to-do list may name an admissions contact (M13, G1 of
 * `docs/plans/2026-12-16-ke-hoach-dua-nococrm-b2c-vao-nocoedu.md`).
 *
 * `lienHeId` is nullable: a task made before this column existed, or one that is about no family, keeps it empty. Like
 * `hocVienId` and `lopId` it is only an id, with no foreign key, so a task never stops a contact from being deleted;
 * `/lienHe/xoa` and `/lienHe/donQuaHan` set it back to null instead (a task is never deleted). The index serves the
 * list of the tasks of one contact.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612170001_edu_viec_lien_he',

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
