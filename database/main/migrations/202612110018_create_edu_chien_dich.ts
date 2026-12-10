import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Marketing campaigns (D2-09 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * `eduChienDich` is one campaign, recognised by the `utmCampaign` its links carry (kept in lower case). `chiPhiUocTinh`
 * is an estimate used to measure; the money itself is in the cash book, and `maPhieuChi` is the number of the payment
 * voucher there (text, no foreign key). `coSoId` null means the whole club. `eduLienHe.chienDichId` says which campaign
 * brought a contact.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110018_create_edu_chien_dich',

  async up({ builder }) {
    await builder.createCollection('eduChienDich', (c) => {
      c.increments('id');
      c.string('ten', { length: 191, nullable: false });
      c.string('utmCampaign', { length: 100, nullable: false });
      c.string('kenh', { length: 64, nullable: true });
      c.integer('coSoId', { nullable: true });
      c.string('batDau', { length: 10, nullable: false });
      c.string('ketThuc', { length: 10, nullable: true });
      c.string('trangThai', {
        length: 16,
        nullable: false,
        defaultValue: 'dang_chay',
      });
      c.integer('chiPhiUocTinh', { nullable: true });
      c.string('maPhieuChi', { length: 24, nullable: true });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.unique('utmCampaign', { name: 'uq_edu_chien_dich_utm' });
    });
    await builder.alterCollection('eduLienHe', (c) => {
      c.integer('chienDichId', { nullable: true });
      c.index(['chienDichId'], { name: 'ix_edu_lien_he_chien_dich' });
    });
  },

  async down({ builder }) {
    await builder.alterCollection('eduLienHe', (c) => {
      c.dropIndex('ix_edu_lien_he_chien_dich');
    });
    // A separate step: the index goes before the column it is on.
    await builder.alterCollection('eduLienHe', (c) => {
      c.dropField('chienDichId');
    });
    await builder.dropCollection('eduChienDich');
  },
});

export default migration;
