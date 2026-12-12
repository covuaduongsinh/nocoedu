import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The bank account a coach is paid into (E-09 PR1 of `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`).
 *
 * `eduTaiKhoanGv` holds at most one account per coach (`userId`, unique): `maNganHang` (the 6-digit NAPAS BIN of the
 * bank, the code VietQR takes), `soTaiKhoan` (digits only) and `tenChuTaiKhoan` (the holder, upper case without
 * diacritics, as banks print it). `nguoiGhiId` and `ghiLuc` say who wrote it last and when. It is personal data of an
 * adult, kept apart from `eduHoSoGv` on purpose (decision "Câu 2" of the plan): no record API, read and written only
 * through `/hoSoGv/taiKhoan/*` by the administrator. Ids only, no foreign key, like the other pay tables.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612120090_create_edu_tai_khoan_gv',

  async up({ builder }) {
    await builder.createCollection('eduTaiKhoanGv', (c) => {
      c.increments('id');
      c.string('userId', { length: 64, nullable: false });
      c.string('maNganHang', { length: 6, nullable: false });
      c.string('soTaiKhoan', { length: 19, nullable: false });
      c.string('tenChuTaiKhoan', { length: 70, nullable: false });
      c.string('nguoiGhiId', { length: 64, nullable: true });
      c.datetime('ghiLuc', { nullable: false });
      c.unique(['userId'], { name: 'uq_edu_tai_khoan_gv_user' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduTaiKhoanGv');
  },
});

export default migration;
