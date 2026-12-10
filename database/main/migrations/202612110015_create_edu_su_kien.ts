import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Events with a limited number of seats (D2-10a of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * `eduSuKien` is one event of one branch. `eduSuKienDangKy` is one registration: a student of the club (`hocVienId`) or
 * a guest (`hoTenThamGia`, the name of who comes; the family's phone stays on the admissions contact `lienHeId`).
 * `trangThai`: `xac_nhan`, `cho_suat` (waiting list), `da_den`, `huy`. `khoaTrung` makes one person register once per
 * event and holds no readable personal data. No foreign key: the row remembers ids, and `lienHeId` is set to null when
 * the contact is deleted.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110015_create_edu_su_kien',

  async up({ builder }) {
    await builder.createCollection('eduSuKien', (c) => {
      c.increments('id');
      c.integer('coSoId', { nullable: false });
      c.string('ten', { length: 191, nullable: false });
      c.string('loai', { length: 16, nullable: false });
      c.string('ngay', { length: 10, nullable: false });
      c.string('gio', { length: 5, nullable: true });
      c.string('diaDiem', { length: 191, nullable: true });
      c.string('moTa', { length: 1000, nullable: true });
      c.integer('sucChua', { nullable: false });
      c.string('hanDangKy', { length: 10, nullable: true });
      c.string('hanKhach', { length: 10, nullable: true });
      c.string('trangThai', { length: 8, nullable: false, defaultValue: 'mo' });
      c.boolean('choCongKhai', { nullable: false, defaultValue: false });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.index(['coSoId', 'ngay'], { name: 'ix_edu_su_kien_co_so_ngay' });
    });
    await builder.createCollection('eduSuKienDangKy', (c) => {
      c.increments('id');
      c.integer('suKienId', { nullable: false });
      c.integer('coSoId', { nullable: false });
      c.integer('hocVienId', { nullable: true });
      c.integer('lienHeId', { nullable: true });
      c.string('hoTenThamGia', { length: 191, nullable: true });
      c.integer('namSinh', { nullable: true });
      c.string('fideId', { length: 16, nullable: true });
      c.integer('soNguoi', { nullable: false, defaultValue: 1 });
      c.string('trangThai', { length: 8, nullable: false });
      c.boolean('congKhaiTen', { nullable: false, defaultValue: false });
      c.string('khoaTrung', { length: 64, nullable: false });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.unique(['suKienId', 'khoaTrung'], {
        name: 'uq_edu_su_kien_dk_khoa',
      });
      c.index(['lienHeId'], { name: 'ix_edu_su_kien_dk_lien_he' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduSuKienDangKy');
    await builder.dropCollection('eduSuKien');
  },
});

export default migration;
