import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Reward points (V-26, part 1).
 *
 * `eduSoDiem` is a ledger: rows are only added, a mistake is corrected by a second row with the opposite number that
 * names the first one in `daoCuaId` (unique, so a row is reversed once). The points of a student are the sum of their
 * rows; no total is stored. `eduMucDiem` holds the numbers an administrator changed (the defaults are in the code).
 * `eduCoSo.diemThuongTuNgay` is the switch of a branch: empty = off, otherwise lessons from that day earn points.
 * No foreign key: the rows remember ids.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110160_create_edu_diem_thuong',

  async up({ builder }) {
    await builder.createCollection('eduSoDiem', (c) => {
      c.increments('id');
      c.integer('hocVienId', { nullable: false });
      c.integer('coSoId', { nullable: false });
      c.integer('diem', { nullable: false });
      c.string('loai', { length: 20, nullable: false });
      c.string('lyDo', { length: 40, nullable: true });
      c.string('ghiChu', { length: 255, nullable: true });
      c.integer('buoiHocId', { nullable: true });
      c.integer('daoCuaId', { nullable: true });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.index('hocVienId', { name: 'ix_edu_so_diem_hoc_vien' });
      c.index('buoiHocId', { name: 'ix_edu_so_diem_buoi' });
      c.unique('daoCuaId', { name: 'uq_edu_so_diem_dao' });
    });
    await builder.createCollection('eduMucDiem', (c) => {
      c.increments('id');
      c.string('loai', { length: 20, nullable: false });
      c.integer('diem', { nullable: false });
      c.string('nguoiSuaId', { length: 64, nullable: false });
      c.datetime('updatedAt', { nullable: false });
      c.unique('loai', { name: 'uq_edu_muc_diem_loai' });
    });
    await builder.alterCollection('eduCoSo', (c) => {
      c.string('diemThuongTuNgay', { length: 10, nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduCoSo', (c) => {
      c.dropField('diemThuongTuNgay');
    });
    await builder.dropCollection('eduMucDiem');
    await builder.dropCollection('eduSoDiem');
  },
});

export default migration;
