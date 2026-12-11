import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * A fixed weekly lesson a student attends besides the class they belong to (V-06). One balance of sessions as before.
 *
 * `lopLichId` is a slot of the timetable of that class. `tuNgay` is the first day; `denNgay` the last one, empty while
 * the student still comes. A row is ended, never deleted. No foreign key: the rows remember ids.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110140_create_edu_ca_them',

  async up({ builder }) {
    await builder.createCollection('eduCaThem', (c) => {
      c.increments('id');
      c.integer('hocVienId', { nullable: false });
      c.integer('lopId', { nullable: false });
      c.integer('lopLichId', { nullable: false });
      c.string('tuNgay', { length: 10, nullable: false });
      c.string('denNgay', { length: 10, nullable: true });
      c.string('ghiChu', { length: 500, nullable: true });
      c.string('nguoiGhiId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.string('nguoiNgungId', { length: 64, nullable: true });
      c.datetime('ngungLuc', { nullable: true });
      c.index('hocVienId', { name: 'ix_edu_ca_them_hoc_vien' });
      c.index('lopId', { name: 'ix_edu_ca_them_lop' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduCaThem');
  },
});

export default migration;
