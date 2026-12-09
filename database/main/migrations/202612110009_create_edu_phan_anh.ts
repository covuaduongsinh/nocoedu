import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Complaints and feedback with a deadline (D2-07 of docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md).
 *
 * `eduPhanAnh` is one complaint of a family: the branch (`coSoId`, a column of the row so the data scope filters on it),
 * the parent and/or student it is about, the channel, what was said (`noiDung`, at most 2.000 characters, personal data),
 * the severity (`mucDo`), where it stands (`trangThai`), the cause once known (`nguyenNhan`), who handles it
 * (`nguoiPhuTrachId`) and the deadline `hanXuLy` (worked out by the server from the day it was received and the
 * severity: 48, 72, 120 or 168 hours). A complaint is resolved with `cachGiaiQuyet`; `diemHaiLong` (1-5) is the family's
 * answer to "are you satisfied". `ma` is `PA00001`, unique.
 *
 * `eduTuongTac` gets `phanAnhId`: the survey of a complaint is an interaction tied to it.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110009_create_edu_phan_anh',

  async up({ builder }) {
    await builder.createCollection('eduPhanAnh', (c) => {
      c.increments('id');
      c.string('ma', { length: 16, nullable: false });
      c.integer('coSoId', { nullable: false });
      c.integer('phuHuynhId', { nullable: true });
      c.integer('hocVienId', { nullable: true });
      c.integer('lopId', { nullable: true });
      c.string('kenh', { length: 16, nullable: false });
      c.string('noiDung', { length: 2000, nullable: false });
      c.string('mucDo', { length: 16, nullable: false });
      c.string('trangThai', {
        length: 16,
        nullable: false,
        defaultValue: 'moi',
      });
      c.string('nguyenNhan', { length: 32, nullable: true });
      c.string('nguoiPhuTrachId', { length: 64, nullable: true });
      c.string('ngay', { length: 10, nullable: false });
      c.datetime('hanXuLy', { nullable: false });
      c.string('cachGiaiQuyet', { length: 1000, nullable: true });
      c.datetime('giaiQuyetLuc', { nullable: true });
      c.datetime('nangCapLuc', { nullable: true });
      c.integer('diemHaiLong', { nullable: true });
      c.string('nguoiGhiId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.foreignKey('coSoId', {
        references: { collection: 'eduCoSo', fields: ['id'] },
        name: 'fk_edu_phan_anh_co_so',
      });
      c.foreignKey('phuHuynhId', {
        references: { collection: 'eduPhuHuynh', fields: ['id'] },
        name: 'fk_edu_phan_anh_phu_huynh',
      });
      c.foreignKey('hocVienId', {
        references: { collection: 'eduHocVien', fields: ['id'] },
        name: 'fk_edu_phan_anh_hoc_vien',
      });
      c.unique('ma', { name: 'uq_edu_phan_anh_ma' });
      c.index(['coSoId', 'trangThai'], { name: 'ix_edu_phan_anh_co_so' });
      c.index(['hanXuLy'], { name: 'ix_edu_phan_anh_han' });
    });
    await builder.alterCollection('eduTuongTac', (c) => {
      c.integer('phanAnhId', { nullable: true });
      c.foreignKey('phanAnhId', {
        references: { collection: 'eduPhanAnh', fields: ['id'] },
        name: 'fk_edu_tuong_tac_phan_anh',
      });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduTuongTac', (c) => {
      c.dropField('phanAnhId');
    });
    await builder.dropCollection('eduPhanAnh');
  },
});

export default migration;
