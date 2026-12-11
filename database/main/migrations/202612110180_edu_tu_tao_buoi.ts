import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Sessions created every night from the timetables (V-07, part 1).
 *
 * `eduBuoiHoc.nguonTao` says who created a session (`tay` by the button, `may` by the night job; empty for the older
 * ones) and `lopLichId` the slot of the timetable it came from. `eduCoSo.tuTaoBuoiTuNgay` is the switch of a branch:
 * empty = off, otherwise the night job creates the lessons from that day.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110180_edu_tu_tao_buoi',

  async up({ builder }) {
    await builder.alterCollection('eduBuoiHoc', (c) => {
      c.string('nguonTao', { length: 8, nullable: true });
      c.integer('lopLichId', { nullable: true });
    });
    await builder.alterCollection('eduCoSo', (c) => {
      c.string('tuTaoBuoiTuNgay', { length: 10, nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduCoSo', (c) => {
      c.dropField('tuTaoBuoiTuNgay');
    });
    await builder.alterCollection('eduBuoiHoc', (c) => {
      c.dropField('lopLichId');
      c.dropField('nguonTao');
    });
  },
});

export default migration;
