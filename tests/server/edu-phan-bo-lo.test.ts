import { expect } from 'vitest';

import { loadAllocations } from '../../server/edu/phan-bo-doc.js';
import {
  adminSession,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// D1-04a: the allocation of many students from one read gives, for every student, exactly what reading that student on
// their own gives, and nobody's rows leak into another student's allocation. `/goiHoc/chiTiet` and `/hocVien/hoSo360`
// read through the one-student case of the same function; their regression tests (`edu-goi-hoc-chi-tiet`,
// `edu-ho-so`) stay green.

const STUDENTS = 40;
const CLASSES = 4;
const WEEKS = 6;

test('the batch allocation equals the allocation of each student on their own', async ({
  testApp,
  connection,
  database,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'lo-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'lo-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'lo-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = connection.query;
  const idOf = async (table: string, ma: string) =>
    Number(
      (
        await q
          .selectFrom(table)
          .select('id')
          .where('ma', '=', ma)
          .executeTakeFirstOrThrow()
      ).id,
    );

  const classes: number[] = [ids.lopA];
  for (let i = 1; i < CLASSES; i += 1) {
    await q
      .insertInto('eduLop')
      .values({
        ma: `L-LO${i}`,
        ten: `Lớp lô ${i}`,
        coSoId: ids.coSoA,
        hlvId: hlvA.id,
        levelKey: 'tot',
        levelOrder: 1,
      })
      .execute();
    classes.push(await idOf('eduLop', `L-LO${i}`));
  }
  const students: number[] = [];
  for (let i = 0; i < STUDENTS; i += 1) {
    await q
      .insertInto('eduHocVien')
      .values({
        ma: `HV-LO${i}`,
        hoTen: `Học viên lô ${i}`,
        namSinh: 2016,
        coSoId: ids.coSoA,
        lopId: classes[i % CLASSES],
        levelKey: 'tot',
        levelOrder: 1,
      })
      .execute();
    students.push(await idOf('eduHocVien', `HV-LO${i}`));
  }
  const sessionOf = new Map<string, number>();
  for (const lopId of classes)
    for (let week = 0; week < WEEKS; week += 1) {
      const ngay = `2026-10-${String(1 + week * 4).padStart(2, '0')}`;
      await q
        .insertInto('eduBuoiHoc')
        .values({
          lopId,
          ngay,
          gioBatDau: '18:00',
          gioKetThuc: '19:30',
          trangThai: 'da_diem_danh',
        })
        .execute();
      const row = await q
        .selectFrom('eduBuoiHoc')
        .select('id')
        .where('lopId', '=', lopId)
        .where('ngay', '=', ngay)
        .executeTakeFirstOrThrow();
      sessionOf.set(`${lopId}:${week}`, Number(row.id));
    }

  const attendedOf = (index: number) => (index === 0 ? 0 : 1 + (index % WEEKS));
  const cancelledTwo = (index: number) => index % 7 === 0;
  for (const [index, hocVienId] of students.entries()) {
    // Student 0 has nothing at all; the others buy 2 sessions then 10 (the 2 is cancelled for every seventh).
    if (index === 0) continue;
    for (const [soBuoi, ngayMua] of [
      [2, '2026-09-01'],
      [10, '2026-10-30'],
    ] as const)
      await q
        .insertInto('eduGoiHoc')
        .values({
          hocVienId,
          soBuoi,
          donGia: 100000,
          thanhTien: soBuoi * 100000,
          ngayMua,
          trangThai:
            soBuoi === 2 && cancelledTwo(index) ? 'da_huy' : 'hieu_luc',
          nguoiTaoId: 'seed',
        })
        .execute();
    for (let week = 0; week < attendedOf(index); week += 1) {
      const buoiHocId = sessionOf.get(
        `${classes[index % CLASSES]}:${week}`,
      ) as number;
      await q
        .insertInto('eduDiemDanh')
        .values({ buoiHocId, hocVienId, trangThai: 'co_mat', soBuoiDaTru: 1 })
        .execute();
      const mark = await q
        .selectFrom('eduDiemDanh')
        .select('id')
        .where('buoiHocId', '=', buoiHocId)
        .where('hocVienId', '=', hocVienId)
        .executeTakeFirstOrThrow();
      await q
        .insertInto('eduSoDuNhatKy')
        .values({
          hocVienId,
          thayDoi: -1,
          soDuSau: 0,
          lyDo: 'diem_danh',
          diemDanhId: Number(mark.id),
          createdAt: new Date().toISOString(),
        })
        .execute();
    }
  }

  const batch = await loadAllocations(database, students, { kind: 'checked' });
  expect(batch.size).toBe(STUDENTS);
  for (const [index, hocVienId] of students.entries()) {
    const mine = batch.get(hocVienId)!;
    // On its own: the same answer, so no row of another student reached this one.
    const alone = (
      await loadAllocations(database, [hocVienId], { kind: 'checked' })
    ).get(hocVienId)!;
    expect(mine.result).toEqual(alone.result);
    expect([...mine.sessions.keys()].sort()).toEqual(
      [...alone.sessions.keys()].sort(),
    );
    expect(mine.packages.map((p) => p.id)).toEqual(
      alone.packages.map((p) => p.id),
    );
    if (index === 0) {
      expect(mine.result.cacGoi).toEqual([]);
      continue;
    }
    // First in, first out by hand: the 2 first (unless cancelled), the rest in the 10; nothing beyond the balance.
    const attended = attendedOf(index);
    const inTwo = cancelledTwo(index) ? 0 : Math.min(2, attended);
    expect(mine.result.cacGoi.map((p) => [p.soBuoi, p.daDung]).sort()).toEqual(
      [
        [2, inTwo],
        [10, attended - inTwo],
      ].sort(),
    );
    expect(mine.result.vuotSoDu).toEqual([]);
    expect(mine.sessions.size).toBe(attended);
    for (const info of mine.sessions.values())
      expect(info.lopId).toBe(classes[index % CLASSES]);
  }
});

test('an empty list gives nothing and an unknown student an empty entry, never an error', async ({
  database,
}) => {
  expect((await loadAllocations(database, [], { kind: 'checked' })).size).toBe(
    0,
  );
  const unknown = await loadAllocations(database, [987654, 987654], {
    kind: 'checked',
  });
  expect(unknown.size).toBe(1);
  expect(unknown.get(987654)?.result.cacGoi).toEqual([]);
  expect(unknown.get(987654)?.result.vuotSoDu).toEqual([]);
});

test('more students than one batch is refused', async ({ database }) => {
  await expect(
    loadAllocations(
      database,
      Array.from({ length: 20_001 }, (_, i) => i + 1),
      { kind: 'checked' },
    ),
  ).rejects.toThrow(/At most 20000/);
});
