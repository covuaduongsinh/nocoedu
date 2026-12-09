import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Receipt numbers and voiding of a payment (L3-2 of docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md).
 *
 * `eduThanhToan` gets `soPhieu` (`BL-000001`, from the voucher counter `BL`; empty for the payments made before the
 * numbers existed and for those imported from Lark, shown as `#id`), and a state: `hieu_luc` (the default, so every
 * existing payment stays in force) or `da_huy` with the reason, who voided it and when. A voided payment is never
 * counted as money received (`server/edu/thanh-toan.ts`) and stays in the table.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612090004_edu_thanh_toan_huy',

  async up({ builder }) {
    await builder.alterCollection('eduThanhToan', (c) => {
      c.string('soPhieu', { length: 24, nullable: true });
      c.string('trangThai', {
        length: 16,
        nullable: false,
        defaultValue: 'hieu_luc',
      });
      c.string('lyDoHuy', { length: 500, nullable: true });
      c.string('huyBoiId', { length: 64, nullable: true });
      c.datetime('huyLuc', { nullable: true });
      c.unique('soPhieu', { name: 'uq_edu_thanh_toan_so_phieu' });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduThanhToan', (c) => {
      c.dropConstraint('uq_edu_thanh_toan_so_phieu');
    });
    // A separate step: the constraint goes before the column it is on.
    await builder.alterCollection('eduThanhToan', (c) => {
      c.dropField('huyLuc');
      c.dropField('huyBoiId');
      c.dropField('lyDoHuy');
      c.dropField('trangThai');
      c.dropField('soPhieu');
    });
  },
});

export default migration;
