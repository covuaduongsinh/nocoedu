import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The 40-session package, its gift and its book waiver (L3-4 of
 * docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md).
 *
 * - `soNgayHanNop`: the days the second instalment may wait, copied from the price list when the package is sold (empty
 *   for a package with no deadline: the 10 and the 20);
 * - `hanNopDot2`: the day the second instalment is due (the day of the first one + `soNgayHanNop`); empty until the first
 *   instalment is paid;
 * - `chuyenGoi20Luc` / `chuyenGoi20BoiId`: when and by whom an overdue 40 was turned into a 20 (the system never does it
 *   alone);
 * - `quaDaTraoLuc` / `quaDaTraoBoiId`: when and by whom the gift was handed over (a gift is not money: no cash-book entry).
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612090007_edu_goi_hoc_goi_40',

  async up({ builder }) {
    await builder.alterCollection('eduGoiHoc', (c) => {
      c.integer('soNgayHanNop', { nullable: true });
      c.string('hanNopDot2', { length: 10, nullable: true });
      c.datetime('chuyenGoi20Luc', { nullable: true });
      c.string('chuyenGoi20BoiId', { length: 64, nullable: true });
      c.datetime('quaDaTraoLuc', { nullable: true });
      c.string('quaDaTraoBoiId', { length: 64, nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduGoiHoc', (c) => {
      c.dropField('quaDaTraoBoiId');
      c.dropField('quaDaTraoLuc');
      c.dropField('chuyenGoi20BoiId');
      c.dropField('chuyenGoi20Luc');
      c.dropField('hanNopDot2');
      c.dropField('soNgayHanNop');
    });
  },
});

export default migration;
