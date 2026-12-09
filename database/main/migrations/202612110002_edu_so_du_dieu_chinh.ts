import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Manual adjustment of the sessions of a student, and its reversal (D1-01 of
 * docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md).
 *
 * A ledger row (`eduSoDuNhatKy`) of reason `dieu_chinh` and no package is an adjustment. New columns:
 * - `loaiDieuChinh`: `tang_buoi`, `sua_nham`, `khop_lark` or `khac`;
 * - `lyDoDieuChinh`: the reason a person typed. It is NOT in the readable fields of the ledger, because a coach reads the
 *   ledger of the class through `edu.soDu`; only `/soDu/nhatKy` shows it, to a person who may adjust;
 * - `daoNguocId`: on a reversing row, the row it reverses. Unique, so a row is reversed at most once.
 * Rows are never edited or deleted: a mistake is reversed by a new row of the opposite sign.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110002_edu_so_du_dieu_chinh',

  async up({ builder }) {
    await builder.alterCollection('eduSoDuNhatKy', (c) => {
      c.string('loaiDieuChinh', { length: 32, nullable: true });
      c.string('lyDoDieuChinh', { length: 500, nullable: true });
      c.integer('daoNguocId', { nullable: true });
      c.unique('daoNguocId', { name: 'uq_edu_so_du_dao_nguoc' });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduSoDuNhatKy', (c) => {
      c.dropConstraint('uq_edu_so_du_dao_nguoc');
    });
    // A separate step: the constraint goes before the column it is on.
    await builder.alterCollection('eduSoDuNhatKy', (c) => {
      c.dropField('daoNguocId');
      c.dropField('lyDoDieuChinh');
      c.dropField('loaiDieuChinh');
    });
  },
});

export default migration;
