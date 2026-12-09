import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The care interaction log (D2-01 of docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md).
 *
 * `eduTuongTac` is one call, message or meeting with a family: who (`lienHeId` of a prospect, `phuHuynhId` of a parent,
 * `hocVienId` of the child the talk was about; at least a contact or a parent), where (`coSoId`, a column of the row
 * so the data scope can filter on it), how (`kenh`, `chieu` out or in, `ketQua`, `loai`), what was said (`noiDung`, at
 * most 1.000 characters, personal data), when (`ngay`, `gio`) and the call-back day (`henLai`). `diemHaiLong` (1-5)
 * belongs to a survey (`loai = khao_sat`) only. `nguoiGhiId` is set by the server. The table only grows by
 * `POST /tuongTac/ghi`; its rows go with the contact or the parent they are about, in the same transaction.
 *
 * `externalId` is for a later import and is never an empty string (empty means null).
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110001_create_edu_tuong_tac',

  async up({ builder }) {
    await builder.createCollection('eduTuongTac', (c) => {
      c.increments('id');
      c.integer('coSoId', { nullable: false });
      c.integer('lienHeId', { nullable: true });
      c.integer('phuHuynhId', { nullable: true });
      c.integer('hocVienId', { nullable: true });
      c.string('kenh', { length: 16, nullable: false });
      c.string('chieu', { length: 8, nullable: false });
      c.string('ketQua', { length: 16, nullable: false });
      c.string('loai', { length: 16, nullable: false });
      c.integer('diemHaiLong', { nullable: true });
      c.string('noiDung', { length: 1000, nullable: true });
      c.string('ngay', { length: 10, nullable: false });
      c.string('gio', { length: 5, nullable: true });
      c.string('henLai', { length: 10, nullable: true });
      c.string('nguoiGhiId', { length: 64, nullable: false });
      c.string('externalId', { length: 191, nullable: true });
      c.datetime('createdAt', { nullable: false });
      c.foreignKey('coSoId', {
        references: { collection: 'eduCoSo', fields: ['id'] },
        name: 'fk_edu_tuong_tac_co_so',
      });
      c.foreignKey('lienHeId', {
        references: { collection: 'eduLienHe', fields: ['id'] },
        name: 'fk_edu_tuong_tac_lien_he',
      });
      c.foreignKey('phuHuynhId', {
        references: { collection: 'eduPhuHuynh', fields: ['id'] },
        name: 'fk_edu_tuong_tac_phu_huynh',
      });
      c.foreignKey('hocVienId', {
        references: { collection: 'eduHocVien', fields: ['id'] },
        name: 'fk_edu_tuong_tac_hoc_vien',
      });
      c.index(['lienHeId', 'ngay'], { name: 'ix_edu_tuong_tac_lien_he' });
      c.index(['phuHuynhId', 'ngay'], { name: 'ix_edu_tuong_tac_phu_huynh' });
      c.index(['coSoId', 'ngay'], { name: 'ix_edu_tuong_tac_co_so' });
      c.unique('externalId', { name: 'uq_edu_tuong_tac_external_id' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduTuongTac');
  },
});

export default migration;
