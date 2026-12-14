import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The history of the day money was received being corrected (`POST /thanhToan/doiNgay`): one row per correction, kept
 * for ever (append only), with the day before, the day after, who did it and when. The payment row itself keeps only the
 * latest day; its cash-book receipt (`eduSoQuy`) is not touched, because the ledger never edits an entry.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612140001_create_edu_thanh_toan_doi_ngay',

  async up({ builder }) {
    await builder.createCollection('eduThanhToanDoiNgay', (c) => {
      c.increments('id');
      c.integer('thanhToanId', { nullable: false });
      c.integer('hocVienId', { nullable: false });
      c.string('ngayCu', { length: 10, nullable: false });
      c.string('ngayMoi', { length: 10, nullable: false });
      c.string('nguoiThucHienId', { length: 64, nullable: true });
      c.datetime('luc', { nullable: false });
      c.foreignKey('thanhToanId', {
        references: { collection: 'eduThanhToan', fields: ['id'] },
        name: 'fk_edu_doi_ngay_thanh_toan',
      });
      c.index('thanhToanId', { name: 'ix_edu_doi_ngay_thanh_toan' });
      c.index('hocVienId', { name: 'ix_edu_doi_ngay_hoc_vien' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduThanhToanDoiNgay');
  },
});

export default migration;
