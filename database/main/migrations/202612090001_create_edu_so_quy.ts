import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The cash book (L2-1 of docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md). Money is whole dong.
 *
 * - `eduQuy`: a fund (`tien_mat` of one branch, `ngan_hang`, `vi`). `soDuDau` is the balance at the start of
 *   `ngayBatDau`; the balance of a fund is that plus its entries, never a stored number.
 * - `eduSoQuy`: the ledger. Rows are only ever added: a cancellation fills `trangThai`, `lyDoHuy`, `huyBoiId`,
 *   `huyLuc`, a wrong figure is fixed by a new entry. `coSoId` is the branch the entry belongs to (the branch of the
 *   student for a receipt made from a payment, else the branch of the fund) so a branch manager is scoped by a column of
 *   the row itself. `nguon`/`nguonId` name what generated the entry (a payment)
 *   and are unique together, so generating the same entry twice is impossible. The voucher number is `tienTo` + `soThuTu`
 *   (unique together); `soChungTu` is its text. `quyDenId` is the receiving fund of a transfer.
 * - `eduBoDem`: the counters the voucher numbers come from. It is derived data (the next number is always at least the
 *   highest number in the ledger), so a backup does not hold it.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612090001_create_edu_so_quy',

  async up({ builder }) {
    await builder.createCollection('eduQuy', (c) => {
      c.increments('id');
      c.string('ten', { length: 120, nullable: false });
      c.string('loai', { length: 16, nullable: false });
      c.integer('coSoId', { nullable: true });
      c.integer('soDuDau', { nullable: false, defaultValue: 0 });
      c.string('ngayBatDau', { length: 10, nullable: false });
      c.string('trangThai', {
        length: 16,
        nullable: false,
        defaultValue: 'hoat_dong',
      });
      c.string('nguoiTaoId', { length: 64, nullable: true });
      c.datetime('createdAt', { nullable: false });
      c.foreignKey('coSoId', {
        references: { collection: 'eduCoSo', fields: ['id'] },
        name: 'fk_edu_quy_co_so',
      });
      c.index('coSoId', { name: 'ix_edu_quy_co_so' });
    });

    await builder.createCollection('eduSoQuy', (c) => {
      c.increments('id');
      c.integer('quyId', { nullable: false });
      c.integer('quyDenId', { nullable: true });
      c.integer('coSoId', { nullable: true });
      c.string('loai', { length: 16, nullable: false });
      c.string('danhMuc', { length: 32, nullable: false });
      c.integer('soTien', { nullable: false });
      c.string('ngay', { length: 10, nullable: false });
      c.string('thang', { length: 7, nullable: false });
      c.string('nguon', { length: 24, nullable: true });
      c.integer('nguonId', { nullable: true });
      c.string('ghiChu', { length: 255, nullable: true });
      c.string('tienTo', { length: 4, nullable: false });
      c.integer('soThuTu', { nullable: false });
      c.string('soChungTu', { length: 24, nullable: false });
      c.string('trangThai', {
        length: 16,
        nullable: false,
        defaultValue: 'da_ghi',
      });
      c.string('lyDoHuy', { length: 500, nullable: true });
      c.string('huyBoiId', { length: 64, nullable: true });
      c.datetime('huyLuc', { nullable: true });
      c.string('nguoiTaoId', { length: 64, nullable: true });
      c.datetime('createdAt', { nullable: false });
      c.foreignKey('quyId', {
        references: { collection: 'eduQuy', fields: ['id'] },
        name: 'fk_edu_so_quy_quy',
      });
      c.foreignKey('quyDenId', {
        references: { collection: 'eduQuy', fields: ['id'] },
        name: 'fk_edu_so_quy_quy_den',
      });
      c.foreignKey('coSoId', {
        references: { collection: 'eduCoSo', fields: ['id'] },
        name: 'fk_edu_so_quy_co_so',
      });
      c.index(['quyId', 'ngay'], { name: 'ix_edu_so_quy_quy_ngay' });
      c.index(['thang', 'coSoId'], { name: 'ix_edu_so_quy_thang_co_so' });
      c.unique(['tienTo', 'soThuTu'], { name: 'uq_edu_so_quy_so_phieu' });
      c.unique('soChungTu', { name: 'uq_edu_so_quy_so_chung_tu' });
      c.unique(['nguon', 'nguonId'], { name: 'uq_edu_so_quy_nguon' });
    });

    await builder.createCollection('eduBoDem', (c) => {
      c.increments('id');
      c.string('khoa', { length: 16, nullable: false });
      c.integer('giaTri', { nullable: false, defaultValue: 0 });
      c.unique('khoa', { name: 'uq_edu_bo_dem_khoa' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduBoDem');
    await builder.dropCollection('eduSoQuy');
    await builder.dropCollection('eduQuy');
  },
});

export default migration;
