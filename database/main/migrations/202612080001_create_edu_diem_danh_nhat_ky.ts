import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The history of corrections to a saved attendance row (PLAN-DSC-EDU-LOPONE-12, L1), append only: old and new status,
 * homework flag and note, who changed them and when. No foreign keys: the history never blocks a change to the rows it
 * describes.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612080001_create_edu_diem_danh_nhat_ky',

  async up({ builder }) {
    await builder.createCollection('eduDiemDanhNhatKy', (c) => {
      c.increments('id');
      c.integer('diemDanhId', { nullable: false });
      c.integer('buoiHocId', { nullable: false });
      c.integer('hocVienId', { nullable: false });
      c.string('trangThaiCu', { length: 20, nullable: false });
      c.string('trangThaiMoi', { length: 20, nullable: false });
      c.boolean('daLamBtvnCu', { nullable: false });
      c.boolean('daLamBtvnMoi', { nullable: false });
      c.string('nhanXetCu', { length: 500, nullable: true });
      c.string('nhanXetMoi', { length: 500, nullable: true });
      c.string('nguoiSuaId', { length: 64, nullable: false });
      c.string('luc', { length: 30, nullable: false });
      c.index('buoiHocId', { name: 'ix_edu_dd_nhat_ky_buoi' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduDiemDanhNhatKy');
  },
});

export default migration;
