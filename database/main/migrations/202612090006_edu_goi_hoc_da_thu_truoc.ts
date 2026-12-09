import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Money a package had already collected before the ledger started (L3-3b of
 * docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md).
 *
 * A package loaded from Lark is often paid in part, and the part the club already holds has no payment row in the
 * application. The accountant enters what is still owed (`/congNo/nhapConNo`); the application keeps the difference as
 * `daThuTruoc` (collected before the ledger), who entered it and when. It counts as paid tuition, never as a payment: no
 * receipt number, no cash-book entry, no sessions (the sessions the package already added stay as they were). It is
 * entered once (0 means "not entered").
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612090006_edu_goi_hoc_da_thu_truoc',

  async up({ builder }) {
    await builder.alterCollection('eduGoiHoc', (c) => {
      c.integer('daThuTruoc', { nullable: false, defaultValue: 0 });
      c.string('nhapNoBoiId', { length: 64, nullable: true });
      c.datetime('nhapNoLuc', { nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduGoiHoc', (c) => {
      c.dropField('nhapNoLuc');
      c.dropField('nhapNoBoiId');
      c.dropField('daThuTruoc');
    });
  },
});

export default migration;
