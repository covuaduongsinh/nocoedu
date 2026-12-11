import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Renewal requests of parents (D4-05 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * `eduYeuCauGiaHan` is one "we want to go on" of a parent for one child: the branch of the child when it was sent
 * (`coSoId`, where the child was when the parent asked; the data scope follows the student's current branch), the student, the parent, where it stands
 * (`trangThai`: `moi`, `da_duyet`, `tu_choi`) and who answered it. It holds no money and creates nothing: the package
 * and the payment are made on the tuition screens.
 *
 * `khoaMo` is `hv:<student id>` while the request is open and null afterwards; it is unique, so a child never has two
 * open requests. No foreign key: the rows remember ids.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110070_create_edu_yeu_cau_gia_han',

  async up({ builder }) {
    await builder.createCollection('eduYeuCauGiaHan', (c) => {
      c.increments('id');
      c.integer('coSoId', { nullable: false });
      c.integer('hocVienId', { nullable: false });
      c.integer('phuHuynhId', { nullable: false });
      c.string('trangThai', {
        length: 16,
        nullable: false,
        defaultValue: 'moi',
      });
      c.string('khoaMo', { length: 32, nullable: true });
      c.string('nguoiXuLyId', { length: 64, nullable: true });
      c.string('ghiChuXuLy', { length: 500, nullable: true });
      c.datetime('xuLyLuc', { nullable: true });
      c.datetime('createdAt', { nullable: false });
      c.unique(['khoaMo'], { name: 'uq_edu_gia_han_mo' });
      c.index(['coSoId', 'trangThai'], { name: 'ix_edu_gia_han_co_so' });
      c.index(['hocVienId'], { name: 'ix_edu_gia_han_hoc_vien' });
      c.index(['phuHuynhId'], { name: 'ix_edu_gia_han_phu_huynh' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduYeuCauGiaHan');
  },
});

export default migration;
