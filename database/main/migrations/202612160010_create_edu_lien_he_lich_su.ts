import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The status history of an admissions contact (G2 of `docs/plans/2026-12-16-ke-hoach-dua-nococrm-b2c-vao-nocoedu.md`,
 * M14): one row each time `eduLienHe.trangThai` changes, so the timeline of a contact can say who moved it, when and
 * why. Codes only, no free text: the status before (`tuTrangThai`, null when unknown) and after (`denTrangThai`), the
 * reason a family did not enrol (`lyDoKhongChot`, a code of `shared/edu-hoc-thu.ts`), where the change came from
 * (`nguon`) and who made it (`nguoiThucHienId`, null for the system).
 *
 * The branch (`coSoId`) is copied from the contact so the row can be scoped like the contact. The foreign key to the
 * contact means the rows go with it (`/lienHe/xoa`, `/lienHe/donQuaHan`); the table is append only and is never edited.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612160010_create_edu_lien_he_lich_su',

  async up({ builder }) {
    await builder.createCollection('eduLienHeLichSu', (c) => {
      c.increments('id');
      c.integer('lienHeId', { nullable: false });
      c.integer('coSoId', { nullable: false });
      c.string('tuTrangThai', { length: 16, nullable: true });
      c.string('denTrangThai', { length: 16, nullable: false });
      c.string('lyDoKhongChot', { length: 32, nullable: true });
      c.string('nguon', { length: 24, nullable: false });
      c.string('nguoiThucHienId', { length: 64, nullable: true });
      c.string('ngay', { length: 10, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.foreignKey('lienHeId', {
        references: { collection: 'eduLienHe', fields: ['id'] },
        name: 'fk_edu_lien_he_lich_su_lien_he',
      });
      c.foreignKey('coSoId', {
        references: { collection: 'eduCoSo', fields: ['id'] },
        name: 'fk_edu_lien_he_lich_su_co_so',
      });
      c.index(['lienHeId', 'ngay'], { name: 'ix_edu_lien_he_lich_su_lien_he' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduLienHeLichSu');
  },
});

export default migration;
