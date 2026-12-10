import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The period key of a comment grows from 7 to 8 characters: periodic reviews now run to K99 (`2026-K10`), and
 * PostgreSQL enforces the length where SQLite does not. Rolling back is refused by PostgreSQL once a two-digit review
 * exists, which keeps that comment.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110022_edu_nhan_xet_ky_dai',

  async up({ builder }) {
    await builder.alterCollection('eduNhanXetThang', (c) => {
      c.alterField('thang', { type: 'string', length: 8, nullable: false });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduNhanXetThang', (c) => {
      c.alterField('thang', { type: 'string', length: 7, nullable: false });
    });
  },
});

export default migration;
