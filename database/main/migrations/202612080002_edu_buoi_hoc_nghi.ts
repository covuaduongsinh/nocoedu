import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * A session that is called off (PLAN-DSC-EDU-LOPONE-12, L1): `trangThai` becomes `hoan` (postponed) or `huy`
 * (cancelled) with the reason, who and when. A make-up session points at the one it replaces (`buoiBuChoId`; no foreign
 * key, so a restore needs no order inside the table).
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612080002_edu_buoi_hoc_nghi',

  async up({ builder }) {
    await builder.alterCollection('eduBuoiHoc', (c) => {
      c.string('lyDoNghi', { length: 500, nullable: true });
      c.string('nguoiNghiId', { length: 64, nullable: true });
      c.string('nghiLuc', { length: 30, nullable: true });
      c.integer('buoiBuChoId', { nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduBuoiHoc', (c) => {
      c.dropField('lyDoNghi');
      c.dropField('nguoiNghiId');
      c.dropField('nghiLuc');
      c.dropField('buoiBuChoId');
    });
  },
});

export default migration;
