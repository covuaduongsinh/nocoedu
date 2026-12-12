import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The dated log of the timetable and the main coach of a class (E-07 of
 * docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md).
 *
 * `eduLopMoc` is one change: the class (`lopId`), the kind (`loai` = `hlv` | `lich`), the day it applies from
 * (`ngayApDung`, `YYYY-MM-DD`), the value before and after — a coach account id (`hlvTruoc`, `hlvSau`) or the weekly
 * slots as JSON of `{thu, gioBatDau, gioKetThuc}` (`lichTruoc`, `lichSau`), never free text — who made it and when
 * (`nguoiTaoId`, `createdAt`). Only the newest active milestone of each kind can be taken back: it is then
 * `trangThai = da_go` with `nguoiGoId`, `goLuc`, and stays in the log.
 *
 * No foreign key: a milestone only remembers ids.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612120060_create_edu_lop_moc',

  async up({ builder }) {
    await builder.createCollection('eduLopMoc', (c) => {
      c.increments('id');
      c.integer('lopId', { nullable: false });
      c.string('loai', { length: 8, nullable: false });
      c.string('ngayApDung', { length: 10, nullable: false });
      c.string('hlvTruoc', { length: 64, nullable: true });
      c.string('hlvSau', { length: 64, nullable: true });
      c.text('lichTruoc', { nullable: true });
      c.text('lichSau', { nullable: true });
      c.string('trangThai', { length: 8, nullable: false });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.string('nguoiGoId', { length: 64, nullable: true });
      c.datetime('goLuc', { nullable: true });
      c.index(['lopId', 'loai', 'trangThai'], { name: 'ix_edu_lop_moc_lop' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduLopMoc');
  },
});

export default migration;
