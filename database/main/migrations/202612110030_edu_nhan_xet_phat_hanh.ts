import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Publishing the monthly comments (D4-02 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * `trangThai` of `eduNhanXetThang` is `nhap` or `da_phat_hanh`. `phatHanhLuc` and `nguoiPhatHanhId` say when and by
 * whom a comment was published; both are empty on a draft. The index serves the list of drafts waiting to be published.
 * Existing comments stay drafts: nothing is published by this migration.
 *
 * `down` drops the two columns: who published and when is lost; the status column stays.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110030_edu_nhan_xet_phat_hanh',

  async up({ builder }) {
    await builder.alterCollection('eduNhanXetThang', (c) => {
      c.datetime('phatHanhLuc', { nullable: true });
      c.string('nguoiPhatHanhId', { length: 64, nullable: true });
      c.index(['trangThai', 'thang'], {
        name: 'ix_edu_nhan_xet_trang_thai_thang',
      });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduNhanXetThang', (c) => {
      c.dropIndex('ix_edu_nhan_xet_trang_thai_thang');
    });
    // A separate step: the index goes before the column it is on.
    await builder.alterCollection('eduNhanXetThang', (c) => {
      c.dropField('nguoiPhatHanhId');
      c.dropField('phatHanhLuc');
    });
  },
});

export default migration;
