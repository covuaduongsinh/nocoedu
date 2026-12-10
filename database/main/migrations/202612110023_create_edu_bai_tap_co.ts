import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The chess exercise library (D3-05a of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * `eduBaiTapCo` is one exercise: a position (`fen`, canonical, before `nuocMoDau`), the opponent's move that leads to
 * the position the student solves (`nuocMoDau`, UCI, optional: the Lichess convention) and the solution (`loiGiai`, UCI
 * moves separated by one space: the student's moves and the scripted answers). It may name one skill of the curriculum
 * (`kyNangId`, no foreign key). `eduBoBaiTap` is a set of exercises, `eduBoBaiTapMuc` its ordered items.
 *
 * What a coach writes is theirs (`nguoiTaoId`) and private until they share it (`chiaSe`). Nothing is deleted: an
 * exercise or a set is hidden (`trangThai = an`). `nguonMa` is the id of the source (a Lichess puzzle id), unique per
 * author, so importing the same puzzle twice does not make two exercises.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110023_create_edu_bai_tap_co',

  async up({ builder }) {
    await builder.createCollection('eduBaiTapCo', (c) => {
      c.increments('id');
      c.string('ten', { length: 191, nullable: false });
      c.string('fen', { length: 100, nullable: false });
      c.string('nuocMoDau', { length: 5, nullable: true });
      c.string('loiGiai', { length: 255, nullable: false });
      c.string('goiY', { length: 500, nullable: true });
      c.text('giaiThich', { nullable: true });
      c.integer('kyNangId', { nullable: true });
      c.integer('doKho', { nullable: true });
      c.string('nguon', { length: 16, nullable: false, defaultValue: 'hlv' });
      c.string('nguonMa', { length: 32, nullable: true });
      c.boolean('chiaSe', { nullable: false, defaultValue: false });
      c.string('trangThai', {
        length: 16,
        nullable: false,
        defaultValue: 'hoat_dong',
      });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.datetime('updatedAt', { nullable: false });
      c.index(['nguoiTaoId'], { name: 'ix_edu_bai_tap_co_nguoi_tao' });
      c.index(['kyNangId'], { name: 'ix_edu_bai_tap_co_ky_nang' });
      c.unique(['nguoiTaoId', 'nguonMa'], { name: 'uq_edu_bai_tap_co_nguon' });
    });
    await builder.createCollection('eduBoBaiTap', (c) => {
      c.increments('id');
      c.string('ten', { length: 191, nullable: false });
      c.string('moTa', { length: 500, nullable: true });
      c.integer('kyNangId', { nullable: true });
      c.boolean('chiaSe', { nullable: false, defaultValue: false });
      c.string('trangThai', {
        length: 16,
        nullable: false,
        defaultValue: 'hoat_dong',
      });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.datetime('updatedAt', { nullable: false });
      c.index(['nguoiTaoId'], { name: 'ix_edu_bo_bai_tap_nguoi_tao' });
    });
    await builder.createCollection('eduBoBaiTapMuc', (c) => {
      c.increments('id');
      c.integer('boBaiTapId', { nullable: false });
      c.integer('baiTapCoId', { nullable: false });
      c.integer('thuTu', { nullable: false });
      c.unique(['boBaiTapId', 'baiTapCoId'], {
        name: 'uq_edu_bo_bai_tap_muc',
      });
      c.index(['baiTapCoId'], { name: 'ix_edu_bo_bai_tap_muc_bai' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduBoBaiTapMuc');
    await builder.dropCollection('eduBoBaiTap');
    await builder.dropCollection('eduBaiTapCo');
  },
});

export default migration;
