import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Holidays of the center or of one branch (PLAN-DSC-EDU-LOPONE-12, L1). A session on such a day is "closed" because of
 * this row; the session itself is not changed, so cancelling the holiday brings it back. A holiday is cancelled, never
 * deleted. `coSoId` null means every branch.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612080003_create_edu_ngay_nghi',

  async up({ builder }) {
    await builder.createCollection('eduNgayNghi', (c) => {
      c.increments('id');
      c.string('tuNgay', { length: 10, nullable: false });
      c.string('denNgay', { length: 10, nullable: false });
      c.integer('coSoId', { nullable: true });
      c.string('lyDo', { length: 500, nullable: false });
      c.string('trangThai', { length: 10, nullable: false });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.string('taoLuc', { length: 30, nullable: false });
      c.string('nguoiHuyId', { length: 64, nullable: true });
      c.string('huyLuc', { length: 30, nullable: true });
      c.index('denNgay', { name: 'ix_edu_ngay_nghi_den' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduNgayNghi');
  },
});

export default migration;
