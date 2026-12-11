import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Gifts bought with reward points (V-26, part 2).
 *
 * `eduQua` is the catalogue of a branch with the number left. `eduDoiQua` is one gift given to one student, with the
 * name and the price as they were that day; `soDiemId` is the row of the points ledger it wrote. A mistake is
 * cancelled with a reason, never deleted. No foreign key: the rows remember ids.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110170_create_edu_qua_tang',

  async up({ builder }) {
    await builder.createCollection('eduQua', (c) => {
      c.increments('id');
      c.integer('coSoId', { nullable: false });
      c.string('ten', { length: 100, nullable: false });
      c.integer('diem', { nullable: false });
      c.integer('soCon', { nullable: false });
      c.boolean('dangDung', { nullable: false });
      c.string('nguoiSuaId', { length: 64, nullable: false });
      c.datetime('updatedAt', { nullable: false });
      c.index('coSoId', { name: 'ix_edu_qua_co_so' });
    });
    await builder.createCollection('eduDoiQua', (c) => {
      c.increments('id');
      c.integer('hocVienId', { nullable: false });
      c.integer('coSoId', { nullable: false });
      c.integer('quaId', { nullable: false });
      c.string('tenQua', { length: 100, nullable: false });
      c.integer('diem', { nullable: false });
      c.integer('soDiemId', { nullable: false });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.datetime('huyLuc', { nullable: true });
      c.string('huyBoiId', { length: 64, nullable: true });
      c.string('lyDoHuy', { length: 255, nullable: true });
      c.index('hocVienId', { name: 'ix_edu_doi_qua_hoc_vien' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduDoiQua');
    await builder.dropCollection('eduQua');
  },
});

export default migration;
