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
import { EDU_MCP_BLOCKED_API_PREFIXES } from '../../server/edu/mcp-blocklist.js';
import {
  salaryTransferContent,
  TRANSFER_CONTENT_MAX,
} from '../../server/edu/qr-luong.js';
import appRuntime from '../../server/runtime.js';
import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// E-09 PR2: the VietQR that pays a coach's salary, for the administrator only (decision of 13/12/2026). Every name and
// number is made up.
const QR = '/kyLuong/maQr';
const LIST = '/kyLuong/maQr/danhSach';
const NUMBER = '01234567890';
const HOLDER = 'HLV MAU MOT';
const MONTH = '2027-01';
const PAY_DAY = '2027-02-02';

const json = async (response: Response) => (await response.json()) as any;
const reasonOf = async (response: Response) =>
  ((await response.json()) as { error: { reason: string } }).error.reason;

type Who = Awaited<ReturnType<typeof adminSession>>;

const withKey = (
  who: Who,
  path: string,
  body: Record<string, unknown>,
  key = `${Date.now()}.${crypto.randomUUID()}`,
) =>
  who.fetch(path, {
    method: 'POST',
    headers: { ...jsonHeaders(), 'idempotency-key': key },
    body: JSON.stringify(body),
  });

/** A coach with 300.000 of extra pay in January 2027, a fund of 1.000.000, and nothing closed yet. */
async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'qr-hlv-a', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'qr-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'qr-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  await q.deleteFrom('eduBoDem').allowAllRows().execute();
  await q
    .insertInto('eduHoSoGv')
    .values({
      userId: hlvA.id,
      tenVietTat: 'Thầy Đức Anh',
      viTri: 'HLV',
      tinhTrang: 'dang_lam',
      thuLaoMotBuoi: 150_000,
    })
    .execute();
  expect(
    (
      await withKey(admin, '/kyLuong/khoanThem', {
        thang: MONTH,
        userId: hlvA.id,
        loai: 'dan_giai',
        soTien: 300_000,
      })
    ).status,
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
  const saveAccount = async () =>
    expect(
      (
        await post(admin, '/hoSoGv/taiKhoan/luu', {
          userId: hlvA.id,
          maNganHang: '970436',
          soTaiKhoan: NUMBER,
          tenChuTaiKhoan: HOLDER,
        })
      ).status,
    ).toBe(200);
  const close = async () =>
    expect(
      (await withKey(admin, '/kyLuong/khoa', { thang: MONTH })).status,
    ).toBe(200);
  const qr = (who: Who = admin, ngay = PAY_DAY) =>
    post(who, QR, { thang: MONTH, userId: hlvA.id, ngay });
  const pay = (who: Who, key?: string) =>
    withKey(
      who,
      '/kyLuong/chi',
      { thang: MONTH, userId: hlvA.id, quyId, ngay: PAY_DAY },
      key,
    );
  /** The live salary vouchers of the fund (the advance has its own). */
  const liveVouchers = async () =>
    (
      (
        await json(
          await post(admin, '/soQuy/danhSach', { quyId, trangThai: 'da_ghi' }),
        )
      ).data.phieu as { id: number; soTien: number; nguon: string }[]
    ).filter((row) => row.nguon !== 'ung_luong');
  return {
    admin,
    hlvA,
    managerA,
    keToan,
    ids,
    q,
    quyId,
    saveAccount,
    close,
    qr,
    pay,
    liveVouchers,
  };
}

const atFebruary = () =>
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-02-03T03:00:00Z') });

test('the transfer content is the word, the short name and the month: capitals, no diacritics, at most 40', () => {
  expect(salaryTransferContent('Thầy Đức Anh', '2027-01')).toBe(
    'LUONG THAY DUC ANH 012027',
  );
  expect(salaryTransferContent('', '2027-12')).toBe('LUONG 122027');
  const long = salaryTransferContent(
    'Nguyễn Thị Phương Thảo (trợ giảng cơ sở Hà Đông)',
    '2027-03',
  );
  expect(long.length).toBeLessThanOrEqual(TRANSFER_CONTENT_MAX);
  expect(long).toMatch(/^LUONG [A-Z0-9 ]+ 032027$/u);
  expect(long).toMatch(/^[A-Z0-9 ]+$/u);
});

test('the QR routes answer 401 without a session and 403 to the accountant, a branch manager and the coach', async ({
  testApp,
  connection,
  request,
}) => {
  atFebruary();
  try {
    const s = await setup(testApp, connection);
    await s.saveAccount();
    await s.close();
    const body = { thang: MONTH, userId: s.hlvA.id, ngay: PAY_DAY };
    for (const route of [QR, LIST]) {
      const anonymous = await request(route, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify(body),
      });
      expect(anonymous.status).toBe(401);
      for (const who of [s.keToan, s.managerA, s.hlvA]) {
        const refused = await post(who.session, route, body);
        expect({ route, status: refused.status }).toEqual({
          route,
          status: 403,
        });
        expect(await refused.text()).not.toContain(NUMBER);
      }
    }
    // The accountant still pays as before, without a QR.
    expect((await s.pay(s.keToan.session)).status).toBe(201);
    // MCP never reaches the route.
    expect(EDU_MCP_BLOCKED_API_PREFIXES).toContain('/api/kyLuong/maQr');
  } finally {
    vi.useRealTimers();
  }
});

test('the QR of a closed, unpaid line has the net amount and the content; no account, an open month or a paid line are refused', async ({
  testApp,
  connection,
}) => {
  atFebruary();
  try {
    const s = await setup(testApp, connection);

    // The month is not closed yet.
    const open = await s.qr();
    expect(open.status).toBe(400);
    expect(await reasonOf(open)).toBe('EDU_PAY_PERIOD_NOT_CLOSED');
    await s.close();

    // No account: no coach in the list, and the QR is refused.
    expect((await json(await post(s.admin, LIST, {}))).data.userIds).toEqual(
      [],
    );
    const none = await s.qr();
    expect(none.status).toBe(400);
    expect(await reasonOf(none)).toBe('EDU_PAYEE_ACCOUNT_MISSING');

    await s.saveAccount();
    expect((await json(await post(s.admin, LIST, {}))).data.userIds).toEqual([
      s.hlvA.id,
    ]);

    // An advance given before the pay day comes out of the transfer, as `/kyLuong/chi` takes it out.
    expect(
      (
        await withKey(s.keToan.session, '/kyLuong/ung', {
          userId: s.hlvA.id,
          quyId: s.quyId,
          ngay: '2027-01-20',
          soTien: 50_000,
        })
      ).status,
    ).toBeLessThan(300);

    const made = await s.qr();
    expect(made.status).toBe(200);
    const code = (await json(made)).data;
    expect(code).toMatchObject({
      soTien: 250_000,
      truUng: 50_000,
      noiDungCk: 'LUONG THAY DUC ANH 012027',
      maNganHang: '970436',
      soTaiKhoanCuoi: '•••• 7890',
      tenChuTaiKhoan: HOLDER,
    });
    expect(code.noiDungCk.length).toBeLessThanOrEqual(40);
    expect(code.noiDungCk).toMatch(/^[A-Z0-9 ]+$/u);
    expect(code.noiDungCk).not.toContain('Mẫu');
    const url = new URL(code.url);
    expect(url.pathname).toBe(`/image/970436-${NUMBER}-compact2.png`);
    expect(url.searchParams.get('amount')).toBe('250000');
    expect(url.searchParams.get('addInfo')).toBe('LUONG THAY DUC ANH 012027');
    expect(url.searchParams.get('accountName')).toBe(HOLDER);

    // "Đã chuyển" twice with one key: one payout, one voucher.
    const key = `${Date.now()}.${crypto.randomUUID()}`;
    const first = await s.pay(s.admin, key);
    expect(first.status).toBe(201);
    const again = await s.pay(s.admin, key);
    expect(again.status).toBe(200);
    expect(again.headers.get('idempotency-replayed')).toBe('true');
    expect(await s.liveVouchers()).toEqual([
      expect.objectContaining({ soTien: 250_000 }),
    ]);
    expect(
      await s.q.selectFrom('eduChiLuong').select('id').execute(),
    ).toHaveLength(1);

    // A paid line has no QR.
    const paid = await s.qr();
    expect(paid.status).toBe(400);
    expect(await reasonOf(paid)).toBe('EDU_ALREADY_PAID');

    // Cancelled, it is paid again, with its QR back.
    const payout = (
      await json(await post(s.admin, '/kyLuong/xem', { thang: MONTH }))
    ).data.daChi[0];
    expect(
      (
        await withKey(s.admin, '/kyLuong/huyChi', {
          chiLuongId: payout.id,
          lyDo: 'Chuyển nhầm',
        })
      ).status,
    ).toBe(200);
    expect(await s.liveVouchers()).toEqual([]);
    expect((await s.qr()).status).toBe(200);
    expect((await s.pay(s.admin)).status).toBe(201);
    expect(await s.liveVouchers()).toHaveLength(1);

    // Nothing about the account was written anywhere but its own table (audit, receipts, logs included).
    const { tables, dump } = await everyTable(connection as never);
    expect(tables.length).toBeGreaterThan(20);
    for (const name of tables) {
      if (name === 'edu_tai_khoan_gv') continue;
      const written = JSON.stringify(await dump(name));
      expect({ name, number: written.includes(NUMBER) }).toEqual({
        name,
        number: false,
      });
    }
  } finally {
    vi.useRealTimers();
  }
});

interface Knexish {
  raw: (sql: string, bindings?: unknown[]) => Promise<unknown>;
}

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

// Even with body capture switched on for the whole application, a QR that was handed out leaves no trace of the
// account in the audit trail or the console.
it('the audit trail and the logs never hold the account after a QR', async () => {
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
  atFebruary();
  const out = vi
    .spyOn(process.stdout, 'write')
    .mockImplementation(keep(process.stdout.write.bind(process.stdout)));
  const err = vi
    .spyOn(process.stderr, 'write')
    .mockImplementation(keep(process.stderr.write.bind(process.stderr)));

  try {
    const admin = await signIn(app, DEFAULT_ADMIN_CREDENTIALS);
    const userId = admin.user.id;
    expect(
      (
        await post(admin, '/hoSoGv/createOne', {
          values: { userId, tinhTrang: 'dang_lam', thuLaoMotBuoi: 0 },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await post(admin, '/hoSoGv/taiKhoan/luu', {
          userId,
          maNganHang: '970436',
          soTaiKhoan: NUMBER,
          tenChuTaiKhoan: HOLDER,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await withKey(admin, '/kyLuong/khoanThem', {
          thang: MONTH,
          userId,
          loai: 'trong_tai',
          soTien: 120_000,
        })
      ).status,
    ).toBe(200);
    expect(
      (await withKey(admin, '/kyLuong/khoa', { thang: MONTH })).status,
    ).toBe(200);
    expect((await post(admin, LIST, {})).status).toBe(200);
    const made = await post(admin, QR, { thang: MONTH, userId, ngay: PAY_DAY });
    expect(made.status).toBe(200);
    // The answer itself carries the number (inside the image address): that is the point of the route.
    expect(await made.text()).toContain(NUMBER);

    expect(
      events.filter((event) => /maQr/u.test(JSON.stringify(event))),
    ).toEqual([]);
    const written = JSON.stringify(events) + printed.join('');
    for (const value of [NUMBER, HOLDER]) expect(written).not.toContain(value);
  } finally {
    vi.useRealTimers();
    out.mockRestore();
    err.mockRestore();
    await app.close();
  }
});
