import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * A correction of the day a payment was received also moves the buying day of the package when that day followed the
 * payment (`POST /thanhToan/doiNgay`). The history row keeps which package moved and from which day to which, so the
 * move can be read back. All three are empty on a correction that left the package alone (and on rows written before
 * this column existed).
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612140010_edu_thanh_toan_doi_ngay_goi',

  async up({ builder }) {
    await builder.alterCollection('eduThanhToanDoiNgay', (c) => {
      c.integer('goiHocId', { nullable: true });
      c.string('ngayMuaCu', { length: 10, nullable: true });
      c.string('ngayMuaMoi', { length: 10, nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduThanhToanDoiNgay', (c) => {
      c.dropField('ngayMuaMoi');
      c.dropField('ngayMuaCu');
      c.dropField('goiHocId');
    });
  },
});

export default migration;
