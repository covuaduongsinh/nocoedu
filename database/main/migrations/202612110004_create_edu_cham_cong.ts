import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The work record of the coaches (L5-1 of docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md).
 *
 * The work of a month is worked out from the sessions taught (taken attendance, the teacher of the session, and the
 * assistants of `eduBuoiHocGiaoVien`); a postponed or cancelled session was never taken, so it counts for nothing.
 * `eduChamCong` keeps the rows that are written: a manual row (`nguon = chinh_tay`) adds or takes `soBuoi` sessions
 * with a reason chosen from a short list, at the rate of that moment (`donGia`, so a later change of the rate does not
 * move it), and a row made when a pay period is closed (L5-2, `nguon = tu_dong`, `buoiHocId` set) freezes a session
 * taught. The table only grows: a manual row is undone by a row of the opposite sign (`daoNguocId` names the row it
 * reverses, and at most one row does), never edited or deleted, and it keeps the rate of the row it reverses. Like
 * `eduBuoiHocGiaoVien` it keeps no foreign keys: it remembers ids.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110004_create_edu_cham_cong',

  async up({ builder }) {
    await builder.createCollection('eduChamCong', (c) => {
      c.increments('id');
      c.string('thang', { length: 7, nullable: false });
      c.string('userId', { length: 64, nullable: false });
      c.integer('buoiHocId', { nullable: true });
      c.integer('soBuoi', { nullable: false });
      c.string('vaiTro', { length: 16, nullable: false, defaultValue: 'chinh' });
      c.integer('donGia', { nullable: false });
      c.string('nguon', {
        length: 16,
        nullable: false,
        defaultValue: 'chinh_tay',
      });
      c.string('lyDo', { length: 24, nullable: true });
      c.string('ghiChu', { length: 500, nullable: true });
      c.integer('daoNguocId', { nullable: true });
      c.string('nguoiGhiId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.index(['thang', 'userId'], { name: 'ix_edu_cham_cong_thang_user' });
      // A manual row is reversed at most once, by a row of the opposite sign that names it.
      c.unique('daoNguocId', { name: 'uq_edu_cham_cong_dao_nguoc' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduChamCong');
  },
});

export default migration;
