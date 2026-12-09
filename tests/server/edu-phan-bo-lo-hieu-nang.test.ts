import { expect } from 'vitest';

import { loadAllocations } from '../../server/edu/phan-bo-doc.js';
import {
  adminSession,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// D1-04a: 2.000 students, 20 classes, one year of weekly sessions (45): 90.000 attendance rows and as many ledger rows,
// read in one batch. The limit is the one the performance test of the knowledge system uses.

test('a whole club for a year is allocated in one batch within the limit', async ({
  testApp,
  connection,
  database,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'hn-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'hn-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'hn-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = connection.query;
  const insertAll = async (table: string, rows: object[], size = 400) => {
    for (let i = 0; i < rows.length; i += size)
      await q
        .insertInto(table)
        .values(rows.slice(i, i + size))
        .execute();
  };
  const idsOf = async (table: string, prefix: string) =>
    (
      await q
        .selectFrom(table)
        .select('id')
        .where('ma', 'like', `${prefix}%`)
        .orderBy('id')
        .execute()
    ).map((row) => Number(row.id));

  await insertAll(
    'eduLop',
    Array.from({ length: 20 }, (_, i) => ({
      ma: `P-L${i}`,
      ten: `Lớp hiệu năng ${i}`,
      coSoId: ids.coSoA,
      hlvId: hlvA.id,
      levelKey: 'tot',
      levelOrder: 1,
    })),
  );
  const classes = await idsOf('eduLop', 'P-L');
  await insertAll(
    'eduHocVien',
    Array.from({ length: 2000 }, (_, i) => ({
      ma: `P-HV${i}`,
      hoTen: `Học viên hiệu năng ${i}`,
      namSinh: 2016,
      levelKey: 'tot',
      levelOrder: 1,
      lopId: classes[i % 20],
      coSoId: ids.coSoA,
    })),
  );
  const students = await idsOf('eduHocVien', 'P-HV');
  const days = Array.from({ length: 45 }, (_, w) =>
    new Date(Date.UTC(2026, 0, 5 + w * 7)).toISOString().slice(0, 10),
  );
  await insertAll(
    'eduBuoiHoc',
    classes.flatMap((lopId) =>
      days.map((ngay) => ({
        lopId,
        ngay,
        gioBatDau: '18:00',
        gioKetThuc: '19:30',
        trangThai: 'da_diem_danh',
      })),
    ),
  );
  const sessionRows = await q
    .selectFrom('eduBuoiHoc')
    .select(['id', 'lopId'])
    .where('lopId', 'in', classes)
    .orderBy('id')
    .execute();
  const sessionsOfClass = new Map<number, number[]>();
  for (const row of sessionRows)
    sessionsOfClass.set(Number(row.lopId), [
      ...(sessionsOfClass.get(Number(row.lopId)) ?? []),
      Number(row.id),
    ]);
  await insertAll(
    'eduGoiHoc',
    students.flatMap((hocVienId) =>
      (
        [
          ['2026-01-01', 20],
          ['2026-06-01', 40],
        ] as const
      ).map(([ngayMua, soBuoi]) => ({
        hocVienId,
        soBuoi,
        donGia: 100000,
        thanhTien: soBuoi * 100000,
        ngayMua,
        nguoiTaoId: 'seed',
      })),
    ),
  );
  await insertAll(
    'eduDiemDanh',
    students.flatMap((hocVienId, i) =>
      (sessionsOfClass.get(classes[i % 20]) ?? []).map((buoiHocId) => ({
        buoiHocId,
        hocVienId,
        trangThai: 'co_mat',
        soBuoiDaTru: 1,
      })),
    ),
    400,
  );
  const marks: { id: unknown; hocVienId: unknown }[] = [];
  for (let i = 0; i < students.length; i += 200)
    marks.push(
      ...(await q
        .selectFrom('eduDiemDanh')
        .select(['id', 'hocVienId'])
        .where('hocVienId', 'in', students.slice(i, i + 200))
        .execute()),
    );
  expect(marks.length).toBe(2000 * 45);
  await insertAll(
    'eduSoDuNhatKy',
    marks.map((mark) => ({
      hocVienId: Number(mark.hocVienId),
      thayDoi: -1,
      soDuSau: 0,
      lyDo: 'diem_danh',
      diemDanhId: Number(mark.id),
      createdAt: '2026-12-01T03:00:00.000Z',
    })),
    400,
  );

  const start = performance.now();
  const all = await loadAllocations(database, students, { kind: 'checked' });
  const ms = Math.round(performance.now() - start);
  expect(all.size).toBe(2000);
  // 45 sessions against 20 + 40 sessions bought: all inside the packages, 20 in the first and 25 in the second.
  const one = all.get(students[0])!;
  expect(one.result.cacGoi.map((p) => p.daDung)).toEqual([20, 25]);
  expect(one.result.vuotSoDu).toEqual([]);
  expect(ms).toBeLessThan(20_000);
}, 600_000);
