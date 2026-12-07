import { expect } from 'vitest';

import { IMPORT_COLUMNS, importStudents } from '../../server/edu/import-csv.js';
import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

async function setup(testApp: any, connection: any) {
  const admin = await adminSession(testApp);
  const roles = {
    manager: await userWithRole(testApp, admin, 'sau-ql', 'edu_quan_ly_co_so'),
    accountant: await userWithRole(testApp, admin, 'sau-kt', 'edu_ke_toan'),
    coach: await userWithRole(testApp, admin, 'sau-hlv', 'edu_hlv'),
    eduAdmin: await userWithRole(testApp, admin, 'sau-qt', 'edu_quan_tri'),
  };
  const ids = await seedSchool(connection, {
    hlvA: roles.coach.id,
    hlvB: roles.coach.id,
    managerA: roles.manager.id,
  });
  return { admin, ids, ...roles };
}

const statusOf = async (connection: any, hoTen: string) =>
  (
    await connection.query
      .selectFrom('eduHocVien')
      .select('trangThai')
      .where('hoTen', '=', hoTen)
      .executeTakeFirstOrThrow()
  ).trangThai;

const create = async (admin: any, values: Record<string, unknown>) => {
  const res = await post(admin, '/hocVien/taoMoi', {
    namSinh: 2016,
    ...values,
  });
  expect(res.status).toBe(201);
  return ((await res.json()) as { data: { id: number } }).data.id;
};

test('a student waiting for a class starts studying once a class is assigned', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const base = { coSoId: ids.coSoA, trangThai: 'cho_xep_lop' };

  await create(admin, { ...base, hoTen: 'Mẫu Không Lớp' });
  expect(await statusOf(connection, 'Mẫu Không Lớp')).toBe('cho_xep_lop');

  await create(admin, { ...base, hoTen: 'Mẫu Có Lớp', lopId: ids.lopA });
  expect(await statusOf(connection, 'Mẫu Có Lớp')).toBe('dang_hoc');

  const waiting = await create(admin, { ...base, hoTen: 'Mẫu Xếp Sau' });
  const moved = await post(admin, '/hocVien/chuyenLop', {
    id: waiting,
    lopId: ids.lopA,
  });
  expect(moved.status).toBe(200);
  expect(await statusOf(connection, 'Mẫu Xếp Sau')).toBe('dang_hoc');

  // Other statuses are a person's decision: a class move leaves them alone.
  for (const trangThai of ['hoc_thu', 'tam_nghi', 'da_nghi']) {
    const hoTen = `Mẫu ${trangThai}`;
    const id = await create(admin, {
      hoTen,
      coSoId: ids.coSoA,
      trangThai,
    });
    await post(admin, '/hocVien/chuyenLop', { id, lopId: ids.lopA });
    expect(await statusOf(connection, hoTen)).toBe(trangThai);
  }
});

const line = (hoTen: string, lopMa: string, trangThai: string, n: number) =>
  `${hoTen},2016,CS-A,${lopMa},tot,Phụ huynh Mẫu,090000010${n},,me,${trangThai}`;

const CSV = [
  IMPORT_COLUMNS.join(','),
  line('Nhập Chờ Có Lớp', 'L-A1', 'cho_xep_lop', 1),
  line('Nhập Chờ Không Lớp', '', 'cho_xep_lop', 2),
  line('Nhập Tạm Nghỉ', 'L-A1', 'tam_nghi', 3),
  line('Nhập Để Trống', 'L-A1', '', 4),
].join('\n');

const EXPECTED = {
  'Nhập Chờ Có Lớp': 'dang_hoc',
  'Nhập Chờ Không Lớp': 'cho_xep_lop',
  'Nhập Tạm Nghỉ': 'tam_nghi',
  'Nhập Để Trống': 'dang_hoc',
};

test('the command line CSV import keeps the status column', async ({
  testApp,
  connection,
  database,
}) => {
  await setup(testApp, connection);
  expect(IMPORT_COLUMNS.at(-1)).toBe('trangThai');
  const bad = await importStudents(database, CSV + 'x', {
    dryRun: true,
  });
  expect(bad.problems).toEqual([{ line: 5, code: 'BAD_STATUS' }]);

  const report = await importStudents(database, CSV, { dryRun: false });
  expect(report.written).toBe(4);
  for (const [hoTen, trangThai] of Object.entries(EXPECTED))
    expect([hoTen, await statusOf(connection, hoTen)]).toEqual([
      hoTen,
      trangThai,
    ]);
});

test('the web CSV import keeps the status column and the export writes it', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const preview = await post(admin, '/hocVien/nhapCsv/xemTruoc', { csv: CSV });
  expect(preview.status).toBe(200);
  const { data } = (await preview.json()) as { data: { hash?: string } };
  const confirmed = await post(admin, '/hocVien/nhapCsv/xacNhan', {
    csv: CSV,
    ...(data.hash ? { hash: data.hash } : {}),
  });
  expect(confirmed.status).toBe(200);
  for (const [hoTen, trangThai] of Object.entries(EXPECTED))
    expect([hoTen, await statusOf(connection, hoTen)]).toEqual([
      hoTen,
      trangThai,
    ]);

  const exported = await post(admin, '/hocVien/xuatCsv', { coSoId: ids.coSoA });
  const rows = (await exported.text()).trim().split('\r\n');
  expect(rows[0]?.endsWith(',trangThai')).toBe(true);
  expect(rows.find((row) => row.startsWith('Nhập Tạm Nghỉ'))).toMatch(
    /,tam_nghi$/u,
  );
});

const SETTINGS = JSON.stringify({
  table: 'edu.hocVien',
  config: {
    version: 1,
    columns: [{ id: 'hoTen', visible: true }],
    freezeFirst: true,
    sort: [],
    filters: [],
    density: 'compact',
    pageSize: 50,
  },
});

test('managers and accountants save table settings; coaches cannot', async ({
  testApp,
  connection,
}) => {
  const { manager, accountant, coach, eduAdmin } = await setup(
    testApp,
    connection,
  );
  const save = async (who: typeof coach) =>
    (
      await who.session.fetch('/tableViewSettings', {
        method: 'PUT',
        headers: jsonHeaders(),
        body: SETTINGS,
      })
    ).status;
  expect({
    manager: await save(manager),
    accountant: await save(accountant),
    eduAdmin: await save(eduAdmin),
    coach: await save(coach),
  }).toEqual({ manager: 200, accountant: 200, eduAdmin: 200, coach: 403 });
});
