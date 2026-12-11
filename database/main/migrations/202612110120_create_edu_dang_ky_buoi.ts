import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * A student booked into (or out of) one lesson (V-05 of
 * `docs/plans/2026-12-10-ke-hoach-hoc-tu-seny-dotb-easyedu-eduspace.md`).
 *
 * `eduDangKyBuoi` is keyed by student, class, day and start time, not by the id of a lesson, so a notice can be written
 * before the lesson exists. `loai` says what it is (`hoc_bu`: a student of another class comes to this lesson).
 * `trangThai` is `hieu_luc` or `da_rut`; a withdrawn booking is kept and may be made again. No foreign key: the rows
 * remember ids.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110120_create_edu_dang_ky_buoi',

  async up({ builder }) {
    await builder.createCollection('eduDangKyBuoi', (c) => {
      c.increments('id');
      c.integer('hocVienId', { nullable: false });
      c.integer('lopId', { nullable: false });
      c.string('ngay', { length: 10, nullable: false });
      c.string('gioBatDau', { length: 5, nullable: false });
      c.string('loai', { length: 16, nullable: false });
      c.string('trangThai', {
        length: 16,
        nullable: false,
        defaultValue: 'hieu_luc',
      });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.string('nguoiRutId', { length: 64, nullable: true });
      c.datetime('rutLuc', { nullable: true });
      c.unique(['hocVienId', 'lopId', 'ngay', 'gioBatDau'], {
        name: 'uq_edu_dang_ky_buoi',
      });
      c.index(['lopId', 'ngay'], { name: 'ix_edu_dang_ky_buoi_lop_ngay' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduDangKyBuoi');
  },
});

export default migration;
