import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Why a pay period was closed with a coach profile or an assistant rate missing (V-02 of
 * `docs/plans/2026-12-10-ke-hoach-hoc-tu-seny-dotb-easyedu-eduspace.md`). Empty when nothing was skipped.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110200_edu_ky_luong_bo_qua',

  async up({ builder }) {
    await builder.alterCollection('eduKyLuong', (c) => {
      c.string('lyDoBoQua', { length: 500, nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduKyLuong', (c) => {
      c.dropField('lyDoBoQua');
    });
  },
});

export default migration;
