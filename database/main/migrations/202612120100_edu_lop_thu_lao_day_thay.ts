import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The substitute switch of a class (E-06 PR2 of `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`).
 *
 * - `eduLop.thuLaoDayThayTheoLop`: when true, a substitute teaching one session of the class with no rate of their own
 *   for that session or class is paid the class rate of the class's main coach in the main role (`server/edu/thu-lao-ba-bac.ts`).
 *   Not null, false for every class: nothing turns it on but the owner, through `/thuLaoRieng/lop/dayThay`.
 * - `eduChamCong.dayThay`: true on a line paid that way, frozen with its rate and tier when a pay period is closed.
 *   Empty on every other line (manual rows, lines frozen before this column existed).
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612120100_edu_lop_thu_lao_day_thay',

  async up({ builder }) {
    await builder.alterCollection('eduLop', (c) => {
      c.boolean('thuLaoDayThayTheoLop', {
        nullable: false,
        defaultValue: false,
      });
    });
    await builder.alterCollection('eduChamCong', (c) => {
      c.boolean('dayThay', { nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduChamCong', (c) => {
      c.dropField('dayThay');
    });
    await builder.alterCollection('eduLop', (c) => {
      c.dropField('thuLaoDayThayTheoLop');
    });
  },
});

export default migration;
