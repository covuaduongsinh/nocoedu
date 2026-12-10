import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Homework by shareable link, graded on the server (D3-06 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * `eduBtvn` is one homework of one class: a frozen copy of the exercises of a set (`baiTap`, JSON text: position, setup
 * move, solution, hint), so editing the set later never changes what a student is graded against. `eduBtvnLink` is the
 * link of one student: only the SHA-256 of its token is kept (`tokenHash`, unique), with its expiry and revocation.
 * `eduBtvnLuotLam` is the work of one student on one exercise: the step reached, the mistakes, the position on the board
 * and every move tried (`nuocThu`, JSON text). `soLanThu` counts the moves tried and guards every update, so two moves
 * sent at once record one. No foreign key: the rows remember ids. No name of a child is stored here.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110028_create_edu_btvn',

  async up({ builder }) {
    await builder.createCollection('eduBtvn', (c) => {
      c.increments('id');
      c.string('ten', { length: 191, nullable: false });
      c.integer('lopId', { nullable: false });
      c.integer('coSoId', { nullable: false });
      c.integer('boBaiTapId', { nullable: false });
      c.text('baiTap', { nullable: false });
      c.integer('soBai', { nullable: false });
      c.boolean('choXemLoiGiai', { nullable: false, defaultValue: false });
      c.string('hanNop', { length: 10, nullable: true });
      c.string('trangThai', { length: 16, nullable: false, defaultValue: 'mo' });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.datetime('updatedAt', { nullable: false });
      c.index(['lopId'], { name: 'ix_edu_btvn_lop' });
    });
    await builder.createCollection('eduBtvnLink', (c) => {
      c.increments('id');
      c.integer('btvnId', { nullable: false });
      c.integer('hocVienId', { nullable: false });
      c.string('tokenHash', { length: 64, nullable: false });
      c.datetime('hetHan', { nullable: false });
      c.datetime('thuHoiLuc', { nullable: true });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.unique(['tokenHash'], { name: 'uq_edu_btvn_link_token' });
      c.index(['btvnId', 'hocVienId'], { name: 'ix_edu_btvn_link_hoc_vien' });
    });
    await builder.createCollection('eduBtvnLuotLam', (c) => {
      c.increments('id');
      c.integer('btvnId', { nullable: false });
      c.integer('hocVienId', { nullable: false });
      c.integer('baiSo', { nullable: false });
      c.string('trangThai', {
        length: 16,
        nullable: false,
        defaultValue: 'dang_lam',
      });
      c.integer('buoc', { nullable: false, defaultValue: 0 });
      c.integer('soLanSai', { nullable: false, defaultValue: 0 });
      c.integer('soLanThu', { nullable: false, defaultValue: 0 });
      c.string('fen', { length: 100, nullable: false });
      c.text('nuocThu', { nullable: true });
      c.datetime('capNhatLuc', { nullable: true });
      c.unique(['btvnId', 'hocVienId', 'baiSo'], {
        name: 'uq_edu_btvn_luot_lam',
      });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduBtvnLuotLam');
    await builder.dropCollection('eduBtvnLink');
    await builder.dropCollection('eduBtvn');
  },
});

export default migration;
