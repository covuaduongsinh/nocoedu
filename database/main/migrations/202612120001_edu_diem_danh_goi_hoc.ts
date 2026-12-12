import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Manual assignment of an attendance row to a tuition package
 * (`docs/plans/2026-12-12-ke-hoach-gan-buoi-hoc-vao-ky-hoc-phi.md`).
 *
 * `goiHocId` is nullable: `null` keeps the default first-in, first-out allocation (`server/edu/phan-bo-goi.ts`);
 * setting it pins that attendance deduction to the chosen active package of the same student so that term's remaining
 * sessions (`conLai`) reflect the assignment. No physical foreign key so `eduDiemDanh` stays before `eduGoiHoc` in
 * `BACKUP_TABLES` and older snapshots keep restoring; integrity is enforced in `POST /goiHoc/ganBuoiHoc`.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612120001_edu_diem_danh_goi_hoc',

  async up({ builder }) {
    await builder.alterCollection('eduDiemDanh', (c) => {
      c.integer('goiHocId', { nullable: true });
      c.index('goiHocId', { name: 'ix_edu_diem_danh_goi_hoc' });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduDiemDanh', (c) => {
      c.dropIndex('ix_edu_diem_danh_goi_hoc');
    });
    await builder.alterCollection('eduDiemDanh', (c) => {
      c.dropField('goiHocId');
    });
  },
});

export default migration;
