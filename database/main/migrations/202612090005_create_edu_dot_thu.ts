import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Tuition paid in instalments (L3-3a of docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md).
 *
 * `eduDotThu` is one instalment of a package: its place (`thuTu`), the tuition it paid (`hocPhi`) and the book money
 * (`tienSach`), the sessions it unlocks (`soBuoi`), the payment that made it (`thanhToanId`) and its state: `cho_cong`
 * (the sessions wait until the balance runs out), `da_cong` (the sessions are on the balance) or `da_huy` (its payment
 * was voided). `thuTu` is never reused, even after a void, so (`goiHocId`, `thuTu`) is unique.
 *
 * `eduGoiHoc.chiaDot` marks a package sold to be paid in instalments: its sessions are credited by instalment, not
 * all at once. `eduThanhToan.tienSach` is the part of a payment that is book money; the tuition a payment covers is
 * `soTien - tienSach` (0 for every payment made before this migration).
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612090005_create_edu_dot_thu',

  async up({ builder }) {
    await builder.createCollection('eduDotThu', (c) => {
      c.increments('id');
      c.integer('goiHocId', { nullable: false });
      c.integer('thuTu', { nullable: false });
      c.integer('soBuoi', { nullable: false, defaultValue: 0 });
      c.integer('hocPhi', { nullable: false, defaultValue: 0 });
      c.integer('tienSach', { nullable: false, defaultValue: 0 });
      c.integer('thanhToanId', { nullable: true });
      c.string('trangThai', {
        length: 16,
        nullable: false,
        defaultValue: 'cho_cong',
      });
      c.string('ngayCong', { length: 10, nullable: true });
      c.datetime('createdAt', { nullable: false });
      c.unique(['goiHocId', 'thuTu'], {
        name: 'uq_edu_dot_thu_goi_hoc_thu_tu',
      });
    });

    await builder.alterCollection('eduGoiHoc', (c) => {
      c.boolean('chiaDot', { nullable: false, defaultValue: false });
    });

    await builder.alterCollection('eduThanhToan', (c) => {
      c.integer('tienSach', { nullable: false, defaultValue: 0 });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduThanhToan', (c) => {
      c.dropField('tienSach');
    });
    await builder.alterCollection('eduGoiHoc', (c) => {
      c.dropField('chiaDot');
    });
    await builder.dropCollection('eduDotThu');
  },
});

export default migration;
