import { databaseManagerToken } from '@nocobase/db';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  coachOnDay,
  type Milestone,
  slotsOnDay,
} from '../../server/edu/moc-lop.js';
import { weekdayOf } from '../../server/edu/so-du.js';
import { createUpcomingSessions } from '../../server/edu/tao-buoi.js';
import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

/** The dated log of a class's timetable and main coach (E-07). Made-up names only. */

afterEach(() => {
  vi.useRealTimers();
});

const json = async (response: Response) => (await response.json()) as any;

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'moc-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'moc-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'moc-ql-a',
    'edu_quan_ly_co_so',
  );
  const managerB = await userWithRole(
    testApp,
    admin,
    'moc-ql-b',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  await q.deleteFrom('eduLopLich').allowAllRows().execute();
  // 2027-01-04 is a Monday.
  await q
    .insertInto('eduLopLich')
    .values({
      lopId: ids.lopA,
      thu: weekdayOf('2027-01-04'),
      gioBatDau: '17:30',
      gioKetThuc: '19:00',
    })
    .execute();
  const database = testApp.application.container.resolve(databaseManagerToken);
  const sessions = async () =>
    (
      await q
        .selectFrom('eduBuoiHoc')
        .select(['ngay', 'gioBatDau', 'hlvId', 'trangThai'])
        .where('lopId', '=', ids.lopA)
        .orderBy('ngay', 'asc')
        .execute()
    ).map(
      (row: any) =>
        `${row.ngay} ${row.gioBatDau} ${row.hlvId === hlvA.id ? 'A' : row.hlvId === hlvB.id ? 'B' : String(row.hlvId)} ${row.trangThai}`,
    );
  const milestones = async () =>
    (await q
      .selectFrom('eduLopMoc')
      .selectAll()
      .where('lopId', '=', ids.lopA)
      .orderBy('id', 'asc')
      .execute()) as any[];
  const classCoach = async () =>
    (
      await q
        .selectFrom('eduLop')
        .select('hlvId')
        .where('id', '=', ids.lopA)
        .executeTakeFirstOrThrow()
    ).hlvId;
  const slots = async () =>
    (
      await q
        .selectFrom('eduLopLich')
        .select(['thu', 'gioBatDau', 'gioKetThuc'])
        .where('lopId', '=', ids.lopA)
        .execute()
    ).map((row: any) => `${row.thu} ${row.gioBatDau}-${row.gioKetThuc}`);
  return {
    admin,
    hlvA,
    hlvB,
    managerA,
    managerB,
    ids,
    q,
    database,
    sessions,
    milestones,
    classCoach,
    slots,
  };
}

/** Two machine-made Monday lessons (4 and 11 January 2027); the first one has its register taken. */
async function twoLessons(s: Awaited<ReturnType<typeof setup>>) {
  await s.q
    .updateTable('eduCoSo')
    .set({ tuTaoBuoiTuNgay: '2027-01-02' })
    .where('id', '=', s.ids.coSoA)
    .execute();
  await createUpcomingSessions(s.database, '2027-01-02');
  const first = await s.q
    .selectFrom('eduBuoiHoc')
    .select('id')
    .where('lopId', '=', s.ids.lopA)
    .where('ngay', '=', '2027-01-04')
    .executeTakeFirstOrThrow();
  await s.q
    .insertInto('eduDiemDanh')
    .values({
      buoiHocId: Number(first.id),
      hocVienId: s.ids.hocVienA,
      trangThai: 'co_mat',
    })
    .execute();
  await s.q
    .updateTable('eduBuoiHoc')
    .set({ trangThai: 'da_diem_danh' })
    .where('id', '=', Number(first.id))
    .execute();
}

const coachChange = (
  s: Awaited<ReturnType<typeof setup>>,
  ngayApDung: string,
  hlvId: string | null,
  apDung = true,
  who = s.admin,
) =>
  post(who, '/lop/moc/tao', {
    lopId: s.ids.lopA,
    loai: 'hlv',
    ngayApDung,
    hlvId,
    apDung,
  });

test(
  'each change writes one milestone, a preview writes nothing, and only the newest of a kind is taken back',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2027-01-02T03:00:00Z'),
    });
    const s = await setup(testApp, connection);
    await twoLessons(s);
    expect(await s.sessions()).toEqual([
      '2027-01-04 17:30 A da_diem_danh',
      '2027-01-11 17:30 A du_kien',
    ]);

    // A preview is the same write, rolled back.
    const preview = await json(
      await coachChange(s, '2027-01-04', s.hlvB.id, false),
    );
    expect(preview.data).toMatchObject({ sua: 1, bo: 0 });
    expect(preview.data.vuong).toMatchObject([
      { ngay: '2027-01-04', lyDo: 'da_co_du_lieu' },
    ]);
    expect(await s.milestones()).toHaveLength(0);
    expect(await s.classCoach()).toBe(s.hlvA.id);

    // The day is required and never before today.
    expect((await coachChange(s, '2027-01-01', s.hlvB.id)).status).toBe(400);
    expect(
      (
        await post(s.admin, '/lop/moc/tao', {
          lopId: s.ids.lopA,
          loai: 'hlv',
          hlvId: s.hlvB.id,
          apDung: true,
        })
      ).status,
    ).toBe(400);

    // One change, one milestone; the session already marked keeps its coach.
    expect((await coachChange(s, '2027-01-04', s.hlvB.id)).status).toBe(200);
    const [first] = await s.milestones();
    expect(await s.milestones()).toHaveLength(1);
    expect(first).toMatchObject({
      loai: 'hlv',
      ngayApDung: '2027-01-04',
      hlvTruoc: s.hlvA.id,
      hlvSau: s.hlvB.id,
      trangThai: 'hieu_luc',
      lichTruoc: null,
    });
    expect(await s.classCoach()).toBe(s.hlvB.id);
    expect(await s.sessions()).toEqual([
      '2027-01-04 17:30 A da_diem_danh',
      '2027-01-11 17:30 B du_kien',
    ]);
    // The same coach again is not a change.
    const same = await coachChange(s, '2027-01-11', s.hlvB.id);
    expect(same.status).toBe(400);
    expect(await same.text()).toContain('EDU_NOTHING_CHANGED');

    // A timetable change: its own kind, its own milestone, with the slots before and after.
    const timetable = await post(s.admin, '/lop/moc/tao', {
      lopId: s.ids.lopA,
      loai: 'lich',
      ngayApDung: '2027-01-05',
      lich: [
        {
          thu: weekdayOf('2027-01-04'),
          gioBatDau: '18:00',
          gioKetThuc: '19:30',
        },
      ],
      apDung: true,
    });
    expect(timetable.status).toBe(200);
    expect(await s.milestones()).toHaveLength(2);
    expect((await s.milestones())[1]).toMatchObject({
      loai: 'lich',
      ngayApDung: '2027-01-05',
      hlvTruoc: null,
      lichTruoc: JSON.stringify([
        { thu: 2, gioBatDau: '17:30', gioKetThuc: '19:00' },
      ]),
      lichSau: JSON.stringify([
        { thu: 2, gioBatDau: '18:00', gioKetThuc: '19:30' },
      ]),
    });
    expect(await s.slots()).toEqual(['2 18:00-19:30']);
    expect(await s.sessions()).toEqual([
      '2027-01-04 17:30 A da_diem_danh',
      '2027-01-11 18:00 B du_kien',
    ]);

    // A second coach change: not before the newest of its kind.
    const early = await coachChange(s, '2027-01-03', s.hlvA.id);
    expect(early.status).toBe(400);
    expect(await early.text()).toContain('EDU_MILESTONE_BEFORE_NEWEST');
    expect((await coachChange(s, '2027-01-11', s.hlvA.id)).status).toBe(200);
    const coachRows = (await s.milestones()).filter(
      (row) => row.loai === 'hlv',
    );
    expect(coachRows).toHaveLength(2);
    expect(await s.sessions()).toEqual([
      '2027-01-04 17:30 A da_diem_danh',
      '2027-01-11 18:00 A du_kien',
    ]);

    // The older coach milestone cannot be taken back while a newer one is in force.
    const older = await post(s.admin, '/lop/moc/go', {
      mocId: Number(coachRows[0].id),
      apDung: true,
    });
    expect(older.status).toBe(400);
    expect(await older.text()).toContain('EDU_MILESTONE_NOT_NEWEST');

    // Taking back the newest: a preview first, then the class and its empty sessions go back; the marked one stays.
    const undoPreview = await json(
      await post(s.admin, '/lop/moc/go', {
        mocId: Number(coachRows[1].id),
        apDung: false,
      }),
    );
    expect(undoPreview.data).toMatchObject({ sua: 1 });
    expect(await s.classCoach()).toBe(s.hlvA.id);
    expect(
      (
        await post(s.admin, '/lop/moc/go', {
          mocId: Number(coachRows[1].id),
          apDung: true,
        })
      ).status,
    ).toBe(200);
    expect(await s.classCoach()).toBe(s.hlvB.id);
    expect(await s.sessions()).toEqual([
      '2027-01-04 17:30 A da_diem_danh',
      '2027-01-11 18:00 B du_kien',
    ]);
    const undone = (await s.milestones()).find(
      (row) => Number(row.id) === Number(coachRows[1].id),
    );
    expect(undone).toMatchObject({ trangThai: 'da_go' });
    expect(undone.nguoiGoId).toBeTruthy();
    // Twice is refused; the first one is now the newest and goes back too.
    const twice = await post(s.admin, '/lop/moc/go', {
      mocId: Number(coachRows[1].id),
      apDung: true,
    });
    expect(await twice.text()).toContain('EDU_MILESTONE_ALREADY_UNDONE');
    expect(
      (
        await post(s.admin, '/lop/moc/go', {
          mocId: Number(coachRows[0].id),
          apDung: true,
        })
      ).status,
    ).toBe(200);
    expect(await s.classCoach()).toBe(s.hlvA.id);

    // The timetable goes back as well, on the sessions still empty only.
    const lich = (await s.milestones()).find((row) => row.loai === 'lich');
    expect(
      (
        await post(s.admin, '/lop/moc/go', {
          mocId: Number(lich.id),
          apDung: true,
        })
      ).status,
    ).toBe(200);
    expect(await s.slots()).toEqual(['2 17:30-19:00']);
    expect(await s.sessions()).toEqual([
      '2027-01-04 17:30 A da_diem_danh',
      '2027-01-11 17:30 A du_kien',
    ]);
    // The log keeps every change, taken back or not.
    expect(await s.milestones()).toHaveLength(3);

    const list = await json(
      await post(s.admin, '/lop/moc/danhSach', { lopId: s.ids.lopA }),
    );
    expect(list.data.moc).toHaveLength(3);
    expect(list.data.moiNhat).toEqual({ hlv: null, lich: null });
    expect(list.data.ten[s.hlvA.id]).toBeTruthy();
  },
);

test(
  'the coach and timetable of a class are not changed around the log, but a new class is still set up',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    const withKey = (path: string, body: unknown) =>
      s.admin.fetch(path, {
        method: 'POST',
        headers: {
          ...jsonHeaders(),
          'idempotency-key': `${Date.now()}.${crypto.randomUUID()}`,
        },
        body: JSON.stringify(body),
      });
    const direct = await withKey('/lop/updateOne', {
      filter: { id: s.ids.lopA },
      values: { hlvId: s.hlvB.id },
    });
    expect(direct.status).toBe(400);
    expect(await direct.text()).toContain('EDU_USE_CLASS_MILESTONE');
    // The other fields of a class are still edited as before.
    expect(
      (
        await withKey('/lop/updateOne', {
          filter: { id: s.ids.lopA },
          values: { ten: 'Lớp Mẫu A1 mới' },
        })
      ).status,
    ).toBe(200);
    expect(await s.classCoach()).toBe(s.hlvA.id);

    // A timetable row is neither edited nor removed through the record API any more.
    const slot = await s.q
      .selectFrom('eduLopLich')
      .select('id')
      .where('lopId', '=', s.ids.lopA)
      .executeTakeFirstOrThrow();
    for (const [path, body] of [
      [
        '/lopLich/updateOne',
        { filter: { id: Number(slot.id) }, values: { gioBatDau: '08:00' } },
      ],
      ['/lopLich/deleteOne', { filter: { id: Number(slot.id) } }],
    ] as const)
      expect((await withKey(path, body)).status).toBe(404);
    expect(await s.slots()).toEqual(['2 17:30-19:00']);

    // A class being set up (no session yet) takes its timetable rows; one with a session does not.
    const created = await withKey('/lop/createOne', {
      values: {
        ma: 'L-MOI',
        ten: 'Lớp Mẫu Mới',
        coSoId: s.ids.coSoA,
        hlvId: s.hlvB.id,
        levelKey: 'tot',
        levelOrder: 1,
      },
    });
    expect(created.status).toBe(200);
    const newId = Number(
      (
        await s.q
          .selectFrom('eduLop')
          .select('id')
          .where('ma', '=', 'L-MOI')
          .executeTakeFirstOrThrow()
      ).id,
    );
    const firstSlot = await withKey('/lopLich/createOne', {
      values: { lopId: newId, thu: 3, gioBatDau: '17:30', gioKetThuc: '19:00' },
    });
    expect(firstSlot.status).toBe(200);
    await s.q
      .insertInto('eduBuoiHoc')
      .values({
        lopId: newId,
        ngay: '2027-01-05',
        gioBatDau: '17:30',
        gioKetThuc: '19:00',
        hlvId: s.hlvB.id,
        trangThai: 'du_kien',
      })
      .execute();
    const later = await withKey('/lopLich/createOne', {
      values: { lopId: newId, thu: 5, gioBatDau: '17:30', gioKetThuc: '19:00' },
    });
    expect(later.status).toBe(400);
    expect(await later.text()).toContain('EDU_USE_CLASS_MILESTONE');
    expect(await s.milestones()).toHaveLength(0);
  },
);

test(
  'only who manages the class changes it, and a milestone of another branch is not found',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    const today = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 2 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    // A coach of the class reads its log but does not change it.
    expect(
      (await post(s.hlvA.session, '/lop/moc/danhSach', { lopId: s.ids.lopA }))
        .status,
    ).toBe(200);
    expect(
      (await coachChange(s, tomorrow, s.hlvB.id, true, s.hlvA.session)).status,
    ).toBe(403);
    // The manager of branch A changes a class of branch A, not one of branch B.
    expect(
      (await coachChange(s, tomorrow, s.hlvB.id, true, s.managerA.session))
        .status,
    ).toBe(200);
    const other = await post(s.managerA.session, '/lop/moc/tao', {
      lopId: s.ids.lopB,
      loai: 'hlv',
      ngayApDung: tomorrow,
      hlvId: s.hlvA.id,
      apDung: true,
    });
    expect(other.status).toBe(404);
    const [row] = await s.milestones();
    // A manager without the branch neither sees nor takes back its milestone.
    expect(
      (
        await post(s.managerB.session, '/lop/moc/go', {
          mocId: Number(row.id),
          apDung: true,
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await post(s.managerB.session, '/lop/moc/danhSach', {
          lopId: s.ids.lopA,
        })
      ).status,
    ).toBe(404);
    // A timetable that is not a timetable is refused.
    for (const lich of [
      [{ thu: 9, gioBatDau: '17:30', gioKetThuc: '19:00' }],
      [{ thu: 2, gioBatDau: '19:00', gioKetThuc: '17:30' }],
      [
        { thu: 2, gioBatDau: '17:30', gioKetThuc: '19:00' },
        { thu: 2, gioBatDau: '17:30', gioKetThuc: '19:30' },
      ],
    ])
      expect(
        (
          await post(s.admin, '/lop/moc/tao', {
            lopId: s.ids.lopA,
            loai: 'lich',
            ngayApDung: today,
            lich,
            apDung: true,
          })
        ).status,
      ).toBe(400);
  },
);

test(
  'a slot a student still takes as an extra lesson is not removed by a timetable change',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2027-01-02T03:00:00Z'),
    });
    const s = await setup(testApp, connection);
    const slot = await s.q
      .selectFrom('eduLopLich')
      .select('id')
      .where('lopId', '=', s.ids.lopA)
      .executeTakeFirstOrThrow();
    await s.q
      .insertInto('eduCaThem')
      .values({
        hocVienId: s.ids.hocVienB,
        lopId: s.ids.lopA,
        lopLichId: Number(slot.id),
        tuNgay: '2027-01-02',
        nguoiGhiId: 'u1',
        createdAt: new Date(),
      })
      .execute();
    // Another weekday instead of Monday would remove the slot the extra lesson uses.
    const moved = await post(s.admin, '/lop/moc/tao', {
      lopId: s.ids.lopA,
      loai: 'lich',
      ngayApDung: '2027-01-02',
      lich: [{ thu: 4, gioBatDau: '17:30', gioKetThuc: '19:00' }],
      apDung: true,
    });
    expect(moved.status).toBe(400);
    expect(await moved.text()).toContain('EDU_SLOT_HAS_EXTRA_LESSON');
    // A new time on the same weekday keeps the slot, so the extra lesson follows it.
    expect(
      (
        await post(s.admin, '/lop/moc/tao', {
          lopId: s.ids.lopA,
          loai: 'lich',
          ngayApDung: '2027-01-02',
          lich: [{ thu: 2, gioBatDau: '18:00', gioKetThuc: '19:30' }],
          apDung: true,
        })
      ).status,
    ).toBe(200);
    const kept = await s.q
      .selectFrom('eduLopLich')
      .select(['id', 'gioBatDau'])
      .where('lopId', '=', s.ids.lopA)
      .execute();
    expect(kept).toEqual([{ id: slot.id, gioBatDau: '18:00' }]);
  },
);

test(
  'changing the main coach from a day never moves the pay of a closed month',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2027-02-03T03:00:00Z'),
    });
    const s = await setup(testApp, connection);
    await s.q
      .insertInto('eduHoSoGv')
      .values([
        {
          userId: s.hlvA.id,
          tenVietTat: 'HLV A',
          viTri: 'HLV',
          tinhTrang: 'dang_lam',
          thuLaoMotBuoi: 150_000,
        },
        {
          userId: s.hlvB.id,
          tenVietTat: 'HLV B',
          viTri: 'HLV',
          tinhTrang: 'dang_lam',
          thuLaoMotBuoi: 200_000,
        },
      ])
      .execute();
    // Two January lessons taught by the class's coach, with their register taken.
    for (const [ngay, hlvId] of [
      ['2027-01-05', s.hlvA.id],
      ['2027-01-12', s.hlvA.id],
    ] as const) {
      await s.q
        .insertInto('eduBuoiHoc')
        .values({
          lopId: s.ids.lopA,
          ngay,
          gioBatDau: '17:30',
          gioKetThuc: '19:00',
          hlvId,
          trangThai: 'da_diem_danh',
        })
        .execute();
      const row = await s.q
        .selectFrom('eduBuoiHoc')
        .select('id')
        .where('ngay', '=', ngay)
        .executeTakeFirstOrThrow();
      await s.q
        .insertInto('eduDiemDanh')
        .values({
          buoiHocId: Number(row.id),
          hocVienId: s.ids.hocVienA,
          trangThai: 'co_mat',
        })
        .execute();
    }
    const withKey = (path: string, body: unknown) =>
      s.admin.fetch(path, {
        method: 'POST',
        headers: {
          ...jsonHeaders(),
          'idempotency-key': `${Date.now()}.${crypto.randomUUID()}`,
        },
        body: JSON.stringify(body),
      });
    const closed = await withKey('/kyLuong/khoa', { thang: '2027-01' });
    expect(closed.status).toBe(200);
    const pay = async () => {
      const data = (
        await json(await post(s.admin, '/kyLuong/xem', { thang: '2027-01' }))
      ).data;
      return JSON.stringify(data);
    };
    const frozen = async () =>
      JSON.stringify(
        await s.q
          .selectFrom('eduChamCong')
          .selectAll()
          .orderBy('id', 'asc')
          .execute(),
      );
    const payBefore = await pay();
    const linesBefore = await frozen();
    expect(JSON.parse(payBefore).daKhoa).toBe(true);
    expect(JSON.parse(payBefore).tong).toBe(300_000);

    // The coach changes from today, then the change is taken back: January moves in neither case.
    expect((await coachChange(s, '2027-02-03', s.hlvB.id)).status).toBe(200);
    expect(await pay()).toBe(payBefore);
    expect(await frozen()).toBe(linesBefore);
    const [row] = await s.milestones();
    expect(
      (
        await post(s.admin, '/lop/moc/go', {
          mocId: Number(row.id),
          apDung: true,
        })
      ).status,
    ).toBe(200);
    expect(await pay()).toBe(payBefore);
    expect(await frozen()).toBe(linesBefore);
  },
);

test(
  'a timetable change dated far ahead leaves the sessions created for the days before it on the old timetable',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2027-01-02T03:00:00Z'),
    });
    const s = await setup(testApp, connection);
    const monday = weekdayOf('2027-01-04');
    const wednesday = weekdayOf('2027-01-06');
    // From Monday 1 March 2027: Monday moves to 18:00 and a Wednesday lesson is added.
    const change = await post(s.admin, '/lop/moc/tao', {
      lopId: s.ids.lopA,
      loai: 'lich',
      ngayApDung: '2027-03-01',
      lich: [
        { thu: monday, gioBatDau: '18:00', gioKetThuc: '19:30' },
        { thu: wednesday, gioBatDau: '17:00', gioKetThuc: '18:30' },
      ],
      apDung: true,
    });
    expect(change.status).toBe(200);
    expect(await s.slots()).toEqual(
      expect.arrayContaining([
        `${monday} 18:00-19:30`,
        `${wednesday} 17:00-18:30`,
      ]),
    );
    expect(await s.sessions()).toEqual([]);

    // The night job, across the day of the change.
    await s.q
      .updateTable('eduCoSo')
      .set({ tuTaoBuoiTuNgay: '2027-01-02' })
      .where('id', '=', s.ids.coSoA)
      .execute();
    await createUpcomingSessions(s.database, '2027-02-20');
    expect(await s.sessions()).toEqual([
      '2027-02-22 17:30 A du_kien',
      '2027-03-01 18:00 A du_kien',
      '2027-03-03 17:00 A du_kien',
    ]);
    // The lesson of the old Monday points at the Monday row, which the change moved to the new times.
    const mondayRow = await s.q
      .selectFrom('eduLopLich')
      .select('id')
      .where('lopId', '=', s.ids.lopA)
      .where('thu', '=', monday)
      .executeTakeFirstOrThrow();
    const oldLesson = await s.q
      .selectFrom('eduBuoiHoc')
      .select('lopLichId')
      .where('lopId', '=', s.ids.lopA)
      .where('ngay', '=', '2027-02-22')
      .executeTakeFirstOrThrow();
    expect(Number(oldLesson.lopLichId)).toBe(Number(mondayRow.id));

    // The button (`/buoiHoc/taoTheoLich`), before and after the day.
    for (const [tuNgay, denNgay] of [
      ['2027-02-08', '2027-02-14'],
      ['2027-03-08', '2027-03-14'],
    ] as const)
      expect(
        (
          await post(s.admin, '/buoiHoc/taoTheoLich', {
            lopId: s.ids.lopA,
            tuNgay,
            denNgay,
          })
        ).status,
      ).toBe(201);
    expect(await s.sessions()).toEqual([
      '2027-02-08 17:30 A du_kien',
      '2027-02-22 17:30 A du_kien',
      '2027-03-01 18:00 A du_kien',
      '2027-03-03 17:00 A du_kien',
      '2027-03-08 18:00 A du_kien',
      '2027-03-10 17:00 A du_kien',
    ]);
  },
);

test(
  'MCP never writes a timetable row, so a class with sessions only changes its timetable through a milestone',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    await s.q
      .insertInto('eduBuoiHoc')
      .values({
        lopId: s.ids.lopA,
        ngay: '2027-01-04',
        gioBatDau: '17:30',
        gioKetThuc: '19:00',
        hlvId: s.hlvA.id,
        trangThai: 'du_kien',
      })
      .execute();
    const opened = await s.admin.fetch('/mcpServer/configuration', {
      method: 'PUT',
      headers: jsonHeaders(),
      body: JSON.stringify({
        readOnly: false,
        allowCreate: true,
        allowUpdate: true,
        allowDelete: true,
        allowApiCall: true,
      }),
    });
    expect(opened.status).toBe(200);
    const values = {
      lopId: s.ids.lopA,
      thu: 5,
      gioBatDau: '17:30',
      gioKetThuc: '19:00',
    };
    for (const [name, args] of [
      ['nb_create_record', { collection: 'eduLopLich', values }],
      [
        'nb_update_record',
        { collection: 'eduLopLich', id: 1, values: { gioBatDau: '08:00' } },
      ],
      ['nb_delete_record', { collection: 'eduLopLich', id: 1 }],
    ] as const)
      expect({ name, code: (await mcpTool(s.admin, name, args)).code }).toEqual(
        { name, code: 'COLLECTION_BLOCKED' },
      );
    // `nb_call_api` reaches `/api/lopLich/createOne`, whose own refusal for a class with sessions is tested above.
    expect(await s.slots()).toEqual(['2 17:30-19:00']);
  },
);

/** One MCP `tools/call` as the signed-in person; the tool's own JSON answer. */
async function mcpTool(
  session: Awaited<ReturnType<typeof adminSession>>,
  name: string,
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const response = await session.fetch('/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      origin: 'http://localhost',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args },
    }),
  });
  expect(response.status).toBe(200);
  const body = JSON.parse(await response.text()) as {
    result?: { content?: { text: string }[] };
  };
  return JSON.parse(body.result?.content?.[0]?.text ?? '{}') as Record<
    string,
    unknown
  >;
}

describe('the timetable of a class on a day', () => {
  const slot = (thu: number, gioBatDau: string, gioKetThuc: string) => ({
    thu,
    gioBatDau,
    gioKetThuc,
  });
  const milestone = (
    id: number,
    ngayApDung: string,
    lichTruoc: ReturnType<typeof slot>[],
    lichSau: ReturnType<typeof slot>[],
    trangThai = 'hieu_luc',
  ): Milestone => ({
    id,
    lopId: 1,
    loai: 'lich',
    ngayApDung,
    hlvTruoc: null,
    hlvSau: null,
    lichTruoc,
    lichSau,
    trangThai,
    nguoiTaoId: 'u1',
    createdAt: '2027-01-01T00:00:00.000Z',
    nguoiGoId: null,
    goLuc: null,
  });
  const a = [slot(2, '17:30', '19:00')];
  const b = [slot(2, '18:00', '19:30')];
  const c = [slot(4, '17:00', '18:30')];

  it('is the timetable of the class when there is no milestone', () => {
    expect(slotsOnDay([], c, '2026-05-01')).toEqual(c);
  });

  it('is the timetable before each change on the days before it', () => {
    const log = [
      milestone(1, '2027-01-10', a, b),
      milestone(2, '2027-03-01', b, c),
    ];
    expect(slotsOnDay(log, c, '2027-01-09')).toEqual(a);
    expect(slotsOnDay(log, c, '2027-01-10')).toEqual(b);
    expect(slotsOnDay(log, c, '2027-02-28')).toEqual(b);
    expect(slotsOnDay(log, c, '2027-03-01')).toEqual(c);
  });

  it('ignores a milestone that was taken back', () => {
    const log = [milestone(1, '2027-03-01', a, b, 'da_go')];
    expect(slotsOnDay(log, a, '2027-01-01')).toEqual(a);
  });
});

describe('the coach of a class on a day', () => {
  const milestone = (
    id: number,
    ngayApDung: string,
    hlvTruoc: string | null,
    hlvSau: string | null,
    trangThai = 'hieu_luc',
  ): Milestone => ({
    id,
    lopId: 1,
    loai: 'hlv',
    ngayApDung,
    hlvTruoc,
    hlvSau,
    lichTruoc: [],
    lichSau: [],
    trangThai,
    nguoiTaoId: 'u1',
    createdAt: '2027-01-01T00:00:00.000Z',
    nguoiGoId: null,
    goLuc: null,
  });

  it('is the class coach when there is no milestone', () => {
    expect(coachOnDay([], 'c', '2026-05-01')).toBe('c');
  });

  it('is the coach before a change on the days before it, and the class coach from it on', () => {
    const log = [
      milestone(1, '2027-01-10', 'a', 'b'),
      milestone(2, '2027-02-10', 'b', 'c'),
    ];
    expect(coachOnDay(log, 'c', '2027-01-09')).toBe('a');
    expect(coachOnDay(log, 'c', '2027-01-10')).toBe('b');
    expect(coachOnDay(log, 'c', '2027-02-09')).toBe('b');
    expect(coachOnDay(log, 'c', '2027-02-10')).toBe('c');
    // A change made outside the log after the newest milestone (the Lark import) wins from that milestone on.
    expect(coachOnDay(log, 'd', '2027-03-01')).toBe('d');
  });

  it('ignores a milestone that was taken back', () => {
    const log = [
      milestone(1, '2027-01-10', 'a', 'b'),
      milestone(2, '2027-02-10', 'b', 'c', 'da_go'),
    ];
    expect(coachOnDay(log, 'b', '2027-02-20')).toBe('b');
    expect(coachOnDay(log, 'b', '2027-01-01')).toBe('a');
  });
});
