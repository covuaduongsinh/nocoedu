import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// The status history of a student (D2-06). Every name is made up.

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'ls-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'ls-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'ls-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  return { admin, hlvA, managerA, ids };
}

const history = (
  connection: Parameters<typeof seedSchool>[0],
  hocVienId: number,
) =>
  connection.query
    .selectFrom('eduHocVienTrangThai')
    .selectAll()
    .where('hocVienId', '=', hocVienId)
    .orderBy('id', 'asc')
    .execute();

test('a pause or a stop needs a reason and leaves one line of history', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, ids } = await setup(testApp, connection);

  // No reason: refused, nothing written.
  const bare = await post(managerA.session, '/hocVien/doiTrangThai', {
    id: ids.hocVienA,
    trangThai: 'da_nghi',
  });
  expect(bare.status).toBe(400);
  expect(await bare.text()).toContain('EDU_REASON_REQUIRED');
  expect(await history(connection, ids.hocVienA)).toHaveLength(0);

  const stop = await post(managerA.session, '/hocVien/doiTrangThai', {
    id: ids.hocVienA,
    trangThai: 'da_nghi',
    lyDo: 'hoc_phi',
    ghiChu: 'Gia đình chuyển nhà.',
  });
  expect(stop.status).toBe(200);
  const rows = await history(connection, ids.hocVienA);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    tuTrangThai: 'dang_hoc',
    denTrangThai: 'da_nghi',
    lyDo: 'hoc_phi',
    nguon: 'giao_dien',
    nguoiThucHienId: managerA.id,
    coSoId: ids.coSoA,
  });
  const current = await connection.query
    .selectFrom('eduHocVien')
    .select('trangThai')
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(current.trangThai).toBe('da_nghi');

  // Coming back needs no reason and adds a second line; the same status again adds none.
  expect(
    (
      await post(admin, '/hocVien/doiTrangThai', {
        id: ids.hocVienA,
        trangThai: 'dang_hoc',
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await post(admin, '/hocVien/doiTrangThai', {
        id: ids.hocVienA,
        trangThai: 'dang_hoc',
      })
    ).status,
  ).toBe(200);
  expect(await history(connection, ids.hocVienA)).toHaveLength(2);

  // A branch manager does not reach a student of another branch.
  expect(
    (
      await post(managerA.session, '/hocVien/doiTrangThai', {
        id: ids.hocVienB,
        trangThai: 'tam_nghi',
        lyDo: 'khac',
      })
    ).status,
  ).toBe(404);
  expect(await history(connection, ids.hocVienB)).toHaveLength(0);
});

test('every way to change a status leaves exactly one line', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);

  // The cell of the students table: the reason travels with it, and a stale cell is refused.
  const noReason = await post(admin, '/hocVien/suaO', {
    id: ids.hocVienA,
    field: 'trangThai',
    value: 'tam_nghi',
    expected: 'dang_hoc',
  });
  expect(noReason.status).toBe(400);
  const stale = await post(admin, '/hocVien/suaO', {
    id: ids.hocVienA,
    field: 'trangThai',
    value: 'tam_nghi',
    expected: 'hoc_thu',
    lyDo: 'khac',
  });
  expect(stale.status).toBe(400);
  expect(await stale.text()).toContain('EDU_CELL_CHANGED');
  expect(
    (
      await post(admin, '/hocVien/suaO', {
        id: ids.hocVienA,
        field: 'trangThai',
        value: 'tam_nghi',
        expected: 'dang_hoc',
        lyDo: 'lich_hoc',
      })
    ).status,
  ).toBe(200);
  expect(await history(connection, ids.hocVienA)).toHaveLength(1);

  // The generic record update no longer changes a status, but still edits the other fields.
  const blocked = await post(admin, '/hocVien/updateOne', {
    filter: { id: ids.hocVienA },
    values: { trangThai: 'dang_hoc' },
  });
  expect(blocked.status).toBe(400);
  expect(
    (
      await post(admin, '/hocVien/updateOne', {
        filter: { id: ids.hocVienA },
        values: { ghiChuHlv: 'Ghi chú mẫu' },
      })
    ).status,
  ).toBe(200);
  expect(await history(connection, ids.hocVienA)).toHaveLength(1);

  // A waiting student given a class starts studying: one line, from the system.
  await connection.query
    .updateTable('eduHocVien')
    .set({ trangThai: 'cho_xep_lop', lopId: null })
    .where('id', '=', ids.hocVienB)
    .execute();
  expect(
    (
      await post(admin, '/hocVien/chuyenLop', {
        id: ids.hocVienB,
        lopId: ids.lopB,
      })
    ).status,
  ).toBe(200);
  const moved = await history(connection, ids.hocVienB);
  expect(moved).toHaveLength(1);
  expect(moved[0]).toMatchObject({
    tuTrangThai: 'cho_xep_lop',
    denTrangThai: 'dang_hoc',
    nguon: 'he_thong',
  });

  // A new student starts with one line: where they began.
  const created = await post(admin, '/hocVien/taoMoi', {
    hoTen: 'Học viên Mẫu Mới',
    namSinh: 2017,
    coSoId: ids.coSoA,
    lopId: ids.lopA,
  });
  expect(created.status).toBe(201);
  const newId = ((await created.json()) as { data: { id: number } }).data.id;
  const first = await history(connection, newId);
  expect(first).toHaveLength(1);
  expect(first[0]).toMatchObject({
    tuTrangThai: null,
    denTrangThai: 'dang_hoc',
  });
});

test('the history is read by the managers, not by a coach, and a branch manager sees their branch only', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, managerA, ids } = await setup(testApp, connection);
  await post(admin, '/hocVien/doiTrangThai', {
    id: ids.hocVienA,
    trangThai: 'tam_nghi',
    lyDo: 'khong_tien_bo',
  });
  await post(admin, '/hocVien/doiTrangThai', {
    id: ids.hocVienB,
    trangThai: 'tam_nghi',
    lyDo: 'khac',
  });

  expect(
    (
      await post(hlvA.session, '/hocVien/lichSuTrangThai', {
        hocVienId: ids.hocVienA,
      })
    ).status,
  ).toBe(403);
  const own = (await (
    await post(managerA.session, '/hocVien/lichSuTrangThai', {
      hocVienId: ids.hocVienA,
    })
  ).json()) as { data: { total: number; rows: { lyDo: string }[] } };
  expect(own.data.total).toBe(1);
  expect(own.data.rows[0]?.lyDo).toBe('khong_tien_bo');
  const other = (await (
    await post(managerA.session, '/hocVien/lichSuTrangThai', {
      hocVienId: ids.hocVienB,
    })
  ).json()) as { data: { total: number } };
  expect(other.data.total).toBe(0);
});
