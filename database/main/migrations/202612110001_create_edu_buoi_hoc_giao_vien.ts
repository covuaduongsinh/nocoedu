import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Who teaches a session besides the actual teacher of `eduBuoiHoc.hlvId` (D3-01b of
 * docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md).
 *
 * `eduBuoiHocGiaoVien` is one teacher of one session: `vaiTro` is `chinh` (a second main teacher, co-teaching) or
 * `tro_giang` (an assistant), `nguon` says where the row came from (`lich`, `day_thay`, `nhap_lark`), and `lopId` and `ngay`
 * are copied from the session so a lookup by teacher and period does not need a join. A teacher appears once in a session.
 * The table keeps no foreign keys: like `eduDotThu` it remembers ids.
 *
 * `eduHoSoGv.thuLaoTroGiang` is the pay of one session of an assistant, in dong (empty = not set). It is read and written
 * only through `/hoSoGv/thuLaoTroGiang`, never through the record API.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110001_create_edu_buoi_hoc_giao_vien',

  async up({ builder }) {
    await builder.createCollection('eduBuoiHocGiaoVien', (c) => {
      c.increments('id');
      c.integer('buoiHocId', { nullable: false });
      c.integer('lopId', { nullable: false });
      c.string('ngay', { length: 10, nullable: false });
      c.string('userId', { length: 64, nullable: false });
      c.string('vaiTro', {
        length: 16,
        nullable: false,
        defaultValue: 'tro_giang',
      });
      c.string('nguon', { length: 16, nullable: false, defaultValue: 'lich' });
      c.string('nguoiGhiId', { length: 64, nullable: true });
      c.datetime('createdAt', { nullable: false });
      c.unique(['buoiHocId', 'userId'], {
        name: 'uq_edu_buoi_hoc_giao_vien_buoi_user',
      });
      c.index('userId', { name: 'ix_edu_buoi_hoc_giao_vien_user' });
    });
    await builder.alterCollection('eduHoSoGv', (c) => {
      c.integer('thuLaoTroGiang', { nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduHoSoGv', (c) => {
      c.dropField('thuLaoTroGiang');
    });
    await builder.dropCollection('eduBuoiHocGiaoVien');
  },
});

export default migration;
