import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Books on the shelf of each branch (V-23 of `docs/plans/2026-12-10-ke-hoach-hoc-tu-seny-dotb-easyedu-eduspace.md`).
 *
 * - `eduTonSach` is what is written by hand: books coming in (`nhap`, `soLuong` added), a count (`kiem_ke`, `soLuong` is
 *   what is there from that moment) and a move between branches (`chuyen`, two rows, one negative). What goes out is
 *   not written here: it is the handouts.
 * - `eduPhatSach` gets a state so a handout made by mistake can be cancelled: empty for every handout in force,
 *   `da_huy` with the reason, who and when. A cancelled handout stays in the table.
 * Ids only, no foreign key.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110280_create_edu_ton_sach',

  async up({ builder }) {
    await builder.createCollection('eduTonSach', (c) => {
      c.increments('id');
      c.integer('sachId', { nullable: false });
      c.integer('coSoId', { nullable: false });
      c.string('loai', { length: 16, nullable: false });
      c.integer('soLuong', { nullable: false });
      c.string('ngay', { length: 10, nullable: false });
      c.string('ghiChu', { length: 500, nullable: true });
      c.string('nguoiGhiId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.index(['coSoId', 'sachId'], { name: 'ix_edu_ton_sach_co_so' });
    });
    await builder.alterCollection('eduPhatSach', (c) => {
      c.string('trangThai', { length: 16, nullable: true });
      c.string('lyDoHuy', { length: 500, nullable: true });
      c.string('huyBoiId', { length: 64, nullable: true });
      c.datetime('huyLuc', { nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduPhatSach', (c) => {
      c.dropField('huyLuc');
      c.dropField('huyBoiId');
      c.dropField('lyDoHuy');
      c.dropField('trangThai');
    });
    await builder.dropCollection('eduTonSach');
  },
});

export default migration;
