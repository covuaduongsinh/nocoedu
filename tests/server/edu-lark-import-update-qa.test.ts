// The QA scenarios of PR #69 (DUO-81): what `--update` must keep true. Made-up data only.
import { expect, vi } from 'vitest';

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

const ALL = [
  'eduNhapLarkNhatKy',
  'eduSoDuNhatKy',
  'eduSachHoc',
  'eduPhatSach',
  'eduNopSach',
  'eduSach',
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

async function reset(c: any) {
  for (const t of [
    'eduNhapLarkNhatKy',
    'eduNhanXetThang',
    'eduSachHoc',
    'eduPhatSach',
    'eduNopSach',
    'eduSach',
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
    await c.query.deleteFrom(t).allowAllRows().execute();
}
async function snapshot(c: any) {
  const out: Record<string, unknown> = {};
  for (const t of ALL)
    out[t] = await c.query.selectFrom(t).selectAll().orderBy('id').execute();
  return JSON.stringify(out);
}
const admin = async (c: any) =>
  String(
    (await c.query.selectFrom('user').select('id').executeTakeFirstOrThrow())
      .id,
  );
const commit = (userId: string) => ({
  commit: true,
  userId,
  delayMs: 0,
  update: true,
});
const dry = { commit: false, userId: null, delayMs: 0, update: true };
const one = (c: any, t: string, id: string) =>
  c.query
    .selectFrom(t)
    .selectAll()
    .where('externalId', '=', id)
    .executeTakeFirst();
const fields = (t: FixtureTables, table: keyof FixtureTables, id: string) => {
  const f = t[table].find((r) => r.recordId === id);
  if (!f) throw new Error(`no row ${id}`);
  return f.fields;
};
const link = (id: string) => ({ link_record_ids: [id] });
const att = (
  id: string,
  student: string,
  day: string,
  extra: Record<string, unknown> = {},
) => ({
  recordId: id,
  fields: {
    'Ngày học - Day format': ms(day),
    'Tên HS': link(student),
    Lớp: link(IDS.lopA),
    'có mặt': '1',
    'Làm BTVN': 1,
    ...extra,
  },
});
async function ledgerOk(c: any) {
  const students = await c.query
    .selectFrom('eduHocVien')
    .select(['id', 'externalId', 'soBuoiConLai'])
    .execute();
  const ledger = await c.query
    .selectFrom('eduSoDuNhatKy')
    .select(['hocVienId', 'thayDoi'])
    .execute();
  for (const s of students)
    expect(
      ledger
        .filter((l: any) => Number(l.hocVienId) === Number(s.id))
        .reduce((n: number, l: any) => n + Number(l.thayDoi), 0),
      `ledger of ${s.externalId}`,
    ).toBe(Number(s.soBuoiConLai));
}

/** Everything the importer writes, including money and books. */
function full(): FixtureTables {
  const t = withDealStudents(buildFixture());
  t.sach.push({
    recordId: 'recSach1',
    fields: {
      'Ký hiệu sách': 'MAU1',
      'Tên sách': 'Sách Mẫu 1',
      'Giá bìa': 120000,
      'Giá bán cho PH': 100000,
    },
  });
  t.phatSach.push({
    recordId: 'recPhat1',
    fields: {
      'Tên học sinh': link(IDS.s6),
      'Sách dùng': link('recSach1'),
      'Ngày dùng': ms('2025-03-01'),
      'Ưu đãi': 10000,
    },
  });
  t.tongDeal.push({
    recordId: 'recTD1',
    fields: {
      'Tên HS link': link(IDS.s6),
      'Ngày nộp': ms('2025-01-10'),
      'Số buổi nộp': 10,
      'Học phí': 1200000,
      'Tiền sách': 200000,
    },
  });
  fields(t, 'hocVien', IDS.s6)['Sách đang học'] = link('recSach1');
  return t;
}
async function first(database: any, c: any, tables = full()) {
  await reset(c);
  const userId = await admin(c);
  await chayNhap(database, fixtureSource(tables), commit(userId));
  return userId;
}

// ── Basic safety ──────────────────────────────────────────────────────────────
test('A1 second and third run on identical data change nothing (money and books included)', async ({
  database,
  connection,
}) => {
  const userId = await first(database, connection);
  const before = await snapshot(connection);
  const counts = JSON.parse(before);
  for (const t of [
    'eduSach',
    'eduPhatSach',
    'eduNopSach',
    'eduSachHoc',
    'eduThanhToan',
  ])
    expect(counts[t]).not.toEqual([]);
  for (let i = 0; i < 2; i += 1) {
    const r = await chayNhap(database, fixtureSource(full()), commit(userId));
    expect(r.capNhat?.rows).toEqual([]);
    expect(r.capNhat?.balances).toEqual([]);
  }
  const after = JSON.parse(await snapshot(connection));
  delete counts.eduNhapLarkNhatKy;
  expect(after.eduNhapLarkNhatKy.length).toBe(3);
  delete after.eduNhapLarkNhatKy;
  expect(after).toEqual(counts);
  await ledgerOk(connection);
});

function manyChanges(): FixtureTables {
  const t = full();
  fields(t, 'hocVien', IDS.s1)['Học viên'] = 'Tên Đổi';
  fields(t, 'dealHp', 'recDealMau06b')['Số buổi nộp'] = 12;
  fields(t, 'nhanXet2025', 'recNhanXet2025s6a')['có mặt'] = '0';
  fields(t, 'tongDeal', 'recTD1')['Học phí'] = 1300000;
  fields(t, 'sach', 'recSach1')['Tên sách'] = 'Sách Đổi Tên';
  t.tongDeal.push({
    recordId: 'recTD2',
    fields: {
      'Tên HS link': link(IDS.s6),
      'Ngày nộp': ms('2026-01-05'),
      'Số buổi nộp': 8,
      'Học phí': 900000,
    },
  });
  t.nhanXet2026.push(att('recNew1', IDS.s6, '2026-03-02'));
  return t;
}

test('A2 dry run with many pending changes writes nothing in any table', async ({
  database,
  connection,
}) => {
  await first(database, connection);
  const before = await snapshot(connection);
  const r = await chayNhap(database, fixtureSource(manyChanges()), dry);
  expect(r.capNhat?.rows.length).toBeGreaterThan(3);
  expect(await snapshot(connection)).toBe(before);
});

test('A3 a failure at the book update rolls back every earlier write', async ({
  database,
  connection,
}) => {
  const userId = await first(database, connection);
  const before = JSON.parse(await snapshot(connection));
  let hit = 0;
  const bound = (target: any, hooks: Record<string, any>) =>
    new Proxy(target, {
      get(t, p) {
        if (typeof p === 'string' && p in hooks) return hooks[p];
        const v = Reflect.get(t, p, t);
        return typeof v === 'function' ? v.bind(t) : v;
      },
    });
  const failing = bound(database, {
    transaction: (fn: any) =>
      (database as any).transaction((conn: any) =>
        fn(
          bound(conn, {
            query: bound(conn.query, {
              updateTable: (name: string) => {
                if (name === 'eduSach') {
                  hit += 1;
                  throw new Error('QA_INJECTED');
                }
                return conn.query.updateTable(name);
              },
            }),
          }),
        ),
      ),
  });
  await expect(
    chayNhap(failing as any, fixtureSource(manyChanges()), commit(userId)),
  ).rejects.toThrow(/rolled back/u);
  expect(hit).toBe(1);
  const after = JSON.parse(await snapshot(connection));
  expect(after.eduNhapLarkNhatKy.map((x: any) => x.trangThai)).toEqual([
    'thanh_cong',
    'that_bai',
  ]);
  delete before.eduNhapLarkNhatKy;
  delete after.eduNhapLarkNhatKy;
  expect(after).toEqual(before);
});

test('A4 many changes: commit once, then no-op; balances not added twice', async ({
  database,
  connection,
}) => {
  const userId = await first(database, connection);
  const b0 = Number((await one(connection, 'eduHocVien', IDS.s6)).soBuoiConLai);
  await chayNhap(database, fixtureSource(manyChanges()), commit(userId));
  const b1 = Number((await one(connection, 'eduHocVien', IDS.s6)).soBuoiConLai);
  // +4 paid, +1 refunded by the absence, −1 new session
  expect(b1).toBe(b0 + 4);
  const r = await chayNhap(
    database,
    fixtureSource(manyChanges()),
    commit(userId),
  );
  expect(r.capNhat?.rows).toEqual([]);
  expect(
    Number((await one(connection, 'eduHocVien', IDS.s6)).soBuoiConLai),
  ).toBe(b1);
  await ledgerOk(connection);
});

test('A5 new paid Deal after import for a student on an opening balance is added exactly once', async ({
  database,
  connection,
}) => {
  const userId = await first(database, connection);
  expect(
    Number((await one(connection, 'eduHocVien', IDS.s1)).soBuoiConLai),
  ).toBe(3);
  // The tuition step recounts from Lark's Deals: the 3 of the opening balance and 8 more is not how NocoEdu counts.
  const t = full();
  t.dealHp.push({
    recordId: 'recDealNew1',
    fields: {
      'Học viên': link(IDS.s1),
      'Đã nộp': 1,
      'Số buổi nộp': 8,
      'Ngày nộp HP': ms('2025-03-01'),
    },
  });
  await chayNhap(database, fixtureSource(t), commit(userId));
  await chayNhap(database, fixtureSource(t), commit(userId));
  expect(
    Number((await one(connection, 'eduHocVien', IDS.s1)).soBuoiConLai),
  ).toBe(4);
  await ledgerOk(connection);
});

// ── Balance after update vs. a fresh import of the same Lark data ─────────────
test('B1 opening balance filled in later: same balance as a fresh import', async ({
  database,
  connection,
}) => {
  const before = full();
  before.nhanXet2025.push(
    att('recS4a', IDS.s4, '2025-02-04'),
    att('recS4b', IDS.s4, '2025-02-11'),
  );
  const later = full();
  later.nhanXet2025.push(
    att('recS4a', IDS.s4, '2025-02-04'),
    att('recS4b', IDS.s4, '2025-02-11'),
  );
  fields(later, 'hocVien', IDS.s4)['số buổi tồn update (vào ngày thống kê)'] = {
    type: 2,
    value: [10],
  };
  fields(later, 'hocVien', IDS.s4)['Ngày update gần nhất về HP'] =
    ms('2025-02-05');
  await first(database, connection, later);
  const fresh = Number(
    (await one(connection, 'eduHocVien', IDS.s4)).soBuoiConLai,
  );
  const userId = await first(database, connection, before);
  await chayNhap(database, fixtureSource(later), commit(userId));
  expect(
    Number((await one(connection, 'eduHocVien', IDS.s4)).soBuoiConLai),
  ).toBe(fresh);
  await ledgerOk(connection);
});

test('B2 first paid Deal after import (attended before paying): same balance as a fresh import', async ({
  database,
  connection,
}) => {
  const lessons = () => [
    att('recS4a', IDS.s4, '2025-02-04'),
    att('recS4b', IDS.s4, '2025-02-11'),
  ];
  const before = full();
  before.nhanXet2025.push(...lessons());
  const later = full();
  later.nhanXet2025.push(...lessons());
  later.dealHp.push({
    recordId: 'recDealS4',
    fields: {
      'Học viên': link(IDS.s4),
      'Đã nộp': 1,
      'Số buổi nộp': 8,
      'Ngày nộp HP': ms('2025-02-12'),
    },
  });
  await first(database, connection, later);
  const fresh = Number(
    (await one(connection, 'eduHocVien', IDS.s4)).soBuoiConLai,
  );
  const userId = await first(database, connection, before);
  await chayNhap(database, fixtureSource(later), commit(userId));
  expect(
    Number((await one(connection, 'eduHocVien', IDS.s4)).soBuoiConLai),
  ).toBe(fresh);
});

test('B3 attendance re-created on Lark and cut-off moved past it: not deducted twice', async ({
  database,
  connection,
}) => {
  const userId = await first(database, connection);
  const t = full();
  t.nhanXet2025 = t.nhanXet2025.map((r) =>
    r.recordId === 'recNhanXet2025d' ? { ...r, recordId: 'recRecreated' } : r,
  );
  fields(t, 'hocVien', IDS.s1)['số buổi tồn update (vào ngày thống kê)'] = {
    type: 2,
    value: [10],
  };
  fields(t, 'hocVien', IDS.s1)['Ngày update gần nhất về HP'] = ms('2025-02-20');
  await chayNhap(database, fixtureSource(t), commit(userId));
  expect(
    Number((await one(connection, 'eduHocVien', IDS.s1)).soBuoiConLai),
  ).toBe(10);
});

test('B4 a row moved to another day while a new row takes the old day: second run is a no-op', async ({
  database,
  connection,
}) => {
  const userId = await first(database, connection);
  const t = full();
  fields(t, 'nhanXet2025', 'recNhanXet2025d')['Ngày học - Day format'] =
    ms('2025-02-18');
  t.nhanXet2025.push(att('recTakesOldDay', IDS.s1, '2025-02-17'));
  const r1 = await chayNhap(database, fixtureSource(t), commit(userId));
  const b1 = Number((await one(connection, 'eduHocVien', IDS.s1)).soBuoiConLai);
  const r2 = await chayNhap(database, fixtureSource(t), commit(userId));
  const b2 = Number((await one(connection, 'eduHocVien', IDS.s1)).soBuoiConLai);
  expect(b2).toBe(b1);
  expect(r1.capNhat?.skipped).toEqual([]);
  expect(r2.capNhat?.rows).toEqual([]);
  expect(r2.capNhat?.balances).toEqual([]);
  expect(r2.capNhat?.hocPhi?.hocVien).toBe(0);
  await ledgerOk(connection);
});

// ── "An empty Lark cell never clears a value" ─────────────────────────────────
test('C1 emptied "Làm BTVN" keeps the stored value', async ({
  database,
  connection,
}) => {
  const userId = await first(database, connection);
  const t = full();
  delete fields(t, 'nhanXet2025', 'recNhanXet2025b')['Làm BTVN'];
  await chayNhap(database, fixtureSource(t), commit(userId));
  expect([true, 1]).toContain(
    (await one(connection, 'eduDiemDanh', 'recNhanXet2025b')).daLamBtvn,
  );
});

test('C2 emptied book title and prices keep the stored values', async ({
  database,
  connection,
}) => {
  const userId = await first(database, connection);
  const t = full();
  const f = fields(t, 'sach', 'recSach1');
  delete f['Tên sách'];
  delete f['Giá bìa'];
  delete f['Giá bán cho PH'];
  await chayNhap(database, fixtureSource(t), commit(userId));
  const b = await one(connection, 'eduSach', 'lark:sach:recSach1');
  expect([b.ten, Number(b.giaBia), Number(b.giaBan)]).toEqual([
    'Sách Mẫu 1',
    120000,
    100000,
  ]);
});

test('C3 emptied class on attendance rows keeps the student in their class', async ({
  database,
  connection,
}) => {
  const userId = await first(database, connection);
  const before = (await one(connection, 'eduHocVien', IDS.s1)).lopId;
  const t = full();
  delete fields(t, 'nhanXet2025', 'recNhanXet2025e')['Lớp'];
  delete fields(t, 'nhanXet2025', 'recNhanXet2025d')['Lớp'];
  await chayNhap(database, fixtureSource(t), commit(userId));
  expect((await one(connection, 'eduHocVien', IDS.s1)).lopId).toBe(before);
});

test('C4 emptied current level keeps the stored level', async ({
  database,
  connection,
}) => {
  const base = full();
  fields(base, 'hocVien', IDS.s1)['Trình độ hiện tại'] = [
    { record_ids: ['recLevel2'], text: 'Mã', text_arr: ['Mã'], type: 'text' },
  ];
  fields(base, 'hocVien', IDS.s1)['Các trình độ đã học tại CLB'] = 'NM1';
  const userId = await first(database, connection, base);
  const before = (await one(connection, 'eduHocVien', IDS.s1)).levelKey;
  const t = structuredClone(base);
  delete fields(t, 'hocVien', IDS.s1)['Trình độ hiện tại'];
  await chayNhap(database, fixtureSource(t), commit(userId));
  const after = (await one(connection, 'eduHocVien', IDS.s1)).levelKey;
  expect(after).toBe(before);
});

// ── Money / books ────────────────────────────────────────────────────────────
test('D1 a new book price on Lark does not re-price books already handed out', async ({
  database,
  connection,
}) => {
  const userId = await first(database, connection);
  expect(
    Number(
      (await one(connection, 'eduPhatSach', 'lark:phatsach:recPhat1')).tienSach,
    ),
  ).toBe(90000);
  const t = full();
  fields(t, 'sach', 'recSach1')['Giá bán cho PH'] = 130000;
  await chayNhap(database, fixtureSource(t), commit(userId));
  const after = Number(
    (await one(connection, 'eduPhatSach', 'lark:phatsach:recPhat1')).tienSach,
  );
  expect(after).toBe(90000);
});

// ── Report ───────────────────────────────────────────────────────────────────
test('E1 dry-run table shows the same counts as the commit', async ({
  database,
  connection,
}) => {
  const userId = await first(database, connection);
  const table = (r: any) => {
    const lines = inBaoCao(r);
    const i = lines.findIndex((l) => l.startsWith('Chế độ cập nhật'));
    return lines.slice(i + 1, lines.indexOf('', i + 1));
  };
  const d = table(await chayNhap(database, fixtureSource(manyChanges()), dry));
  const c = table(
    await chayNhap(database, fixtureSource(manyChanges()), commit(userId)),
  );
  expect(d).toEqual(c);
});

test('E2 the run log keeps what the update changed', async ({
  database,
  connection,
}) => {
  const userId = await first(database, connection);
  await chayNhap(database, fixtureSource(manyChanges()), commit(userId));
  const log = await connection.query
    .selectFrom('eduNhapLarkNhatKy')
    .selectAll()
    .orderBy('id')
    .execute();
  const last: any = log.at(-1);
  const sum =
    typeof last.tongKet === 'string' ? JSON.parse(last.tongKet) : last.tongKet;
  expect(sum.capNhat?.rows?.length).toBeGreaterThan(0);
});

// ── November-era parent keys ─────────────────────────────────────────────────
test('F1 a parent imported under the old key lark:ph:<phone> is updated by --update', async ({
  database,
  connection,
}) => {
  const userId = await first(database, connection);
  await connection.query
    .updateTable('eduPhuHuynh')
    .set({ externalId: 'lark:ph:0900000001' })
    .where('externalId', '=', `lark:contact:${IDS.contactMe}`)
    .execute();
  const count = async () =>
    (await connection.query.selectFrom('eduPhuHuynh').select('id').execute())
      .length;
  const n = await count();
  const t = full();
  fields(t, 'contact', IDS.contactMe)['Số đt'] = '0900000002';
  await chayNhap(database, fixtureSource(t), commit(userId));
  const old = await one(connection, 'eduPhuHuynh', 'lark:ph:0900000001');
  expect([await count(), old.soDienThoai]).toEqual([n, '0900000002']);
});

test('G1 --update is refused from 01/01/2027, Vietnam time', () => {
  const run = (at: string, update: boolean) =>
    parseImportOptions({ update }, new Date(at));
  expect(run('2026-12-31T23:59:59+07:00', true).update).toBe(true);
  expect(() => run('2027-01-01T00:00:00+07:00', true)).toThrow(/closed/u);
  expect(run('2027-01-02T00:00:00+07:00', false).update).toBeUndefined();
});

test('H1 a merged student keeps the manual balance: the tuition step adds nothing on top', async ({
  database,
  connection,
}) => {
  const userId = await first(database, connection);
  const id = Number((await one(connection, 'eduHocVien', IDS.s6)).id);
  // The same child typed by hand before the import: no Lark id, no Lark rows, a balance of 7.
  for (const table of [
    'eduSoDuNhatKy',
    'eduThanhToan',
    'eduDiemDanh',
    'eduGoiHoc',
  ])
    await connection.query
      .deleteFrom(table)
      .where('hocVienId', '=', id)
      .execute();
  await connection.query
    .updateTable('eduHocVien')
    .set({ externalId: null, soBuoiConLai: 7 })
    .where('id', '=', id)
    .execute();
  for (let run = 0; run < 2; run += 1) {
    await chayNhap(database, fixtureSource(full()), commit(userId));
    expect(
      Number((await one(connection, 'eduHocVien', IDS.s6)).soBuoiConLai),
    ).toBe(7);
  }
});

test('H2 the dry run shows the tuition step', async ({
  database,
  connection,
}) => {
  await first(database, connection);
  const t = full();
  t.dealHp.push({
    recordId: 'recDealNew1',
    fields: {
      'Học viên': link(IDS.s1),
      'Đã nộp': 1,
      'Số buổi nộp': 8,
      'Ngày nộp HP': ms('2025-03-01'),
    },
  });
  const report = await chayNhap(database, fixtureSource(t), dry);
  const text = inBaoCao(report).join('\n');
  expect(text).toContain('Bước cộng học phí');
  expect(text).toContain('Học viên được sửa: 1.');
});

test('H3 a new handout of a book without a price on Lark takes the stored price; an emptied discount is kept', async ({
  database,
  connection,
}) => {
  const userId = await first(database, connection);
  const t = full();
  delete fields(t, 'sach', 'recSach1')['Giá bán cho PH'];
  delete fields(t, 'phatSach', 'recPhat1')['Ưu đãi'];
  t.phatSach.push({
    recordId: 'recPhat2',
    fields: {
      'Tên học sinh': link(IDS.s1),
      'Sách dùng': link('recSach1'),
      'Ngày dùng': ms('2025-04-01'),
    },
  });
  await chayNhap(database, fixtureSource(t), commit(userId));
  const old = await one(connection, 'eduPhatSach', 'lark:phatsach:recPhat1');
  expect([Number(old.uuDai), Number(old.tienSach)]).toEqual([10000, 90000]);
  const added = await one(connection, 'eduPhatSach', 'lark:phatsach:recPhat2');
  expect(Number(added.tienSach)).toBe(100000);
});

test('H4 two old parents that both fit are neither guessed nor copied', async ({
  database,
  connection,
}) => {
  const userId = await first(database, connection);
  const mother = await one(
    connection,
    'eduPhuHuynh',
    `lark:contact:${IDS.contactMe}`,
  );
  await connection.query
    .updateTable('eduPhuHuynh')
    .set({ externalId: 'lark:ph:0900000001' })
    .where('id', '=', Number(mother.id))
    .execute();
  await connection.query
    .insertInto('eduPhuHuynh')
    .values({
      ...mother,
      id: undefined,
      ma: 'PHQA1',
      soDienThoai: '0900000009',
      externalId: 'lark:ph:0900000009',
    })
    .execute();
  const child = await connection.query
    .selectFrom('eduHocVienPhuHuynh')
    .selectAll()
    .where('phuHuynhId', '=', Number(mother.id))
    .executeTakeFirstOrThrow();
  await connection.query
    .insertInto('eduHocVienPhuHuynh')
    .values({
      ...child,
      id: undefined,
      phuHuynhId: Number(
        (await one(connection, 'eduPhuHuynh', 'lark:ph:0900000009')).id,
      ),
      lienHeChinh: false,
    })
    .execute();
  const count = async () =>
    (await connection.query.selectFrom('eduPhuHuynh').select('id').execute())
      .length;
  const before = await count();
  const t = full();
  fields(t, 'contact', IDS.contactMe)['Số đt'] = '0900000002';
  const report = await chayNhap(database, fixtureSource(t), commit(userId));
  expect(await count()).toBe(before);
  expect(JSON.stringify(report)).toContain('PH_CU_KHONG_RO');
});

// QA round 2: the tuition step only touches students the import planned and whose balance it owns.
for (const [name, column, value] of [
  ['name cell emptied', 'Học viên', undefined],
  ['branch cell emptied', 'cơ sở', undefined],
  ['status not recognised', 'Tình trạng học', 'Giá trị lạ'],
] as const)
  test(`I1 merged student left out of the plan (${name}) keeps the manual balance`, async ({
    database,
    connection,
  }) => {
    const userId = await first(database, connection);
    const id = Number((await one(connection, 'eduHocVien', IDS.s6)).id);
    for (const table of [
      'eduSoDuNhatKy',
      'eduThanhToan',
      'eduDiemDanh',
      'eduGoiHoc',
    ] as const)
      await connection.query
        .deleteFrom(table)
        .where('hocVienId', '=', id)
        .execute();
    await connection.query
      .updateTable('eduHocVien')
      .set({ externalId: null, soBuoiConLai: 7 })
      .where('id', '=', id)
      .execute();
    await chayNhap(database, fixtureSource(full()), commit(userId));
    const t = full();
    if (value === undefined) delete fields(t, 'hocVien', IDS.s6)[column];
    else fields(t, 'hocVien', IDS.s6)[column] = value;
    const report = await chayNhap(database, fixtureSource(t), commit(userId));
    expect(
      Number((await one(connection, 'eduHocVien', IDS.s6)).soBuoiConLai),
    ).toBe(7);
    expect(report.capNhat?.hocPhi?.ganLai).toBe(0);
  });

test('I2 a handout moved to another book on Lark is reported, not silently skipped', async ({
  database,
  connection,
}) => {
  const base = full();
  base.sach.push({
    recordId: 'recSach2',
    fields: {
      'Ký hiệu sách': 'MAU2',
      'Tên sách': 'Sách Mẫu 2',
      'Giá bìa': 60000,
      'Giá bán cho PH': 50000,
    },
  });
  const userId = await first(database, connection, base);
  const t = structuredClone(base);
  fields(t, 'phatSach', 'recPhat1')['Sách dùng'] = link('recSach2');
  const report = await chayNhap(database, fixtureSource(t), dry);
  expect(report.capNhat?.skipped).toContainEqual({
    table: 'phatSach',
    id: 'lark:phatsach:recPhat1',
    code: 'PHAT_SACH_DOI_SACH',
  });
  expect(inBaoCao(report).join('\n')).toContain(
    'lark:phatsach:recPhat1: PHAT_SACH_DOI_SACH',
  );
  await chayNhap(database, fixtureSource(t), commit(userId));
  const row = await one(connection, 'eduPhatSach', 'lark:phatsach:recPhat1');
  const old = await one(connection, 'eduSach', 'lark:sach:recSach1');
  expect(Number(row.sachId)).toBe(Number(old.id));
});

test('I3 handouts recorded without a price are listed and not filled in', async ({
  database,
  connection,
}) => {
  const noPrice = full();
  delete fields(noPrice, 'sach', 'recSach1')['Giá bán cho PH'];
  delete fields(noPrice, 'phatSach', 'recPhat1')['Ưu đãi'];
  const userId = await first(database, connection, noPrice);
  const report = await chayNhap(database, fixtureSource(full()), dry);
  expect(report.capNhat?.phatSachChuaCoGia).toEqual(['lark:phatsach:recPhat1']);
  expect(inBaoCao(report).join('\n')).toContain(
    'Lượt phát sách đang ghi 0 đồng vì sách chưa có giá (KHÔNG tự điền bù): 1',
  );
  await chayNhap(database, fixtureSource(full()), commit(userId));
  const row = await one(connection, 'eduPhatSach', 'lark:phatsach:recPhat1');
  expect(Number(row.tienSach)).toBe(0);
});

test('I4 refusing --update after the cut-off is a usage error (exit code 2)', async () => {
  vi.useFakeTimers({
    toFake: ['Date'],
    now: new Date('2027-01-01T00:00:00+07:00'),
  });
  const nguon = await import('../../server/edu/lark/nguon.js');
  const source = vi
    .spyOn(nguon, 'createLarkCliSource')
    .mockResolvedValue(fixtureSource(full()) as never);
  try {
    const { default: ImportLark } =
      await import('../../cli/commands/edu/import-lark.js');
    const command = Object.assign(Object.create(ImportLark.prototype), {
      parse: async () => ({
        flags: { 'dry-run': true, commit: false, update: true, 'delay-ms': 0 },
      }),
      log: () => {},
      // The refusal comes from `chayNhap` before it touches the database.
      withApp: async () =>
        chayNhap(undefined as never, fixtureSource(full()), dry),
    }) as InstanceType<typeof ImportLark>;
    await expect(command.run()).rejects.toMatchObject({
      code: 'LARK_UPDATE_DA_DONG',
      oclif: { exit: 2 },
    });
  } finally {
    source.mockRestore();
    vi.useRealTimers();
  }
});

const paidTwice = () => {
  const t = full();
  const deal = (id: string, student: string, n: number, day: string) => ({
    recordId: id,
    fields: {
      'Học viên': link(student),
      'Đã nộp': 1,
      'Số buổi nộp': n,
      'Ngày nộp HP': ms(day),
    },
  });
  t.dealHp.push(deal('recDealA', IDS.s4, 5, '2025-03-12'));
  t.tongDeal.push({
    recordId: 'recTD9',
    fields: {
      'Tên HS link': link(IDS.s4),
      'Ngày nộp': ms('2025-03-12'),
      'Số buổi nộp': 5,
      'Học phí': 600000,
      'Tiền sách': 70000,
    },
  });
  return { t, deal };
};

test('J1 a payment moved to another student on Lark is left alone and reported', async ({
  database,
  connection,
}) => {
  const userId = await first(database, connection, paidTwice().t);
  const money = async () => ({
    hocPhi: await one(connection, 'eduThanhToan', 'lark:tongdeal:recTD9'),
    sach: await one(connection, 'eduNopSach', 'lark:tongdeal-sach:recTD9'),
  });
  const before = await money();
  const { t, deal } = paidTwice();
  t.dealHp.push(deal('recDealS5', IDS.s5, 5, '2025-03-12'));
  Object.assign(fields(t, 'tongDeal', 'recTD9'), {
    'Tên HS link': link(IDS.s5),
    'Học phí': 900000,
    'Tiền sách': 80000,
  });
  for (const options of [dry, commit(userId), commit(userId)]) {
    const report = await chayNhap(database, fixtureSource(t), options);
    const text = inBaoCao(report).join('\n');
    expect(text).toContain(
      'thanhToan lark:tongdeal:recTD9: TONG_DEAL_DOI_HOC_VIEN',
    );
    expect(text).toContain(
      'nopSach lark:tongdeal-sach:recTD9: TONG_DEAL_DOI_HOC_VIEN',
    );
    expect(report.capNhat?.hocPhi?.vanDe.TONG_DEAL_DOI_HOC_VIEN?.ids).toEqual([
      'recTD9',
    ]);
    expect(report.capNhat?.hocPhi?.ganLai).toBe(0);
  }
  expect(await money()).toEqual(before);
  // The other student's new term neither holds the payment nor takes its price.
  const term = await one(connection, 'eduGoiHoc', 'lark:deal:recDealS5');
  expect(Number(term.thanhTien)).toBe(0);
});

const toSecondBook = () => {
  const t = full();
  t.sach.push({
    recordId: 'recSach2',
    fields: {
      'Ký hiệu sách': 'MAU2',
      'Tên sách': 'Sách Mẫu 2',
      'Giá bìa': 60000,
      'Giá bán cho PH': 50000,
    },
  });
  fields(t, 'phatSach', 'recPhat1')['Sách dùng'] = link('recSach2');
  return t;
};
const DOI_SACH = 'phatSach lark:phatsach:recPhat1: PHAT_SACH_DOI_SACH';

test('J2 a handout moved to a book added in the same run is reported', async ({
  database,
  connection,
}) => {
  await first(database, connection);
  const report = await chayNhap(database, fixtureSource(toSecondBook()), dry);
  expect(inBaoCao(report).join('\n')).toContain(DOI_SACH);
});

test('J3 a handout moved to a book typed by hand is reported', async ({
  database,
  connection,
}) => {
  await first(database, connection);
  const {
    id: _id,
    externalId: _externalId,
    ...rest
  } = await one(connection, 'eduSach', 'lark:sach:recSach1');
  await connection.query
    .insertInto('eduSach')
    .values({ ...rest, kyHieu: 'MAU2', ten: 'Sách Mẫu 2' })
    .execute();
  const report = await chayNhap(database, fixtureSource(toSecondBook()), dry);
  expect(inBaoCao(report).join('\n')).toContain(DOI_SACH);
});
