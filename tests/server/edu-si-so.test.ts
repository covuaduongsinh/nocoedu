import { expect } from 'vitest';

import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

/**
 * How full a class is (V-21): studying students only, extra shifts included, and a full class still takes students.
 * Made-up names only.
 */
test('counts studying and extra-shift students, and a full class only warns', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const managerA = await userWithRole(
    testApp,
    admin,
    'ss-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, { managerA: managerA.id });
  const q = (connection as any).query;
  await q
    .updateTable('eduHocVien')
    .set({ trangThai: 'da_nghi' })
    .allowAllRows()
    .execute();
  const student = async (ma: string, over: Record<string, unknown> = {}) => {
    await q
      .insertInto('eduHocVien')
      .values({
        ma,
        hoTen: `Học viên ${ma}`,
        namSinh: 2016,
        levelKey: 'tot',
        levelOrder: 1,
        coSoId: ids.coSoA,
        lopId: ids.lopA,
        trangThai: 'dang_hoc',
        ...over,
      })
      .execute();
    const row = await q
      .selectFrom('eduHocVien')
      .select('id')
      .where('ma', '=', ma)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  const own = await student('SS-1');
  await student('SS-2', { trangThai: 'hoc_thu' });
  await student('SS-3', { trangThai: 'tam_nghi' });
  const visitor = await student('SS-4', { lopId: null });
  const extra = async (hocVienId: number, denNgay: string | null) => {
    await q
      .insertInto('eduCaThem')
      .values({
        hocVienId,
        lopId: ids.lopA,
        lopLichId: 1,
        tuNgay: '2026-01-01',
        denNgay,
        nguoiGhiId: 'x',
        createdAt: new Date(),
      })
      .execute();
  };
  await extra(visitor, null);
  // Their own class and an extra shift of it: one student.
  await extra(own, null);

  // The branch manager sets the size, any time.
  const saved = await managerA.session.fetch('/lop/updateOne', {
    method: 'POST',
    headers: {
      ...jsonHeaders(),
      'idempotency-key': `${Date.now()}.${crypto.randomUUID()}`,
    },
    body: JSON.stringify({
      filter: { id: ids.lopA },
      values: { siSoToiDa: 2 },
    }),
  });
  expect(saved.status).toBe(200);

  const sizes = (
    (await (await post(managerA.session, '/lop/siSo', {})).json()) as {
      data: { rows: { lopId: number; dangHoc: number; toiDa: number }[] };
    }
  ).data.rows;
  expect(sizes.find((row) => row.lopId === ids.lopA)).toEqual({
    lopId: ids.lopA,
    dangHoc: 2,
    toiDa: 2,
  });
  // The other branch is not the manager's.
  expect(sizes.map((row) => row.lopId)).not.toContain(ids.lopB);

  // Full, and still takes one more.
  const waiting = await student('SS-5', {
    lopId: null,
    trangThai: 'cho_xep_lop',
  });
  const placed = await post(managerA.session, '/choXepLop/xepLop', {
    hocVienId: waiting,
    lopId: ids.lopA,
  });
  expect(placed.status).toBe(200);
});
