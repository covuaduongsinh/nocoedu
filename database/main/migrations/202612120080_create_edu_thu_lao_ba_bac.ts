import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Pay of a class and of a session at its own rate (E-06 PR1 of `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`).
 *
 * The rate of one session of a coach is chosen in three tiers: the rate of that session, else the rate of its class,
 * else the rate of the coach's profile (the milestones of `eduThuLaoMoc`, E-05).
 *
 * - `eduThuLaoLop` is one milestone of the rate of one coach in one class for one role (`vaiTro`: `chinh` = main coach,
 *   `tro_giang` = assistant): from `ngayApDung` (a `YYYY-MM-DD` day) a session of class `lopId` taught in that role is
 *   paid `soTien` dong. An empty `soTien` ends the class rate from that day (the profile rate applies again); 0 pays 0.
 *   One milestone per coach, class, role and day.
 * - `eduThuLaoBuoi` is the rate of one coach for one session in one role: `soTien` dong (0 pays 0), with a reason of at
 *   least five characters (`lyDo`, free text, never logged or audited). One per coach, session and role.
 * - `eduChamCong.bac` is the tier a line was paid at (`buoi`, `lop`, `hoSo`), frozen with its rate when a pay period is
 *   closed. Empty on a manual row and on lines frozen before this column existed (all of them profile rates).
 *
 * `nguoiGhiId` and `ghiLuc` say who wrote a rate and when. Ids only, no foreign key, like the other pay tables.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612120080_create_edu_thu_lao_ba_bac',

  async up({ builder }) {
    await builder.createCollection('eduThuLaoLop', (c) => {
      c.increments('id');
      c.string('userId', { length: 64, nullable: false });
      c.integer('lopId', { nullable: false });
      c.string('vaiTro', { length: 16, nullable: false });
      c.string('ngayApDung', { length: 10, nullable: false });
      c.integer('soTien', { nullable: true });
      c.string('nguoiGhiId', { length: 64, nullable: false });
      c.datetime('ghiLuc', { nullable: false });
      c.unique(['userId', 'lopId', 'vaiTro', 'ngayApDung'], {
        name: 'uq_edu_thu_lao_lop_ngay',
      });
      c.index(['lopId'], { name: 'ix_edu_thu_lao_lop_lop' });
    });
    await builder.createCollection('eduThuLaoBuoi', (c) => {
      c.increments('id');
      c.string('userId', { length: 64, nullable: false });
      c.integer('buoiHocId', { nullable: false });
      c.string('vaiTro', { length: 16, nullable: false });
      c.integer('soTien', { nullable: false });
      c.string('lyDo', { length: 500, nullable: false });
      c.string('nguoiGhiId', { length: 64, nullable: false });
      c.datetime('ghiLuc', { nullable: false });
      c.unique(['userId', 'buoiHocId', 'vaiTro'], {
        name: 'uq_edu_thu_lao_buoi',
      });
      c.index(['buoiHocId'], { name: 'ix_edu_thu_lao_buoi_buoi' });
    });
    await builder.alterCollection('eduChamCong', (c) => {
      c.string('bac', { length: 8, nullable: true });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduChamCong', (c) => {
      c.dropField('bac');
    });
    await builder.dropCollection('eduThuLaoBuoi');
    await builder.dropCollection('eduThuLaoLop');
  },
});

export default migration;
