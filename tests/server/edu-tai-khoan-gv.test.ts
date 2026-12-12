import path from 'node:path';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { defineStandaloneServer } from '@nocobase/app-server/node';
import {
  resolveAppRuntime,
  startApplicationInScope,
} from '@nocobase/app-server/runtime';
import { createTestApp } from '@nocobase/app-testing/server';
import { auditServiceToken, type AuditEvent } from '@nocobase/audit';
import { expect, it, vi } from 'vitest';

import { createApp } from '../../server/app.js';
import {
  maskAccountNumber,
  normaliseAccountNumber,
  normaliseHolder,
} from '../../server/edu/tai-khoan-gv.js';
import appRuntime from '../../server/runtime.js';
import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// The bank account a coach is paid into (E-09 PR1), and the cancelled payout that can be paid again. Every name and
// number is made up.
const VIEW = '/hoSoGv/taiKhoan/xem';
const SAVE = '/hoSoGv/taiKhoan/luu';
const REMOVE = '/hoSoGv/taiKhoan/xoa';
const BACKUP = '/heThong/backup/exportJson';
const RESTORE = '/heThong/backup/importJson';

/** Typed with spaces and dashes, kept as digits only. */
const TYPED_NUMBER = '0123 456-7890';
const NUMBER = '01234567890';
const TYPED_HOLDER = '  Nguyễn Văn   Đức ';
const HOLDER = 'NGUYEN VAN DUC';

const json = async (response: Response) => (await response.json()) as any;

type Who = Awaited<ReturnType<typeof adminSession>>;

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'tk-hlv-a', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'tk-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'tk-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  await q
    .insertInto('eduHoSoGv')
    .values({
      userId: hlvA.id,
      tenVietTat: 'HLV A',
      viTri: 'HLV',
      tinhTrang: 'dang_lam',
      thuLaoMotBuoi: 150_000,
    })
    .execute();
  const save = (who: Who, body: Record<string, unknown> = {}) =>
    post(who, SAVE, {
      userId: hlvA.id,
      maNganHang: '970436',
      soTaiKhoan: TYPED_NUMBER,
      tenChuTaiKhoan: TYPED_HOLDER,
      ...body,
    });
  return { admin, hlvA, managerA, keToan, ids, q, save };
}

test('the bank code, number and holder are normalised and checked by their form', () => {
  expect(normaliseHolder(TYPED_HOLDER)).toBe(HOLDER);
  expect(normaliseHolder('Đặng thị Ánh')).toBe('DANG THI ANH');
  expect(normaliseAccountNumber(TYPED_NUMBER)).toBe(NUMBER);
  expect(maskAccountNumber(NUMBER)).toBe('•••• 7890');
});

test('the account routes answer 401 without a session and 403 to anyone but the administrator, the coach included', async ({
  testApp,
  connection,
  request,
}) => {
  const { hlvA, managerA, keToan, q, save } = await setup(testApp, connection);
  const body = {
    userId: hlvA.id,
    maNganHang: '970436',
    soTaiKhoan: NUMBER,
    tenChuTaiKhoan: HOLDER,
  };
  for (const path of [VIEW, SAVE, REMOVE]) {
    const anonymous = await request(path, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    });
    expect(anonymous.status).toBe(401);
    // The coach cannot read even their own account; neither can a branch manager or the accountant (decision "Câu 2").
    for (const who of [hlvA, managerA, keToan])
      expect({
        path,
        status: (await post(who.session, path, body)).status,
      }).toEqual({ path, status: 403 });
  }
  expect((await save(hlvA.session)).status).toBe(403);
  expect(
    await q.selectFrom('eduTaiKhoanGv').select('id').execute(),
  ).toHaveLength(0);
});

test('the administrator keeps, replaces, reads masked and forgets the account of a coach', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, q, save } = await setup(testApp, connection);
  const view = async () =>
    (await json(await post(admin, VIEW, { userId: hlvA.id }))).data;

  expect(await view()).toEqual({ userId: hlvA.id, taiKhoan: null });

  const saved = await save(admin);
  expect(saved.status).toBe(200);
  const savedText = await saved.text();
  // What leaves the server never carries the whole number.
  expect(savedText).not.toContain(NUMBER);
  expect(JSON.parse(savedText).data.taiKhoan).toMatchObject({
    userId: hlvA.id,
    maNganHang: '970436',
    soTaiKhoanCuoi: '•••• 7890',
    tenChuTaiKhoan: HOLDER,
  });
  const stored = await q
    .selectFrom('eduTaiKhoanGv')
    .selectAll()
    .executeTakeFirstOrThrow();
  expect(stored).toMatchObject({
    userId: hlvA.id,
    maNganHang: '970436',
    soTaiKhoan: NUMBER,
    tenChuTaiKhoan: HOLDER,
    nguoiGhiId: admin.user.id,
  });
  const read = await post(admin, VIEW, { userId: hlvA.id });
  const readText = await read.text();
  expect(readText).not.toContain(NUMBER);
  expect(JSON.parse(readText).data.taiKhoan.soTaiKhoanCuoi).toBe('•••• 7890');

  // Saving again replaces: one row per coach.
  expect(
    (await save(admin, { maNganHang: '970418', soTaiKhoan: '9876543210' }))
      .status,
  ).toBe(200);
  expect(await q.selectFrom('eduTaiKhoanGv').selectAll().execute()).toEqual([
    expect.objectContaining({
      maNganHang: '970418',
      soTaiKhoan: '9876543210',
    }),
  ]);

  // Forms that are not a BIN, an account number or a holder are refused, and the refusal does not repeat them.
  for (const wrong of [
    { maNganHang: 'VCB' },
    { maNganHang: '97043' },
    { soTaiKhoan: '12AB5678' },
    { soTaiKhoan: '12345' },
    { soTaiKhoan: '1'.repeat(20) },
    { tenChuTaiKhoan: 'A' },
    { tenChuTaiKhoan: 'HLV 01' },
  ]) {
    const refused = await save(admin, wrong);
    expect({ wrong, status: refused.status }).toEqual({ wrong, status: 400 });
    const refusal = await refused.text();
    for (const value of Object.values(wrong))
      if (value.length > 3) expect(refusal).not.toContain(value);
  }
  // A coach with no profile has no account.
  expect((await save(admin, { userId: 'nobody' })).status).toBe(404);

  const removed = await post(admin, REMOVE, { userId: hlvA.id });
  expect(removed.status).toBe(200);
  expect((await json(removed)).data).toEqual({
    userId: hlvA.id,
    daXoa: true,
  });
  expect(await view()).toEqual({ userId: hlvA.id, taiKhoan: null });
  expect(
    (await json(await post(admin, REMOVE, { userId: hlvA.id }))).data.daXoa,
  ).toBe(false);
});

test('no record API, no MCP tool and no other table ever holds the account', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, save } = await setup(testApp, connection);
  expect((await save(admin)).status).toBe(200);

  // No record API, not even for the administrator; the coach neither.
  for (const who of [admin, hlvA.session])
    for (const path of [
      '/eduTaiKhoanGv/findMany',
      '/taiKhoanGv/findMany',
      '/eduTaiKhoanGv:list',
      '/hoSoGv/findMany',
    ]) {
      const response = await post(who, path, {});
      if (path === '/hoSoGv/findMany' && who === admin) {
        // The profiles are read by the administrator, without the account.
        expect(response.status).toBe(200);
        expect(await response.text()).not.toContain(NUMBER);
      } else expect({ path, ok: response.ok }).toEqual({ path, ok: false });
    }

  // The generic MCP tools: the table is blocked, and so is the route.
  const tool = async (name: string, args: Record<string, unknown>) => {
    const response = await admin.fetch('/mcp', {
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
    const text = await response.text();
    expect(text).not.toContain(NUMBER);
    const body = JSON.parse(text) as {
      result?: { content?: { text: string }[] };
    };
    return JSON.parse(body.result?.content?.[0]?.text ?? '{}') as Record<
      string,
      unknown
    >;
  };
  for (const name of ['nb_query_records', 'nb_describe_collection'])
    expect((await tool(name, { collection: 'eduTaiKhoanGv' })).code).toBe(
      'COLLECTION_BLOCKED',
    );
  expect(
    // MCP is read-only by default, which refuses a POST first; the path itself is denied whatever the method.
    (
      await tool('nb_call_api', {
        method: 'GET',
        path: '/api/hoSoGv/taiKhoan/xem',
      })
    ).code,
  ).toBe('PATH_DENIED');

  // Every other table of the database: no copy of the number or the holder (audit, receipts, logs, profiles).
  const { tables, dump } = await everyTable(connection as never);
  expect(tables.length).toBeGreaterThan(20);
  expect(tables).toContain('edu_tai_khoan_gv');
  for (const name of tables) {
    if (name === 'edu_tai_khoan_gv') continue;
    const written = JSON.stringify(await dump(name));
    expect({ name, number: written.includes(NUMBER) }).toEqual({
      name,
      number: false,
    });
    expect({ name, holder: written.includes(HOLDER) }).toEqual({
      name,
      holder: false,
    });
  }
});

interface Knexish {
  raw: (sql: string, bindings?: unknown[]) => Promise<unknown>;
}

/** The rows of a raw query, whichever driver answered (SQLite: an array; PostgreSQL: `{ rows }`). */
const rowsOf = (result: unknown): Record<string, unknown>[] => {
  if (Array.isArray(result)) return result as Record<string, unknown>[];
  const rows = (result as { rows?: unknown } | null)?.rows;
  return Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [];
};

/** Every physical table of the database (the framework's too: audit, receipts, logs), and a way to read one whole. */
async function everyTable(connection: {
  dialect: string;
  client<T = unknown>(): Promise<T>;
  collections: {
    getPhysical(name: string): Promise<{ schema?: string } | undefined>;
  };
}) {
  const client = await connection.client<Knexish>();
  if (connection.dialect === 'postgres') {
    const schema =
      (await connection.collections.getPhysical('eduCoSo'))?.schema ?? 'public';
    const tables = rowsOf(
      await client.raw(
        `select tablename as name from pg_tables where schemaname = ?`,
        [schema],
      ),
    ).map((row) => String(row.name));
    return {
      tables,
      dump: async (name: string) =>
        rowsOf(await client.raw(`select * from "${schema}"."${name}"`)),
    };
  }
  const tables = rowsOf(
    await client.raw(
      `select name from sqlite_master where type = 'table' and name not like 'sqlite_%'`,
    ),
  ).map((row) => String(row.name));
  return {
    tables,
    dump: async (name: string) =>
      rowsOf(await client.raw(`select * from "${name}"`)),
  };
}

test('a snapshot carries the account and a restore brings it back', async ({
  testApp,
  connection,
}) => {
  const { admin, q, save } = await setup(testApp, connection);
  expect((await save(admin)).status).toBe(200);
  const snapshot = (await json(await post(admin, BACKUP, {}))).data;
  expect(snapshot.phienBan).toBe('2.47');
  const kept = snapshot.duLieu.eduTaiKhoanGv as Record<string, unknown>[];
  expect(kept).toEqual([
    expect.objectContaining({ soTaiKhoan: NUMBER, tenChuTaiKhoan: HOLDER }),
  ]);

  await q.deleteFrom('eduTaiKhoanGv').allowAllRows().execute();
  const restored = await post(admin, RESTORE, {
    xacNhan: 'XAC_NHAN_KHOI_PHUC',
    phienBan: snapshot.phienBan,
    data: { eduTaiKhoanGv: kept },
  });
  expect(restored.status).toBe(200);
  const back = await q.selectFrom('eduTaiKhoanGv').selectAll().execute();
  expect(back).toHaveLength(1);
  expect(back[0]).toMatchObject({
    id: kept[0]!.id,
    soTaiKhoan: NUMBER,
    tenChuTaiKhoan: HOLDER,
  });
});

// The plan (E-09) asks to pin what the club expects from EduManager and already has (V-02): cancelling a payout takes
// its cash-book voucher out of the book (cancelled, no longer counted) and the coach can be paid again.
test('cancelling a payout takes its voucher out of the cash book and the coach is paid again', async ({
  testApp,
  connection,
}) => {
  vi.useFakeTimers({
    toFake: ['Date'],
    now: new Date('2027-02-03T03:00:00Z'),
  });
  try {
    const { admin, hlvA, keToan, ids, q } = await setup(testApp, connection);
    await q.deleteFrom('eduBoDem').allowAllRows().execute();
    await q
      .insertInto('eduBuoiHoc')
      .values({
        lopId: ids.lopA,
        ngay: '2027-01-05',
        gioBatDau: '17:30',
        gioKetThuc: '19:00',
        hlvId: hlvA.id,
        trangThai: 'da_diem_danh',
      })
      .execute();
    const sessionId = Number(
      (
        await q
          .selectFrom('eduBuoiHoc')
          .select('id')
          .where('ngay', '=', '2027-01-05')
          .executeTakeFirstOrThrow()
      ).id,
    );
    await q
      .insertInto('eduDiemDanh')
      .values({
        buoiHocId: sessionId,
        hocVienId: ids.hocVienA,
        trangThai: 'co_mat',
      })
      .execute();
    const withKey = (who: Who, path: string, body: Record<string, unknown>) =>
      who.fetch(path, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify(body),
      });
    expect(
      (await withKey(admin, '/kyLuong/khoa', { thang: '2027-01' })).status,
    ).toBe(200);
    const fund = await withKey(admin, '/soQuy/quy/taoMoi', {
      ngayBatDau: '2027-01-01',
      soDuDau: 1_000_000,
      ten: 'Quỹ Mẫu',
      loai: 'tien_mat',
      coSoId: ids.coSoA,
    });
    expect(fund.status).toBe(201);
    const quyId = (await json(fund)).data.id as number;
    const balance = async () =>
      (
        await json(await post(keToan.session, '/soQuy/quy/danhSach', {}))
      ).data.quy.find((row: any) => row.id === quyId).soDu as number;
    const liveVouchers = async () =>
      (
        await json(
          await post(keToan.session, '/soQuy/danhSach', {
            quyId,
            trangThai: 'da_ghi',
          }),
        )
      ).data.phieu as { id: number; soTien: number }[];
    const pay = () =>
      withKey(keToan.session, '/kyLuong/chi', {
        thang: '2027-01',
        userId: hlvA.id,
        quyId,
        ngay: '2027-02-02',
      });

    expect((await pay()).status).toBe(201);
    expect(await balance()).toBe(850_000);
    expect(await liveVouchers()).toEqual([
      expect.objectContaining({ soTien: 150_000 }),
    ]);
    const payout = (
      await json(
        await post(keToan.session, '/kyLuong/xem', { thang: '2027-01' }),
      )
    ).data.daChi[0];

    expect(
      (
        await withKey(admin, '/kyLuong/huyChi', {
          chiLuongId: payout.id,
          lyDo: 'Chi nhầm',
        })
      ).status,
    ).toBe(200);
    // The voucher is out of the book: not a live entry, not in the balance.
    expect(await liveVouchers()).toEqual([]);
    expect(await balance()).toBe(1_000_000);

    // And the coach is paid again, with one live voucher.
    expect((await pay()).status).toBe(201);
    expect(await balance()).toBe(850_000);
    expect(await liveVouchers()).toHaveLength(1);
  } finally {
    vi.useRealTimers();
  }
});

// Even with body capture switched on for the whole application, the audit trail and the console of the account routes
// hold the ids only.
it('the audit trail and the logs never hold the account', async () => {
  const events: AuditEvent[] = [];
  const printed: string[] = [];
  const app = await createTestApp({
    createServer: defineStandaloneServer({
      rootDir: path.resolve(import.meta.dirname, '../..'),
      appRuntime,
      async createServer(scope) {
        const runtime = await resolveAppRuntime(appRuntime, scope);
        const appInstance = createApp(runtime);
        appInstance.container.resolve(auditServiceToken).registerDriver({
          name: 'memory',
          createTransport: () => ({
            write(event) {
              events.push(event);
            },
          }),
        });
        return startApplicationInScope(scope, appInstance);
      },
    }).create,
    config: {
      app: { publicOrigin: 'http://localhost' },
      audit: {
        enabled: true,
        autoDetect: true,
        // The worst case: bodies captured wherever a route allows it.
        captureBody: true,
        transports: { capture: { driver: 'memory' } },
      },
      auth: {
        secret: 'test-auth-secret-at-least-32-characters',
        trustedOrigins: ['http://localhost'],
      },
      users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
    },
  });
  const keep =
    (write: typeof process.stdout.write) =>
    (chunk: unknown, ...rest: unknown[]) => {
      printed.push(String(chunk));
      return (write as (...args: unknown[]) => boolean)(chunk, ...rest);
    };
  const out = vi
    .spyOn(process.stdout, 'write')
    .mockImplementation(keep(process.stdout.write.bind(process.stdout)));
  const err = vi
    .spyOn(process.stderr, 'write')
    .mockImplementation(keep(process.stderr.write.bind(process.stderr)));

  try {
    const admin = await signIn(app, DEFAULT_ADMIN_CREDENTIALS);
    const userId = admin.user.id;
    const made = await post(admin, '/hoSoGv/createOne', {
      values: { userId, tinhTrang: 'dang_lam', thuLaoMotBuoi: 0 },
    });
    expect(made.status).toBe(200);
    const body = {
      userId,
      maNganHang: '970436',
      soTaiKhoan: TYPED_NUMBER,
      tenChuTaiKhoan: TYPED_HOLDER,
    };
    expect((await post(admin, SAVE, body)).status).toBe(200);
    expect((await post(admin, VIEW, { userId })).status).toBe(200);
    // A refused form is not echoed into a log either.
    expect((await post(admin, SAVE, { ...body, maNganHang: 'X' })).status).toBe(
      400,
    );
    expect((await post(admin, REMOVE, { userId })).status).toBe(200);

    const mine = events.filter((event) => event.resource === 'eduTaiKhoanGv');
    expect(mine.map((event) => event.action)).toEqual(
      expect.arrayContaining(['save', 'remove']),
    );
    for (const event of mine)
      for (const target of event.targets ?? [])
        expect(target.collection).toBe('eduTaiKhoanGv');
    const written = JSON.stringify(events) + printed.join('');
    for (const value of [NUMBER, '0123 456', HOLDER, 'Nguyễn Văn'])
      expect(written).not.toContain(value);
  } finally {
    out.mockRestore();
    err.mockRestore();
    await app.close();
  }
});
