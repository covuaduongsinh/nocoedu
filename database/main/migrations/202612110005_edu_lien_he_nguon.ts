import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Where an admissions contact came from and what it agreed to (D2-03a of
 * docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md).
 *
 * `nguon` is the source (`website|facebook|zalo|gioi_thieu|su_kien|nococrm|khac`; the older free-text `kenh` stays),
 * `utm*` the campaign marks, `trangDich` the landing path only (no query string), `chapNhanLienHeLuc` and
 * `phienBanDieuKhoan` the consent (null for a contact that came through the old webhook or by hand) and `khoaTiepNhan`
 * the idempotency key the sender chose: a second request with the same key changes nothing.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110005_edu_lien_he_nguon',

  async up({ builder }) {
    await builder.alterCollection('eduLienHe', (c) => {
      c.string('nguon', { length: 16, nullable: true });
      c.string('utmSource', { length: 100, nullable: true });
      c.string('utmMedium', { length: 100, nullable: true });
      c.string('utmCampaign', { length: 100, nullable: true });
      c.string('utmContent', { length: 100, nullable: true });
      c.string('trangDich', { length: 191, nullable: true });
      c.datetime('chapNhanLienHeLuc', { nullable: true });
      c.string('phienBanDieuKhoan', { length: 32, nullable: true });
      c.string('khoaTiepNhan', { length: 128, nullable: true });
      c.unique('khoaTiepNhan', { name: 'uq_edu_lien_he_khoa_tiep_nhan' });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduLienHe', (c) => {
      c.dropConstraint('uq_edu_lien_he_khoa_tiep_nhan');
    });
    // A separate step: the constraint goes before the column it is on.
    await builder.alterCollection('eduLienHe', (c) => {
      c.dropField('khoaTiepNhan');
      c.dropField('phienBanDieuKhoan');
      c.dropField('chapNhanLienHeLuc');
      c.dropField('trangDich');
      c.dropField('utmContent');
      c.dropField('utmCampaign');
      c.dropField('utmMedium');
      c.dropField('utmSource');
      c.dropField('nguon');
    });
  },
});

export default migration;
