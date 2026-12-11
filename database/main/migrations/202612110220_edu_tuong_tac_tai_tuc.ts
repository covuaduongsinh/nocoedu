import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * What a family said about going on (V-12 of `docs/plans/2026-12-10-ke-hoach-hoc-tu-seny-dotb-easyedu-eduspace.md`).
 *
 * A logged talk may now carry the intention (`yDinh`: will pay, still thinking, not going on), the reason for not going
 * on (`lyDoNghi`, the codes of the leaving reasons) and the package it was about (`goiHocId`), so "not going on" holds
 * for that term only. All empty for the talks before.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110220_edu_tuong_tac_tai_tuc',

  async up({ builder }) {
    await builder.alterCollection('eduTuongTac', (c) => {
      c.string('yDinh', { length: 16, nullable: true });
      c.string('lyDoNghi', { length: 32, nullable: true });
      c.integer('goiHocId', { nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduTuongTac', (c) => {
      c.dropField('goiHocId');
      c.dropField('lyDoNghi');
      c.dropField('yDinh');
    });
  },
});

export default migration;
