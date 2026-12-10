import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * The parent portal (D4-01a of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * `eduLinkPhuHuynh` is the private link of one parent: only the SHA-256 of its token is kept (`tokenHash`, unique),
 * with its expiry, its revocation and how often it was opened. `eduPhienPhuHuynh` is a browser session opened from such
 * a link: only the SHA-256 of the cookie value, how it was opened (`nguon`), the link it came from and the parents it
 * stands for (`phuHuynhIds`, a JSON array, so a later way of signing in can stand for several records of one family).
 * What a session may see is never stored: it is computed from the parent-student links at every request. No foreign
 * key: the rows remember ids. No name, phone number or anything about a child is stored here. Neither table goes into a
 * backup.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110050_create_edu_cong_phu_huynh',

  async up({ builder }) {
    await builder.createCollection('eduLinkPhuHuynh', (c) => {
      c.increments('id');
      c.integer('phuHuynhId', { nullable: false });
      c.string('tokenHash', { length: 64, nullable: false });
      c.datetime('hetHan', { nullable: false });
      c.datetime('thuHoiLuc', { nullable: true });
      c.integer('soLanMo', { nullable: false, defaultValue: 0 });
      c.datetime('moLanCuoiLuc', { nullable: true });
      c.string('nguoiTaoId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.unique(['tokenHash'], { name: 'uq_edu_link_ph_token' });
      c.index(['phuHuynhId'], { name: 'ix_edu_link_ph_phu_huynh' });
    });
    await builder.createCollection('eduPhienPhuHuynh', (c) => {
      c.increments('id');
      c.string('tokenHash', { length: 64, nullable: false });
      c.string('nguon', { length: 8, nullable: false });
      c.integer('linkId', { nullable: true });
      c.text('phuHuynhIds', { nullable: false });
      c.datetime('hetHan', { nullable: false });
      c.datetime('thuHoiLuc', { nullable: true });
      c.datetime('createdAt', { nullable: false });
      c.unique(['tokenHash'], { name: 'uq_edu_phien_ph_token' });
      c.index(['linkId'], { name: 'ix_edu_phien_ph_link' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduPhienPhuHuynh');
    await builder.dropCollection('eduLinkPhuHuynh');
  },
});

export default migration;
