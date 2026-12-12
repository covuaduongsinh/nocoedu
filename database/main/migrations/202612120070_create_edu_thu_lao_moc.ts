import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Pay rates that take effect from a day (E-05 PR1 of `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`).
 *
 * `eduThuLaoMoc` is one milestone of the pay of one coach for one role: from `ngayApDung` (a `YYYY-MM-DD` day) a session
 * taught as `vaiTro` (`chinh` = main coach, `tro_giang` = assistant) is paid `soTien` dong. The rate of a session is the
 * milestone of the coach and role with the greatest `ngayApDung` not after the day of the session; with none, the
 * profile number (`eduHoSoGv.thuLaoMotBuoi` / `thuLaoTroGiang`) is used as before. `nguoiGhiId` and `ghiLuc` say who
 * wrote it and when; `nguoiGhiId` is empty for the first milestones this migration builds. One milestone per coach,
 * role and day. Ids only, no foreign key, like the other pay tables.
 *
 * The first milestone of every coach is built here from the rates stored now, from 2027-01-01 (decision "Câu 5" of the
 * plan): a profile's main rate always (0 is a rate), the assistant rate only when it was set. Being equal to the profile,
 * they change no number. It is a data step of this migration, not a seed, because it must copy the rates exactly once,
 * at the moment the table appears; written out literally, importing nothing.
 */
const FIRST_DAY = '2027-01-01';

const migration: MigrationDefinition = defineMigration({
  name: '202612120070_create_edu_thu_lao_moc',

  async up({ builder, query }) {
    await builder.createCollection('eduThuLaoMoc', (c) => {
      c.increments('id');
      c.string('userId', { length: 64, nullable: false });
      c.string('vaiTro', { length: 16, nullable: false });
      c.string('ngayApDung', { length: 10, nullable: false });
      c.integer('soTien', { nullable: false });
      c.string('nguoiGhiId', { length: 64, nullable: true });
      c.datetime('ghiLuc', { nullable: false });
      c.unique(['userId', 'vaiTro', 'ngayApDung'], {
        name: 'uq_edu_thu_lao_moc_ngay',
      });
    });

    const profiles = await query
      .selectFrom('eduHoSoGv')
      .select(['userId', 'thuLaoMotBuoi', 'thuLaoTroGiang'])
      .orderBy('id')
      .execute();
    const ghiLuc = new Date();
    const rows = profiles.flatMap((profile) => [
      {
        userId: String(profile.userId),
        vaiTro: 'chinh',
        ngayApDung: FIRST_DAY,
        soTien: Number(profile.thuLaoMotBuoi ?? 0),
        nguoiGhiId: null,
        ghiLuc,
      },
      ...(profile.thuLaoTroGiang == null
        ? []
        : [
            {
              userId: String(profile.userId),
              vaiTro: 'tro_giang',
              ngayApDung: FIRST_DAY,
              soTien: Number(profile.thuLaoTroGiang),
              nguoiGhiId: null,
              ghiLuc,
            },
          ]),
    ]);
    for (let i = 0; i < rows.length; i += 200)
      await query
        .insertInto('eduThuLaoMoc')
        .values(rows.slice(i, i + 200))
        .execute();
  },

  async down({ builder }) {
    await builder.dropCollection('eduThuLaoMoc');
  },
});

export default migration;
