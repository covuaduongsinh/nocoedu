import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The status history of a student (D2-06 of docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md).
 *
 * `eduHocVienTrangThai` only grows: one row for every change of `eduHocVien.trangThai`, with the status the student
 * had (`tuTrangThai`, null for a first record), the status they have now (`denTrangThai`), why (`lyDo`, a word of
 * `shared/edu-ly-do-nghi.ts`, required for a leave or a stop), a short note, the day, where the change came from
 * (`nguon`: `giao_dien`, `nhap`, `lark`, `he_thong`) and who did it. `coSoId` is copied from the student so the data
 * scope can filter on a column of the row itself. The day a student left and the day they came back are read from here;
 * `eduHocVien` has no column for them.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110003_create_edu_hoc_vien_trang_thai',

  async up({ builder }) {
    await builder.createCollection('eduHocVienTrangThai', (c) => {
      c.increments('id');
      c.integer('hocVienId', { nullable: false });
      c.integer('coSoId', { nullable: false });
      c.string('tuTrangThai', { length: 16, nullable: true });
      c.string('denTrangThai', { length: 16, nullable: false });
      c.string('lyDo', { length: 32, nullable: true });
      c.string('ghiChu', { length: 500, nullable: true });
      c.string('ngay', { length: 10, nullable: false });
      c.string('nguon', { length: 16, nullable: false });
      c.string('nguoiThucHienId', { length: 64, nullable: true });
      c.datetime('createdAt', { nullable: false });
      c.foreignKey('hocVienId', {
        references: { collection: 'eduHocVien', fields: ['id'] },
        name: 'fk_edu_hv_trang_thai_hoc_vien',
      });
      c.foreignKey('coSoId', {
        references: { collection: 'eduCoSo', fields: ['id'] },
        name: 'fk_edu_hv_trang_thai_co_so',
      });
      c.index(['hocVienId', 'ngay'], { name: 'ix_edu_hv_trang_thai_hoc_vien' });
      c.index(['coSoId', 'ngay'], { name: 'ix_edu_hv_trang_thai_co_so' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduHocVienTrangThai');
  },
});

export default migration;
