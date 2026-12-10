import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Merging duplicate parents (D2-05 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`).
 *
 * A merged parent is never deleted: it stays as a tombstone whose `gopVaoId` names the parent it was merged into (and
 * `gopLuc` when). `gopVaoId` is a plain indexed integer, **not** a foreign key: a key pointing at its own table makes a
 * restore fail on PostgreSQL (a table is inserted in one go and a key cannot be deferred).
 *
 * `eduGopTrung` is the ledger of the decisions of the administrator: a merge (`loai = gop`) or "these two are not the
 * same family" (`loai = khong_trung`, so the pair is not proposed again). `anhChup` keeps the ids and codes of both
 * parents and the ids of the rows that moved (no name or phone; read only by the administrator, blocked from MCP).
 * `khoa` is unique: `gop:<merged id>` (a parent is merged once) or `khong_trung:<smaller id>:<larger id>`. No foreign
 * key.
 *
 * `down` drops the ledger and the two columns: the record of every merge is lost and the tombstones become ordinary
 * parents again (the rows already moved stay on the parent kept). Take a backup before rolling it back.
 */
const migration: MigrationDefinition = defineMigration({
  name: '202612110020_edu_gop_trung_phu_huynh',

  async up({ builder }) {
    await builder.alterCollection('eduPhuHuynh', (c) => {
      c.integer('gopVaoId', { nullable: true });
      c.datetime('gopLuc', { nullable: true });
      c.index(['gopVaoId'], { name: 'ix_edu_phu_huynh_gop_vao' });
    });
    await builder.createCollection('eduGopTrung', (c) => {
      c.increments('id');
      c.string('loai', { length: 16, nullable: false });
      c.integer('phuHuynhGiuId', { nullable: false });
      c.integer('phuHuynhBoId', { nullable: false });
      c.string('khoa', { length: 64, nullable: false });
      c.text('anhChup', { nullable: true });
      c.string('nguoiThucHienId', { length: 64, nullable: false });
      c.datetime('createdAt', { nullable: false });
      c.unique('khoa', { name: 'uq_edu_gop_trung_khoa' });
      c.index(['phuHuynhGiuId'], { name: 'ix_edu_gop_trung_giu' });
      c.index(['phuHuynhBoId'], { name: 'ix_edu_gop_trung_bo' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('eduGopTrung');
    await builder.alterCollection('eduPhuHuynh', (c) => {
      c.dropIndex('ix_edu_phu_huynh_gop_vao');
    });
    // A separate step: the index goes before the column it is on.
    await builder.alterCollection('eduPhuHuynh', (c) => {
      c.dropField('gopLuc');
      c.dropField('gopVaoId');
    });
  },
});

export default migration;
