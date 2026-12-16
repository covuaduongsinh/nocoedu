import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The lead pool of a branch (G5 of `docs/plans/2026-12-16-ke-hoach-dua-nococrm-b2c-vao-nocoedu.md`, M04).
 *
 * "Nobody took it" is an empty `eduLienHe.nguoiPhuTrachId`, which the table already has: no table is added. Three nullable
 * columns of the contact say what the pool needs to know: `phuTrachLuc` (when the person in charge took it or was given
 * it), `daThaLuc` (when it was last put back in the pool) and `lyDoTha` (a short reason, at most 200 characters, free text
 * that is never written into a log). The index serves the pool of one branch.
 *
 * `eduCoSo.thuHoiLeadSauNgay` is the switch of the automatic recall, in the style of the other per-branch switches
 * (`tuTaoBuoiTuNgay`): empty means off, a number is the days a lead may stay with its person in charge without a logged
 * talk before the nightly job puts it back in the pool. It is off everywhere until the club agrees its rule.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612160020_edu_kho_lead',

  async up({ builder }) {
    await builder.alterCollection('eduLienHe', (c) => {
      c.datetime('phuTrachLuc', { nullable: true });
      c.datetime('daThaLuc', { nullable: true });
      c.string('lyDoTha', { length: 200, nullable: true });
      c.index(['coSoId', 'nguoiPhuTrachId'], {
        name: 'ix_edu_lien_he_co_so_phu_trach',
      });
    });
    await builder.alterCollection('eduCoSo', (c) => {
      c.integer('thuHoiLeadSauNgay', { nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduCoSo', (c) => {
      c.dropField('thuHoiLeadSauNgay');
    });
    await builder.alterCollection('eduLienHe', (c) => {
      c.dropIndex('ix_edu_lien_he_co_so_phu_trach');
    });
    await builder.alterCollection('eduLienHe', (c) => {
      c.dropField('lyDoTha');
      c.dropField('daThaLuc');
      c.dropField('phuTrachLuc');
    });
  },
});

export default migration;
