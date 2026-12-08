import { expect } from 'vitest';

import {
  chayNhap,
  inBaoCao,
  parseImportOptions,
} from '../../server/edu/lark/nhap.js';
import { test } from '../helpers/edu.js';
import {
  buildFixture,
  fixtureSource,
  IDS,
  ms,
  withDealStudents,
  type FixtureTables,
} from '../helpers/lark-fixture.js';

// Every name, number and code here is made up (see the fixture).

const TABLES = [
  'eduSoDuNhatKy',
  'eduThanhToan',
  'eduDiemDanh',
  'eduBuoiHoc',
  'eduGoiHoc',
  'eduHocVienPhuHuynh',
  'eduHocVien',
  'eduPhuHuynh',
  'eduLopLich',
  'eduLop',
  'eduCoSo',
] as const;

async function reset(connection: any): Promise<void> {
  for (const table of [
    'eduNhapLarkNhatKy',
    'eduNhanXetThang',
    'eduSoDuNhatKy',
    'eduThanhToan',
    'eduGoiHoc',
    'eduDiemDanh',
    'eduBuoiHoc',
    'eduDongY',
    'eduHocVienPhuHuynh',
    'eduPhuHuynh',
    'eduHocVienChuyenNhom',
    'eduHocVienLenCap',
    'eduHocVien',
    'eduLopLich',
    'eduLopNhom',
    'eduLop',
    'eduCoSoQuanLy',
    'eduCoSo',
  ])
    await connection.query.deleteFrom(table).allowAllRows().execute();
}

async function snapshot(connection: any): Promise<string> {
  const out: Record<string, unknown> = {};
  for (const table of TABLES) {
    out[table] = await connection.query
      .selectFrom(table)
      .selectAll()
      .orderBy('id')
      .execute();
  }
  return JSON.stringify(out);
}

async function adminId(connection: any): Promise<string> {
  const row = await connection.query
    .selectFrom('user')
    .select('id')
    .executeTakeFirstOrThrow();
  return String(row.id);
}

const commit = (userId: string) => ({
  commit: true,
  userId,
  delayMs: 0,
  update: true,
});
const dry = { commit: false, userId: null, delayMs: 0, update: true };

const base = (): FixtureTables => withDealStudents(buildFixture());

const row = (tables: FixtureTables, table: keyof FixtureTables, id: string) => {
  const found = tables[table].find((r) => r.recordId === id);
  if (!found) throw new Error(`no fixture row ${id}`);
  return found.fields;
};

const one = (connection: any, table: string, externalId: string) =>
  connection.query
    .selectFrom(table)
    .selectAll()
    .where('externalId', '=', externalId)
    .executeTakeFirstOrThrow();

async function expectLedgerMatches(connection: any): Promise<void> {
  const students = await connection.query
    .selectFrom('eduHocVien')
    .select(['id', 'soBuoiConLai'])
    .execute();
  const ledger = await connection.query
    .selectFrom('eduSoDuNhatKy')
    .select(['hocVienId', 'thayDoi'])
    .execute();
  for (const student of students)
    expect(
      ledger
        .filter((l: any) => l.hocVienId === student.id)
        .reduce((sum: number, l: any) => sum + Number(l.thayDoi), 0),
    ).toBe(Number(student.soBuoiConLai));
}

/** What the school changes on Lark between two weekly runs. */
function changed(): FixtureTables {
  const tables = base();
  row(tables, 'hocVien', IDS.s1)['Học viên'] = 'Học Viên Mẫu Đổi';
  row(tables, 'hocVien', IDS.s1)['Tình trạng học'] = 'Tạm nghỉ';
  // A new opening balance written later: sessions up to that day are inside it.
  row(tables, 'hocVien', IDS.s1)['số buổi tồn update (vào ngày thống kê)'] = {
    type: 2,
    value: [10],
  };
  row(tables, 'hocVien', IDS.s1)['Ngày update gần nhất về HP'] =
    ms('2025-02-05');
  row(tables, 'contact', IDS.contactMe)['Số đt'] = '0900000002';
  row(tables, 'dealHp', 'recDealMau06b')['Số buổi nộp'] = 12;
  row(tables, 'nhanXet2025', 'recNhanXet2025s6a')['có mặt'] = '0';
  row(tables, 'nhanXet2025', 'recNhanXet2025s6c')['Nhận xét'] = 'Đã sửa';
  return tables;
}

test('--update is a flag of its own and changes nothing else of the options', () => {
  expect(parseImportOptions({ update: true })).toMatchObject({
    commit: false,
    update: true,
  });
  expect(parseImportOptions({}).update).toBeUndefined();
});

test('a second run with nothing changed on Lark changes nothing', async ({
  database,
  connection,
}) => {
  await reset(connection);
  const userId = await adminId(connection);
  await chayNhap(database, fixtureSource(base()), commit(userId));
  const before = await snapshot(connection);
  const report = await chayNhap(
    database,
    fixtureSource(base()),
    commit(userId),
  );
  expect(report.capNhat?.rows).toEqual([]);
  expect(report.capNhat?.balances).toEqual([]);
  expect(await snapshot(connection)).toBe(before);
});

test('rows changed on Lark are updated in place, the balance follows through the ledger, once', async ({
  database,
  connection,
}) => {
  await reset(connection);
  const userId = await adminId(connection);
  await chayNhap(database, fixtureSource(base()), commit(userId));
  const s1 = await one(connection, 'eduHocVien', IDS.s1);
  const s6 = await one(connection, 'eduHocVien', IDS.s6);
  expect([s1.soBuoiConLai, s6.soBuoiConLai]).toEqual([3, 13]);
  const before = await snapshot(connection);

  // The dry run says what would change and writes nothing.
  const preview = await chayNhap(database, fixtureSource(changed()), dry);
  expect(await snapshot(connection)).toBe(before);
  const fields = (table: string, id: string) =>
    preview.capNhat?.rows.find((r) => r.table === table && r.id === id)?.fields;
  expect(fields('hocVien', IDS.s1)).toEqual(['hoTen', 'trangThai']);
  expect(fields('phuHuynh', `lark:contact:${IDS.contactMe}`)).toEqual([
    'soDienThoai',
  ]);
  expect(fields('goiHoc', `lark:sodu:${IDS.s1}`)).toEqual([
    'soBuoi',
    'ngayMua',
  ]);
  expect(fields('goiHoc', 'lark:deal:recDealMau06b')).toEqual(['soBuoi']);
  expect(fields('diemDanh', 'recNhanXet2025s6a')).toEqual([
    'trangThai',
    'soBuoiDaTru',
  ]);
  expect(fields('diemDanh', 'recNhanXet2025s6c')).toEqual(['nhanXet']);
  expect(fields('diemDanh', 'recNhanXet2025b')).toEqual([
    'tinhVaoSoDu',
    'soBuoiDaTru',
  ]);
  const text = inBaoCao(preview).join('\n');
  expect(text).toContain('thêm mới | cập nhật | giữ nguyên | bỏ qua');
  expect(text).toContain('HV-20240101-001 | 3 → 9');
  expect(text).not.toMatch(/Mẫu Đổi|0900000002/u);

  await chayNhap(database, fixtureSource(changed()), commit(userId));
  const after1 = await one(connection, 'eduHocVien', IDS.s1);
  const after6 = await one(connection, 'eduHocVien', IDS.s6);
  expect(after1).toMatchObject({
    id: s1.id,
    ma: s1.ma,
    hoTen: 'Học Viên Mẫu Đổi',
    trangThai: 'tam_nghi',
    // 10 − the one session attended after 2025-02-05 (02-17; 02-10 was an absence).
    soBuoiConLai: 9,
  });
  // 4 more sessions paid, and one session turned into an absence.
  expect(after6.soBuoiConLai).toBe(18);
  await expectLedgerMatches(connection);

  const stable = await snapshot(connection);
  const again = await chayNhap(
    database,
    fixtureSource(changed()),
    commit(userId),
  );
  expect(again.capNhat?.rows).toEqual([]);
  expect(await snapshot(connection)).toBe(stable);
});

test('without --update a changed row is left as it was', async ({
  database,
  connection,
}) => {
  await reset(connection);
  const userId = await adminId(connection);
  await chayNhap(database, fixtureSource(base()), commit(userId));
  const before = await snapshot(connection);
  const report = await chayNhap(database, fixtureSource(changed()), {
    commit: true,
    userId,
    delayMs: 0,
  });
  expect(report.capNhat).toBeUndefined();
  const after = await one(connection, 'eduHocVien', IDS.s1);
  expect(after.soBuoiConLai).toBe(3);
  expect(await snapshot(connection)).toBe(before);
});

test('rows gone from Lark are only listed, and a re-created attendance row keeps its stored row', async ({
  database,
  connection,
}) => {
  await reset(connection);
  const userId = await adminId(connection);
  await chayNhap(database, fixtureSource(base()), commit(userId));
  const before = await snapshot(connection);
  const tables = base();
  tables.dealHp = tables.dealHp.filter((r) => r.recordId !== 'recDealMau06b');
  const gone = tables.nhanXet2025.find(
    (r) => r.recordId === 'recNhanXet2025s6c',
  );
  tables.nhanXet2025 = tables.nhanXet2025.map((r) =>
    r === gone ? { recordId: 'recNhanXetMoi', fields: r.fields } : r,
  );
  const report = await chayNhap(
    database,
    fixtureSource(tables),
    commit(userId),
  );
  expect(report.capNhat?.missing).toEqual([
    { table: 'goiHoc', ids: ['lark:deal:recDealMau06b'] },
  ]);
  expect(report.capNhat?.rows).toEqual([
    { table: 'diemDanh', id: 'recNhanXetMoi', fields: ['externalId'] },
  ]);
  expect(report.capNhat?.skipped).toEqual([]);
  // Only the Lark id of that one row changed.
  expect(
    (await snapshot(connection)).replace('recNhanXetMoi', 'recNhanXet2025s6c'),
  ).toBe(before);
});

test('a cancelled opening package is never revived and its history stays counted', async ({
  database,
  connection,
}) => {
  await reset(connection);
  const userId = await adminId(connection);
  await chayNhap(database, fixtureSource(base()), commit(userId));
  // What `nap-hoc-phi` leaves: the opening package cancelled.
  await connection.query
    .updateTable('eduGoiHoc')
    .set({ trangThai: 'da_huy' })
    .where('externalId', '=', `lark:sodu:${IDS.s1}`)
    .execute();
  await chayNhap(database, fixtureSource(changed()), commit(userId));
  const pack = await one(connection, 'eduGoiHoc', `lark:sodu:${IDS.s1}`);
  expect(pack).toMatchObject({ trangThai: 'da_huy', soBuoi: 5 });
  expect((await one(connection, 'eduHocVien', IDS.s1)).soBuoiConLai).toBe(3);
  const attendance = await one(connection, 'eduDiemDanh', 'recNhanXet2025b');
  expect(attendance.soBuoiDaTru).toBe(1);
});

test('a merged student who already held a balance gets no Lark package on a later run', async ({
  database,
  connection,
}) => {
  await reset(connection);
  const userId = await adminId(connection);
  await chayNhap(database, fixtureSource(base()), commit(userId));
  // As the first run leaves such a student: linked to Lark, holding a balance, no package from Lark.
  const s2 = await one(connection, 'eduHocVien', IDS.s2);
  await connection.query
    .deleteFrom('eduSoDuNhatKy')
    .where('hocVienId', '=', s2.id)
    .execute();
  await connection.query
    .deleteFrom('eduGoiHoc')
    .where('hocVienId', '=', s2.id)
    .execute();
  await connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: 7 })
    .where('id', '=', s2.id)
    .execute();
  await chayNhap(database, fixtureSource(base()), commit(userId));
  expect((await one(connection, 'eduHocVien', IDS.s2)).soBuoiConLai).toBe(7);
});

/** One tuition payment of `Tổng Deal` for s6. */
const withPayment = (amount: number): FixtureTables => {
  const tables = base();
  tables.tongDeal.push({
    recordId: 'recTD1',
    fields: {
      'Tên HS link': { link_record_ids: [IDS.s6] },
      'Ngày nộp': ms('2025-01-10'),
      'Số buổi nộp': 10,
      'Học phí': amount,
      'Tiền sách': 0,
      'Mua khác': 0,
    },
  });
  return tables;
};

test('an amount corrected on Lark updates the payment once and keeps its package', async ({
  database,
  connection,
}) => {
  await reset(connection);
  const userId = await adminId(connection);
  const run = (amount: number) =>
    chayNhap(database, fixtureSource(withPayment(amount)), commit(userId));
  await run(1_200_000);
  const first = await one(connection, 'eduThanhToan', 'lark:tongdeal:recTD1');

  const report = await run(1_300_000);
  expect(report.capNhat?.rows).toEqual([
    { table: 'thanhToan', id: 'lark:tongdeal:recTD1', fields: ['soTien'] },
  ]);
  const after = await one(connection, 'eduThanhToan', 'lark:tongdeal:recTD1');
  expect(Number(after.soTien)).toBe(1_300_000);
  expect([after.id, after.goiHocId]).toEqual([first.id, first.goiHocId]);
  expect((await run(1_300_000)).capNhat?.rows).toEqual([]);
});
