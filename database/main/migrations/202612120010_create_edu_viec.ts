import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The club's to-do list (E-01 of docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md).
 *
 * `eduViec` is one task typed by a person: the text (`noiDung`, at most 500 characters, free text that never goes into a
 * log, an audit body or a notification), the branch it belongs to (`coSoId`, null for the whole club), who made it
 * (`nguoiTaoId`) and who has to do it (`nguoiDuocGiaoId`), its state (`trangThai` = `mo` | `xong`), an optional deadline
 * (`hanXuLy`), and an optional link to a student or a class by id (`hocVienId`, `lopId`; the name is read only when the
 * link is opened). `ngayTao` and `ngayXong` are the Vietnam days the list hides old tasks by; `xongLuc`, `nguoiXongId`
 * and `lyDoXong` say who closed it, when and (for a task typed by mistake) why.
 *
 * No foreign key: a task only remembers ids, so it never stops a branch, a student or a class from being removed. A task
 * is never deleted.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612120010_create_edu_viec',

  async up({ builder }) {
    await builder.createCollection('eduViec', (c) => {
      c.increments('id');
      c.string('noiDung', { length: 500, nullable: false });
      c.integer('coSoId', { nullable: true });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.string('nguoiDuocGiaoId', { length: 64, nullable: true });
      c.string('trangThai', { length: 8, nullable: false });
      c.string('hanXuLy', { length: 10, nullable: true });
      c.integer('hocVienId', { nullable: true });
      c.integer('lopId', { nullable: true });
      c.string('ngayTao', { length: 10, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.string('ngayXong', { length: 10, nullable: true });
      c.datetime('xongLuc', { nullable: true });
      c.string('nguoiXongId', { length: 64, nullable: true });
      c.string('lyDoXong', { length: 200, nullable: true });
      c.index(['nguoiDuocGiaoId', 'trangThai'], {
        name: 'ix_edu_viec_nguoi_duoc_giao',
      });
      c.index(['nguoiTaoId', 'trangThai'], { name: 'ix_edu_viec_nguoi_tao' });
      c.index(['coSoId', 'trangThai'], { name: 'ix_edu_viec_co_so' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduViec');
  },
});

export default migration;
