import { concurrencyServiceToken } from '@nocobase/app-plugin-concurrency/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { hashToken, newToken } from '../../server/edu/btvn.js';
import {
  PORTAL_LINK_DAYS,
  PORTAL_LINK_KEEP_DAYS,
  PORTAL_SESSION_DAYS,
  phoneStamp,
  portalCookie,
  portalLacksTrustedProxies,
  portalOn,
  purgeOldPortalAccess,
  withPortalLock,
} from '../../server/edu/cong-phu-huynh.js';
import auth from '../../server/config/auth.js';
import { readSession, requireChild } from '../../server/edu/gia-dinh.js';
import { IMPORT_COLUMNS, importStudents } from '../../server/edu/import-csv.js';
import { resetPortalLimits } from '../../server/routes/edu-cong-phu-huynh-cong-khai.js';
import {
  BACKUP_EXCLUDED_TABLES,
  BACKUP_TABLES,
} from '../../server/routes/edu-crm-backup.js';
import {
  adminSession,
  idByMa,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';
import { readNumbersFrom, withDigits } from '../helpers/cong-phu-huynh.js';

// D4-01a: the parent portal, an attack suite on the isolation between families. The routes exist only with the switch
// on; this file turns it on before the application starts (`edu-cong-phu-huynh-tat.test.ts` covers the switch off).
// Every name, phone number and note is made up.
process.env.EDU_PARENT_PORTAL = '1';
afterAll(() => {
  delete process.env.EDU_PARENT_PORTAL;
  delete process.env.EDU_PARENT_MERGE;
});
beforeEach(() => {
  resetPortalLimits();
});

type TestApp = Parameters<typeof adminSession>[0];
type Request = (path: string, init?: RequestInit) => Promise<Response>;

const DAY = 86_400_000;

/** What must never appear in anything a parent receives. */
const SECRETS = [
  // Field names.
  'ngaySinh',
  'namSinh',
  'soDienThoai',
  'zalo',
  'ghiChu',
  'ghiChuHlv',
  'hoTen',
  'soBuoiConLai',
  'phuHuynh',
  'tokenHash',
  // Values of both families.
  '2016',
  '2015',
  '0911000001',
  '0911000002',
  'GHI-CHU-HLV',
  'GHI-CHU-PH',
  'Trần Thị Bí Mật',
  'Lê Văn Kín Đáo',
];

const dataOf = async (response: Response): Promise<any> =>
  ((await response.json()) as { data: unknown }).data;
const reasonOf = async (response: Response): Promise<string> =>
  ((await response.json()) as { error: { reason: string } }).error.reason;
/** An answer without the id of the request, so two answers can be compared whole. */
const answerOf = async (response: Response) => {
  const { requestId: _id, ...error } = (
    (await response.json()) as { error: Record<string, unknown> }
  ).error;
  return { status: response.status, error };
};

const send = async (
  request: Request,
  path: string,
  body: unknown,
  cookie?: string,
  headers: Record<string, string> = {},
) =>
  request(path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      ...(cookie ? { cookie } : {}),
      ...headers,
    },
    body: JSON.stringify(await withDigits(path, body)),
  });

const portalSetCookie = (response: Response): string =>
  response.headers
    .getSetCookie()
    .find((value) => value.startsWith('edu_ph_phien_')) ?? '';

async function arrange(testApp: TestApp, connection: unknown) {
  resetPortalLimits();
  const q = (connection as { query: any }).query;
  readNumbersFrom(q);
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'cph-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'cph-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'cph-ql-a',
    'edu_quan_ly_co_so',
  );
  const accountant = await userWithRole(
    testApp,
    admin,
    'cph-kt',
    'edu_ke_toan',
  );
  const ids = await seedSchool(connection as never, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  await q
    .updateTable('eduHocVien')
    .set({ hoTen: 'Trần Thị Bí Mật', ghiChuHlv: 'GHI-CHU-HLV-A' })
    .where('id', '=', ids.hocVienA)
    .execute();
  await q
    .updateTable('eduHocVien')
    .set({ hoTen: 'Lê Văn Kín Đáo', ghiChuHlv: 'GHI-CHU-HLV-B' })
    .where('id', '=', ids.hocVienB)
    .execute();
  const parent = async (ma: string, phone: string, children: number[]) => {
    await q
      .insertInto('eduPhuHuynh')
      .values({
        ma,
        hoTen: `Phụ huynh ${ma}`,
        soDienThoai: phone,
        ghiChu: `GHI-CHU-PH-${ma}`,
      })
      .execute();
    const id = Number(
      (
        await q
          .selectFrom('eduPhuHuynh')
          .select('id')
          .where('ma', '=', ma)
          .executeTakeFirstOrThrow()
      ).id,
    );
    for (const hocVienId of children)
      await q
        .insertInto('eduHocVienPhuHuynh')
        .values({ hocVienId, phuHuynhId: id, quanHe: 'me', lienHeChinh: true })
        .execute();
    return id;
  };
  const phA = await parent('PH-A', '0911000001', [ids.hocVienA]);
  const phB = await parent('PH-B', '0911000002', [ids.hocVienB]);
  return { q, admin, hlvA, managerA, accountant, ids, phA, phB, parent };
}

type Arranged = Awaited<ReturnType<typeof arrange>>;

async function makeToken(
  session: Arranged['admin'],
  phuHuynhId: number,
): Promise<string> {
  const response = await post(session, '/congPhuHuynh/taoLink', { phuHuynhId });
  expect(response.status).toBe(200);
  return (await dataOf(response)).token as string;
}

/** Opens a link and returns the `name=value` of the session cookie. */
async function open(request: Request, token: string): Promise<string> {
  const response = await send(request, '/congPhuHuynh/moLink', { token });
  expect(response.status).toBe(200);
  return portalSetCookie(response).split(';')[0]!;
}

const overview = (request: Request, cookie?: string) =>
  send(request, '/congPhuHuynh/tongQuan', {}, cookie);

const childIds = async (request: Request, cookie: string) => {
  const response = await overview(request, cookie);
  expect(response.status).toBe(200);
  return (await dataOf(response)).con.map((child: { id: number }) => child.id);
};

describe('the rules of the parent portal', () => {
  it('is on only for 1 or true', () => {
    expect(portalOn()).toBe(true);
    for (const value of ['', '0', 'false', 'yes']) {
      process.env.EDU_PARENT_PORTAL = value;
      expect(portalOn()).toBe(false);
    }
    process.env.EDU_PARENT_PORTAL = '1';
  });

  it('stays shut in production until a reverse proxy is trusted', () => {
    const app = (nodeEnv: string | undefined, trustedProxies?: unknown) => ({
      nodeEnv,
      config: {
        get: (key: string) =>
          key === 'auth'
            ? { advanced: { ipAddress: { trustedProxies } } }
            : undefined,
      },
    });
    for (const entries of [
      undefined,
      [],
      [''],
      ['traefik'],
      ['0.0.0.0/0'],
      ['::/0'],
      ['10.0.0.0/33'],
      '10.0.0.1',
      // One bad entry among good ones is enough.
      ['nope', 'fd00::/8'],
      ['10.0.1.7', 'traefik'],
      ['10.0.1.7', '0.0.0.0/0'],
      ['::/0', '172.16.0.0/12'],
      ['10.0.1.7', '10.0.0.0/00'],
      // Two halves of everything, and other ranges wide enough to hold public addresses.
      ['0.0.0.0/1', '128.0.0.0/1'],
      ['10.0.0.0/7'],
      ['::/1', '8000::/1'],
      ['2000::/3'],
      // Public addresses and ranges, however narrow, and ranges that only start inside a private block.
      ['8.8.8.8'],
      ['203.0.113.0/24'],
      ['2001:db8::1'],
      ['10.0.1.7', '100.64.0.0/10'],
      ['172.0.0.0/8'],
      ['172.32.0.1'],
      ['192.168.0.0/15'],
      ['fc00::/6'],
      // IPv4 written as IPv6: the first is every IPv4 address.
      ['::ffff:0:0/96'],
      ['10.0.1.7', '::ffff:0:0/96'],
      ['::ffff:10.0.1.7'],
    ])
      expect([
        entries,
        portalLacksTrustedProxies(app('production', entries)),
      ]).toEqual([entries, true]);
    for (const entries of [
      ['10.0.1.7'],
      ['172.16.0.0/12'],
      ['10.0.1.7', 'fd00::/8'],
      ['10.0.0.0/8', 'fc00::/7'],
      ['127.0.0.1', '::1'],
      ['127.0.0.0/8', '192.168.1.0/24', '172.31.255.254'],
      ['::1/128', 'fd12:3456::/64'],
    ])
      expect([
        entries,
        portalLacksTrustedProxies(app('production', entries)),
      ]).toEqual([entries, false]);
    // Development and tests have no proxy in front.
    for (const nodeEnv of [undefined, 'development', 'test'])
      expect(portalLacksTrustedProxies(app(nodeEnv))).toBe(false);
  });

  it('reads the trusted proxies from AUTH_TRUSTED_PROXIES', () => {
    const mapping = auth.rules?.env?.AUTH_TRUSTED_PROXIES;
    expect(mapping?.path).toBe('advanced.ipAddress.trustedProxies');
    expect(mapping?.parse?.(' 10.0.1.7, 172.16.0.0/12 ,')).toEqual([
      '10.0.1.7',
      '172.16.0.0/12',
    ]);
    expect(mapping?.parse?.('')).toEqual([]);
  });

  it('keeps the cookie to the portal API under the base path the application runs at', () => {
    for (const [base, expected] of [
      ['/main', '/main/api/congPhuHuynh'],
      ['/apps/edu/', '/apps/edu/api/congPhuHuynh'],
      ['', '/api/congPhuHuynh'],
    ] as const) {
      const cookie = portalCookie(base);
      expect(cookie.options).toEqual({
        path: expected,
        httpOnly: true,
        secure: true,
        sameSite: 'Strict',
      });
    }
    expect(portalCookie('/a').name).not.toBe(portalCookie('/b').name);
  });
});

test('a parent opens the private link and sees their own child, and nothing sensitive', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, managerA, ids, phA } = await arrange(testApp, connection);

  const made = await post(managerA.session, '/congPhuHuynh/taoLink', {
    phuHuynhId: phA,
  });
  expect(made.status).toBe(200);
  expect(made.headers.get('cache-control')).toBe('no-store');
  const { token, hetHan } = await dataOf(made);
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/u);
  expect(Math.round((new Date(hetHan).getTime() - Date.now()) / DAY)).toBe(
    PORTAL_LINK_DAYS,
  );

  const opened = await send(request, '/congPhuHuynh/moLink', { token });
  expect(opened.status).toBe(200);
  const setCookie = portalSetCookie(opened);
  expect(setCookie).toMatch(/;\s*HttpOnly/iu);
  expect(setCookie).toMatch(/;\s*Secure/iu);
  expect(setCookie).toMatch(/;\s*SameSite=Strict/iu);
  expect(setCookie).toMatch(/;\s*Path=[^;]*\/api\/congPhuHuynh(;|$)/iu);
  expect(setCookie).not.toMatch(/;\s*Domain=/iu);
  const maxAge = Number(/Max-Age=(\d+)/iu.exec(setCookie)?.[1]);
  expect(Math.round(maxAge / 86_400)).toBe(PORTAL_SESSION_DAYS);
  const cookie = setCookie.split(';')[0]!;
  const sessionToken = cookie.slice(cookie.indexOf('=') + 1);
  // The session token is in the cookie only, never in the body.
  expect(await opened.text()).not.toContain(sessionToken);

  // Only hashes are stored, of the link and of the session.
  const stored = JSON.stringify([
    await q.selectFrom('eduLinkPhuHuynh').selectAll().execute(),
    await q.selectFrom('eduPhienPhuHuynh').selectAll().execute(),
  ]);
  expect(stored).not.toContain(token);
  expect(stored).not.toContain(sessionToken);
  expect(stored).toContain(hashToken(token));
  expect(stored).toContain(hashToken(sessionToken));

  const seen = await overview(request, cookie);
  expect(seen.status).toBe(200);
  expect(seen.headers.get('cache-control')).toBe('no-store');
  expect(seen.headers.get('x-robots-tag')).toBe('noindex');
  expect(seen.headers.get('referrer-policy')).toBe('no-referrer');
  const raw = await seen.text();
  for (const secret of SECRETS) expect(raw).not.toContain(secret);
  expect((JSON.parse(raw) as { data: any }).data.con).toEqual([
    { id: ids.hocVienA, ten: 'Trần T. B. Mật', lop: 'Lớp Mẫu A1' },
  ]);

  // The staff see that it was opened, never the token or its hash.
  const list = await post(managerA.session, '/congPhuHuynh/danhSach', {});
  expect(list.status).toBe(200);
  const listed = await list.text();
  expect(listed).not.toContain(token);
  expect(listed).not.toContain(hashToken(token));
  expect((JSON.parse(listed) as { data: any }).data.link).toEqual([
    expect.objectContaining({
      phuHuynhId: phA,
      trangThai: 'hoat_dong',
      soLanMo: 1,
    }),
  ]);
});

test('the session of one family cannot reach another on any route', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, admin, ids, phA, phB } = await arrange(testApp, connection);
  const tokenA = await makeToken(admin, phA);
  const tokenB = await makeToken(admin, phB);
  const a = await open(request, tokenA);
  const b = await open(request, tokenB);
  expect(await childIds(request, a)).toEqual([ids.hocVienA]);
  expect(await childIds(request, b)).toEqual([ids.hocVienB]);

  // The one door to a child: another family's child answers exactly what a student that does not exist answers.
  const session = await readSession(q, a.slice(a.indexOf('=') + 1));
  expect(session?.phuHuynhIds).toEqual([phA]);
  await expect(requireChild(q, session!, ids.hocVienA)).resolves.toMatchObject({
    id: ids.hocVienA,
  });
  const refusal = async (id: number) => {
    const error = await requireChild(q, session!, id).then(
      () => undefined,
      (thrown: unknown) => thrown as Record<string, unknown>,
    );
    return {
      status: error?.status,
      reason: error?.reason,
      message: error?.message,
      metadata: error?.metadata,
    };
  };
  const otherFamily = await refusal(ids.hocVienB);
  expect(otherFamily.reason).toBe('EDU_PORTAL_CHILD_NOT_FOUND');
  expect(await refusal(987_654)).toEqual(otherFamily);

  // No route takes an id of anybody: naming one is refused, in the body or in the address.
  for (const path of [
    '/congPhuHuynh/tongQuan',
    '/congPhuHuynh/dangXuat',
    '/congPhuHuynh/moLink',
  ])
    for (const extra of [
      { hocVienId: ids.hocVienB },
      { phuHuynhId: phB },
      { phuHuynhIds: [phB] },
    ]) {
      const response = await send(
        request,
        path,
        path.endsWith('moLink') ? { token: tokenA, ...extra } : extra,
        a,
      );
      expect({ path, extra, status: response.status }).toEqual({
        path,
        extra,
        status: 400,
      });
    }
  const inAddress = await send(
    request,
    `/congPhuHuynh/tongQuan?phuHuynhId=${phB}&hocVienId=${ids.hocVienB}`,
    {},
    a,
  );
  expect((await dataOf(inAddress)).con.map((c: any) => c.id)).toEqual([
    ids.hocVienA,
  ]);

  // A parent session is not a user: no staff route, and no record API, takes it.
  for (const path of [
    '/congPhuHuynh/taoLink',
    '/congPhuHuynh/thuHoi',
    '/congPhuHuynh/danhSach',
    '/hocVien/hoSo360',
    '/hocVien/findMany',
    '/phuHuynh/findMany',
  ])
    expect([
      path,
      (await send(request, path, { phuHuynhId: phB }, a)).status,
    ]).toEqual([path, 401]);

  // Made-up cookies: a random token, the link token, a stored hash. All answer what no cookie answers.
  const name = a.slice(0, a.indexOf('='));
  const nothing = await answerOf(await overview(request));
  expect(nothing.status).toBe(401);
  const hashOfB = String(
    (
      await q
        .selectFrom('eduPhienPhuHuynh')
        .select('tokenHash')
        .where('tokenHash', '=', hashToken(b.slice(b.indexOf('=') + 1)))
        .executeTakeFirstOrThrow()
    ).tokenHash,
  );
  for (const forged of [newToken(), tokenB, hashOfB, '1', ''])
    expect(
      await answerOf(await overview(request, `${name}=${forged}`)),
    ).toEqual(nothing);

  // A session row tampered to name the other parent too still sees only the parent of its link.
  await q
    .updateTable('eduPhienPhuHuynh')
    .set({ phuHuynhIds: JSON.stringify([phA, phB]) })
    .where('tokenHash', '=', hashToken(a.slice(a.indexOf('=') + 1)))
    .execute();
  expect(await childIds(request, a)).toEqual([ids.hocVienA]);
});

test('removing the tie between a parent and a child removes access at once', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, admin, ids, phA } = await arrange(testApp, connection);
  const a = await open(request, await makeToken(admin, phA));
  expect(await childIds(request, a)).toEqual([ids.hocVienA]);
  const session = await readSession(q, a.slice(a.indexOf('=') + 1));

  await q
    .deleteFrom('eduHocVienPhuHuynh')
    .where('phuHuynhId', '=', phA)
    .execute();

  expect(await childIds(request, a)).toEqual([]);
  // Even a session read before the removal no longer reaches the child.
  await expect(requireChild(q, session!, ids.hocVienA)).rejects.toMatchObject({
    reason: 'EDU_PORTAL_CHILD_NOT_FOUND',
  });
});

test('a wrong, expired, revoked or replaced link give the same 404, and end their sessions', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, admin, phA, phB } = await arrange(testApp, connection);
  const answers: unknown[] = [];
  const tryOpen = async (token: string) =>
    answers.push(
      await answerOf(await send(request, '/congPhuHuynh/moLink', { token })),
    );

  await tryOpen(newToken());
  await tryOpen('short');
  await tryOpen('');

  // Replaced: a new link ends the one before and the session opened from it.
  const first = await makeToken(admin, phA);
  const firstSession = await open(request, first);
  const second = await makeToken(admin, phA);
  await tryOpen(first);
  expect((await overview(request, firstSession)).status).toBe(401);

  // Expired: the link, and with it a session that had not run out itself.
  const secondSession = await open(request, second);
  await q
    .updateTable('eduLinkPhuHuynh')
    .set({ hetHan: new Date(Date.now() - 1000) })
    .where('tokenHash', '=', hashToken(second))
    .execute();
  await tryOpen(second);
  expect((await overview(request, secondSession)).status).toBe(401);

  // Revoked by the staff; the other family is not touched.
  const third = await makeToken(admin, phA);
  const thirdSession = await open(request, third);
  const other = await open(request, await makeToken(admin, phB));
  expect(
    await dataOf(
      await post(admin, '/congPhuHuynh/thuHoi', { phuHuynhId: phA }),
    ),
  ).toEqual({ soLink: 1, soPhien: 1 });
  await tryOpen(third);
  expect((await overview(request, thirdSession)).status).toBe(401);
  expect((await overview(request, other)).status).toBe(200);

  expect(answers).toHaveLength(6);
  expect(answers[0]).toMatchObject({
    status: 404,
    error: { reason: 'EDU_PORTAL_LINK_UNAVAILABLE' },
  });
  for (const answer of answers) expect(answer).toEqual(answers[0]);
});

test('an expired session and a signed-out one open nothing', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, admin, phA } = await arrange(testApp, connection);
  const token = await makeToken(admin, phA);

  const expiring = await open(request, token);
  await q
    .updateTable('eduPhienPhuHuynh')
    .set({ hetHan: new Date(Date.now() - 1000) })
    .allowAllRows()
    .execute();
  expect((await overview(request, expiring)).status).toBe(401);

  const here = await open(request, token);
  const there = await open(request, token);
  const out = await send(request, '/congPhuHuynh/dangXuat', {}, here);
  expect(out.status).toBe(200);
  expect(portalSetCookie(out)).toMatch(/Max-Age=0/iu);
  expect(portalSetCookie(out)).toMatch(
    /;\s*Path=[^;]*\/api\/congPhuHuynh(;|$)/iu,
  );
  expect((await overview(request, here)).status).toBe(401);
  // Signing out is for this browser only; signing out without a session is quietly fine.
  expect((await overview(request, there)).status).toBe(200);
  expect((await send(request, '/congPhuHuynh/dangXuat', {})).status).toBe(200);
});

test('a merged parent keeps no access through the old link', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, admin, ids, phA, phB } = await arrange(testApp, connection);
  const tokenA = await makeToken(admin, phA);
  const a = await open(request, tokenA);
  const b = await open(request, await makeToken(admin, phB));

  process.env.EDU_PARENT_MERGE = '1';
  const preview = await dataOf(
    await post(admin, '/gopTrung/xemTruoc', { giuId: phB, boId: phA }),
  );
  const merged = await post(admin, '/gopTrung/gop', {
    giuId: phB,
    boId: phA,
    phienBan: preview.phienBan,
    xacNhanMa: 'PH-A',
  });
  delete process.env.EDU_PARENT_MERGE;
  expect(merged.status).toBe(200);

  expect((await overview(request, a)).status).toBe(401);
  const reopened = await send(request, '/congPhuHuynh/moLink', {
    token: tokenA,
  });
  expect(reopened.status).toBe(404);
  expect(await reasonOf(reopened)).toBe('EDU_PORTAL_LINK_UNAVAILABLE');
  // The parent kept is signed out too: after a wrong merge an open session would show another family's child.
  expect((await overview(request, b)).status).toBe(401);
  // A link made after the merge shows both children; no new link can be made for the merged one.
  const after = await open(request, await makeToken(admin, phB));
  expect(await childIds(request, after)).toEqual([ids.hocVienA, ids.hocVienB]);
  const refused = await post(admin, '/congPhuHuynh/taoLink', {
    phuHuynhId: phA,
  });
  expect(await reasonOf(refused)).toBe('EDU_PARENT_IS_MERGED');

  // Even a link nobody revoked (a row marked merged some other way) opens nothing.
  await q
    .updateTable('eduLinkPhuHuynh')
    .set({ thuHoiLuc: null })
    .where('phuHuynhId', '=', phA)
    .execute();
  await q
    .updateTable('eduPhienPhuHuynh')
    .set({ thuHoiLuc: null })
    .allowAllRows()
    .execute();
  expect((await overview(request, a)).status).toBe(401);
  expect(
    (await send(request, '/congPhuHuynh/moLink', { token: tokenA })).status,
  ).toBe(404);
});

test('a child added to a parent that has a link always ends it, whoever adds the child', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, admin, managerA, ids, phA, phB, parent } = await arrange(
    testApp,
    connection,
  );
  const student = async (ma: string) => {
    await q
      .insertInto('eduHocVien')
      .values({
        ma,
        hoTen: `Học viên ${ma}`,
        namSinh: 2017,
        levelKey: 'tot',
        levelOrder: 1,
        lopId: ids.lopA,
        coSoId: ids.coSoA,
      })
      .execute();
    return idByMa({ query: q }, 'eduHocVien', ma);
  };
  const add = (
    session: Arranged['admin'],
    hocVienId: number,
    soDienThoai: string,
  ) =>
    post(session, '/phuHuynh/taoMoi', {
      hocVienId,
      hoTen: 'Phụ huynh nhập tay',
      soDienThoai,
      quanHe: 'me',
    });
  // A parent with a child at each branch: the manager of A sees the record, but not the child at B.
  const both = await parent('PH-HAI', '0911000003', [
    ids.hocVienA,
    ids.hocVienB,
  ]);
  const hidden = await open(request, await makeToken(admin, both));
  const own = await open(request, await makeToken(admin, phA));
  const other = await open(request, await makeToken(admin, phB));

  const added = await add(
    managerA.session,
    await student('HS-A2'),
    '0911000003',
  );
  expect(added.status).toBe(201);
  expect(await dataOf(added)).toMatchObject({
    id: both,
    thuHoiLinkCong: true,
  });
  expect((await overview(request, hidden)).status).toBe(401);

  // Seeing every child of the parent proves nothing: two families can share one phone number.
  const second = await student('HS-A3');
  const seenAll = await add(managerA.session, second, '0911000001');
  expect(seenAll.status).toBe(201);
  expect(await dataOf(seenAll)).toMatchObject({
    id: phA,
    thuHoiLinkCong: true,
  });
  expect((await overview(request, own)).status).toBe(401);
  // Another family keeps its link.
  expect((await overview(request, other)).status).toBe(200);

  // No live link left: nothing to end, nothing to tell.
  const third = await student('HS-A4');
  const nothing = await add(admin, third, '0911000001');
  expect(nothing.status).toBe(201);
  expect(await dataOf(nothing)).not.toHaveProperty('thuHoiLinkCong');
  const renewed = await open(request, await makeToken(admin, phA));
  expect(await childIds(request, renewed)).toEqual([
    ids.hocVienA,
    second,
    third,
  ]);
});

test('an imported row that ties a child to a parent with a link ends it and says so', async ({
  testApp,
  connection,
  request,
}) => {
  const { admin, phA, phB } = await arrange(testApp, connection);
  const own = await open(request, await makeToken(admin, phA));
  const other = await open(request, await makeToken(admin, phB));
  const csv = [
    IMPORT_COLUMNS.join(','),
    'Học viên Nhập 01,2016,CS-A,,tot,Phụ huynh Nhập 01,0911000001,,me',
  ].join('\r\n');

  const imported = await post(admin, '/hocVien/nhapCsv/xacNhan', { csv });
  expect(imported.status).toBe(200);
  expect(await dataOf(imported)).toMatchObject({
    written: 1,
    soLinkThuHoi: 1,
  });
  expect((await overview(request, own)).status).toBe(401);
  expect((await overview(request, other)).status).toBe(200);
});

test('the command-line import ends the link of a parent it gives another child, and of nobody else', async ({
  testApp,
  connection,
  request,
}) => {
  const { admin, phA, phB } = await arrange(testApp, connection);
  const own = await open(request, await makeToken(admin, phA));
  const other = await open(request, await makeToken(admin, phB));
  const database = testApp.application.container.resolve(databaseManagerToken);
  const csv = [
    IMPORT_COLUMNS.join(','),
    'Học viên Nhập 01,2016,CS-A,,tot,Phụ huynh Nhập 01,0911000001,,me',
    // A parent the file creates has no link to end.
    'Học viên Nhập 02,2016,CS-A,,tot,Phụ huynh Nhập 02,0911000009,,me',
  ].join('\r\n');

  // A dry run changes nothing.
  await importStudents(database, csv, { dryRun: true });
  expect((await overview(request, own)).status).toBe(200);

  expect(await importStudents(database, csv, { dryRun: false })).toMatchObject({
    written: 2,
    soLinkThuHoi: 1,
  });
  expect((await overview(request, own)).status).toBe(401);
  expect((await overview(request, other)).status).toBe(200);
});

test('a restore that brings a child back to a parent ends the link, and no other', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, admin, ids, phA, phB } = await arrange(testApp, connection);
  const tie = await q
    .selectFrom('eduHocVienPhuHuynh')
    .selectAll()
    .where('phuHuynhId', '=', phA)
    .executeTakeFirstOrThrow();
  await q.deleteFrom('eduHocVienPhuHuynh').where('id', '=', tie.id).execute();
  // Made while the parent has no child tied: a link inserted by hand, as `taoLink` refuses a parent without one.
  const token = newToken();
  await q
    .insertInto('eduLinkPhuHuynh')
    .values({
      phuHuynhId: phA,
      tokenHash: hashToken(token),
      soDienThoaiHash: phoneStamp(hashToken(token), '0911000001'),
      hetHan: new Date(Date.now() + DAY),
      soLanMo: 0,
      nguoiTaoId: 'test',
      createdAt: new Date(),
    })
    .execute();
  const own = await open(request, token);
  const other = await open(request, await makeToken(admin, phB));
  expect(await childIds(request, own)).toEqual([]);
  const restore = (extra: object) =>
    post(admin, '/heThong/backup/importJson', {
      data: { eduHocVienPhuHuynh: [tie] },
      xacNhan: 'XAC_NHAN_KHOI_PHUC',
      ...extra,
    });

  // Only counting changes nothing.
  expect((await restore({ chiKiemTra: true })).status).toBe(200);
  expect((await overview(request, own)).status).toBe(200);

  const restored = await restore({});
  expect(restored.status).toBe(200);
  expect(await dataOf(restored)).toMatchObject({ moi: 1, soLinkThuHoi: 1 });
  expect((await overview(request, own)).status).toBe(401);
  expect((await overview(request, other)).status).toBe(200);

  // Restoring again adds nothing, so nothing ends: a new link survives.
  const renewed = await open(request, await makeToken(admin, phA));
  expect(await childIds(request, renewed)).toEqual([ids.hocVienA]);
  expect(await dataOf(await restore({}))).toMatchObject({
    moi: 0,
    soLinkThuHoi: 0,
  });
  expect((await overview(request, renewed)).status).toBe(200);
});

test('a merge and a new link never run at the same time', async ({
  testApp,
  connection,
}) => {
  const { admin, phA, phB } = await arrange(testApp, connection);
  process.env.EDU_PARENT_MERGE = '1';
  const preview = await dataOf(
    await post(admin, '/gopTrung/xemTruoc', { giuId: phB, boId: phA }),
  );
  const concurrency = testApp.application.container.resolve(
    concurrencyServiceToken,
  );
  let release!: () => void;
  let taken!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  const started = new Promise<void>((resolve) => (taken = resolve));
  // Somebody holds the portal lock, as a link being made does.
  const holder = withPortalLock(concurrency, () => {
    taken();
    return held;
  });
  await started;
  let merged = false;
  const merging = post(admin, '/gopTrung/gop', {
    giuId: phB,
    boId: phA,
    phienBan: preview.phienBan,
    xacNhanMa: 'PH-A',
  }).then((response) => {
    merged = true;
    return response;
  });
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(merged).toBe(false);
  release();
  await holder;
  expect((await merging).status).toBe(200);
  delete process.env.EDU_PARENT_MERGE;
});

test('openings at the same moment are all counted', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, admin, phA } = await arrange(testApp, connection);
  const token = await makeToken(admin, phA);
  await Promise.all(Array.from({ length: 5 }, () => open(request, token)));
  const link = await q
    .selectFrom('eduLinkPhuHuynh')
    .select('soLanMo')
    .where('tokenHash', '=', hashToken(token))
    .executeTakeFirstOrThrow();
  expect(Number(link.soLanMo)).toBe(5);
});

test('only who may, over their own branch, makes, sees and revokes links', async ({
  testApp,
  connection,
  request,
}) => {
  const { admin, hlvA, managerA, accountant, ids, phA, phB, parent } =
    await arrange(testApp, connection);
  const paths = [
    ['/congPhuHuynh/taoLink', { phuHuynhId: phA }],
    ['/congPhuHuynh/thuHoi', { phuHuynhId: phA }],
    ['/congPhuHuynh/danhSach', {}],
  ] as const;
  for (const [path, body] of paths) {
    expect((await send(request, path, body)).status).toBe(401);
    expect((await post(hlvA.session, path, body)).status).toBe(403);
  }
  // The accountant only reads.
  for (const [path, body] of paths)
    expect([path, (await post(accountant.session, path, body)).status]).toEqual(
      [path, path.endsWith('danhSach') ? 200 : 403],
    );

  // The manager of branch A: nothing about a family of branch B.
  await makeToken(admin, phB);
  await makeToken(managerA.session, phA);
  for (const path of ['/congPhuHuynh/taoLink', '/congPhuHuynh/thuHoi']) {
    const response = await post(managerA.session, path, { phuHuynhId: phB });
    expect(response.status).toBe(404);
    expect(await reasonOf(response)).toBe('EDU_PARENT_NOT_FOUND');
  }
  for (const body of [{}, { phuHuynhIds: [phA, phB] }]) {
    const list = await dataOf(
      await post(managerA.session, '/congPhuHuynh/danhSach', body),
    );
    expect(list.link.map((row: any) => row.phuHuynhId)).toEqual([phA]);
  }

  // A parent with a child at each branch: a link would show both, so the manager of one cannot make it.
  const both = await parent('PH-HAI', '0911000003', [
    ids.hocVienA,
    ids.hocVienB,
  ]);
  const refused = await post(managerA.session, '/congPhuHuynh/taoLink', {
    phuHuynhId: both,
  });
  expect(refused.status).toBe(400);
  expect(await reasonOf(refused)).toBe('EDU_PORTAL_OTHER_BRANCH');
  await makeToken(admin, both);

  const nobody = await parent('PH-KHONG', '0911000004', []);
  const empty = await post(admin, '/congPhuHuynh/taoLink', {
    phuHuynhId: nobody,
  });
  expect(await reasonOf(empty)).toBe('EDU_PORTAL_NO_CHILD');
});

test('guessing is limited, and a forged forwarding header changes nothing', async ({
  testApp,
  connection,
  request,
}) => {
  const { admin, phA } = await arrange(testApp, connection);
  const token = await makeToken(admin, phA);
  const cookie = await open(request, token);
  const cookieName = cookie.slice(0, cookie.indexOf('='));
  resetPortalLimits();
  const statuses: number[] = [];
  for (let i = 0; i < 20; i += 1)
    statuses.push(
      (await send(request, '/congPhuHuynh/moLink', { token: newToken() }))
        .status,
    );
  expect(statuses.every((status) => status === 404)).toBe(true);
  const limited = await send(
    request,
    '/congPhuHuynh/moLink',
    { token: newToken() },
    undefined,
    { 'x-forwarded-for': '203.0.113.7' },
  );
  expect(limited.status).toBe(429);
  expect(await reasonOf(limited)).toBe('EDU_PORTAL_RATE_LIMITED');
  // Guessing session cookies spends the same budget.
  expect((await overview(request, `${cookieName}=${newToken()}`)).status).toBe(
    429,
  );
  // The real family, behind the same address, still gets in.
  expect((await overview(request, cookie)).status).toBe(200);

  // One link cannot be opened without end either.
  resetPortalLimits();
  const opens: number[] = [];
  for (let i = 0; i < 31; i += 1)
    opens.push((await send(request, '/congPhuHuynh/moLink', { token })).status);
  expect(opens.slice(0, 30).every((status) => status === 200)).toBe(true);
  expect(opens[30]).toBe(429);

  // A body larger than a token ever needs is refused.
  expect(
    (
      await send(request, '/congPhuHuynh/moLink', {
        token: 'a'.repeat(2000),
      })
    ).status,
  ).toBe(413);
  // No token goes in an address.
  expect(
    (await request(`/congPhuHuynh/moLink/${token}`, { method: 'GET' })).status,
  ).toBe(404);
});

test('deleting a parent removes their links and sessions', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, admin, phA, phB } = await arrange(testApp, connection);
  const a = await open(request, await makeToken(admin, phA));
  await open(request, await makeToken(admin, phB));
  await q
    .deleteFrom('eduHocVienPhuHuynh')
    .where('phuHuynhId', '=', phA)
    .execute();
  expect((await post(admin, '/phuHuynh/xoa', { id: phA })).status).toBe(200);
  expect((await overview(request, a)).status).toBe(401);
  expect(
    (await q.selectFrom('eduLinkPhuHuynh').select('phuHuynhId').execute()).map(
      (row: any) => Number(row.phuHuynhId),
    ),
  ).toEqual([phB]);
  expect(
    await q.selectFrom('eduPhienPhuHuynh').select('id').execute(),
  ).toHaveLength(1);
});

test('the nightly clean-up removes only what ended long ago', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, admin, phA, phB } = await arrange(testApp, connection);
  await open(request, await makeToken(admin, phA));
  const b = await open(request, await makeToken(admin, phB));
  await post(admin, '/congPhuHuynh/thuHoi', { phuHuynhId: phA });
  const manager = testApp.application.container.resolve(databaseManagerToken);

  expect(await purgeOldPortalAccess(manager)).toEqual({
    soLink: 0,
    soPhien: 0,
  });
  const later = new Date(Date.now() + (PORTAL_LINK_KEEP_DAYS + 1) * DAY);
  expect(await purgeOldPortalAccess(manager, later)).toEqual({
    soLink: 1,
    soPhien: 1,
  });
  expect(
    await q.selectFrom('eduLinkPhuHuynh').select('id').execute(),
  ).toHaveLength(1);
  expect((await overview(request, b)).status).toBe(200);
});

test('a backup never carries a link or a session', async ({
  testApp,
  connection,
  request,
}) => {
  const { admin, phA } = await arrange(testApp, connection);
  const token = await makeToken(admin, phA);
  await open(request, token);
  for (const table of ['eduLinkPhuHuynh', 'eduPhienPhuHuynh']) {
    expect(BACKUP_TABLES as readonly string[]).not.toContain(table);
    expect(Object.keys(BACKUP_EXCLUDED_TABLES)).toContain(table);
  }
  const backup = await post(admin, '/heThong/backup/exportJson', {});
  expect(backup.status).toBe(200);
  const file = await backup.text();
  expect(file).not.toContain(hashToken(token));
  expect(file).not.toContain('eduLinkPhuHuynh');
  expect(file).not.toContain('eduPhienPhuHuynh');
});

test('turned off while running, every portal path answers as if it did not exist', async ({
  testApp,
  connection,
  request,
}) => {
  const { admin, phA } = await arrange(testApp, connection);
  const token = await makeToken(admin, phA);
  const cookie = await open(request, token);
  process.env.EDU_PARENT_PORTAL = '';
  try {
    for (const [path, response] of [
      [
        '/congPhuHuynh/moLink',
        await send(request, '/congPhuHuynh/moLink', { token }),
      ],
      ['/congPhuHuynh/tongQuan', await overview(request, cookie)],
      [
        '/congPhuHuynh/dangXuat',
        await send(request, '/congPhuHuynh/dangXuat', {}, cookie),
      ],
      [
        '/congPhuHuynh/taoLink',
        await post(admin, '/congPhuHuynh/taoLink', { phuHuynhId: phA }),
      ],
      [
        '/congPhuHuynh/thuHoi',
        await post(admin, '/congPhuHuynh/thuHoi', { phuHuynhId: phA }),
      ],
      [
        '/congPhuHuynh/danhSach',
        await post(admin, '/congPhuHuynh/danhSach', {}),
      ],
    ] as const) {
      expect(response.headers.get('x-robots-tag')).toBeNull();
      expect(portalSetCookie(response)).toBe('');
      expect(await answerOf(response)).toEqual({
        status: 404,
        error: {
          code: 404,
          status: 'NOT_FOUND',
          reason: 'ROUTE_NOT_FOUND',
          domain: 'app',
          message: `No API route matches POST /api${path}.`,
        },
      });
    }
  } finally {
    process.env.EDU_PARENT_PORTAL = '1';
  }
});

test('a link opens only with the last four digits, and five wrong answers lock it for a while', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, admin, ids, phA } = await arrange(testApp, connection);
  const token = await makeToken(admin, phA);
  const answer = (bonSo?: string, cookie?: string) =>
    send(
      request,
      '/congPhuHuynh/moLink',
      // `bonSo` is always named, so the test helper does not fill it in.
      { token, bonSo },
      cookie,
    );

  // Without the digits: no session, nothing about the child.
  const bare = await send(request, '/congPhuHuynh/moLink', {
    token,
    bonSo: undefined,
  });
  expect(bare.status).toBe(400);
  expect(await reasonOf(bare)).toBe('EDU_PORTAL_DIGITS_REQUIRED');
  expect(portalSetCookie(bare)).toBe('');

  // Four wrong answers are refused; the fifth locks the link, even against the right one.
  for (let turn = 1; turn <= 4; turn += 1)
    expect(await reasonOf(await answer('9999'))).toBe(
      'EDU_PORTAL_DIGITS_WRONG',
    );
  const fifth = await answer('9999');
  expect(fifth.status).toBe(429);
  expect(await reasonOf(fifth)).toBe('EDU_PORTAL_DIGITS_LOCKED');
  expect(await reasonOf(await answer('0001'))).toBe('EDU_PORTAL_DIGITS_LOCKED');
  expect(await q.selectFrom('eduPhienPhuHuynh').select('id').execute()).toEqual(
    [],
  );

  // The link was not revoked: once the 15 minutes are over it opens.
  const stored = await q
    .selectFrom('eduLinkPhuHuynh')
    .select(['khoaDen', 'thuHoiLuc'])
    .executeTakeFirstOrThrow();
  expect(stored.thuHoiLuc).toBeNull();
  const wait = new Date(stored.khoaDen).getTime() - Date.now();
  expect(wait).toBeGreaterThan(14 * 60_000);
  expect(wait).toBeLessThanOrEqual(15 * 60_000);
  await q
    .updateTable('eduLinkPhuHuynh')
    .set({ khoaDen: new Date(Date.now() - 1000) })
    .allowAllRows()
    .execute();
  const opened = await answer('0001');
  expect(opened.status).toBe(200);
  const cookie = portalSetCookie(opened).split(';')[0]!;
  expect(await childIds(request, cookie)).toEqual([ids.hocVienA]);

  // The same browser opens the link again without being asked.
  expect((await answer(undefined, cookie)).status).toBe(200);

  // A new number on the parent record ends the link and its sessions, however it was changed.
  await q
    .updateTable('eduPhuHuynh')
    .set({ soDienThoai: '0911000099' })
    .where('id', '=', phA)
    .execute();
  expect((await overview(request, cookie)).status).toBe(401);
  expect((await answer('0099')).status).toBe(404);
  expect((await answer('0001')).status).toBe(404);
  const list = await dataOf(await post(admin, '/congPhuHuynh/danhSach', {}));
  expect(list.link).toEqual([
    expect.objectContaining({ phuHuynhId: phA, trangThai: 'thu_hoi' }),
  ]);

  // No valid number, no link.
  for (const soDienThoai of ['', '12345', '0911000001 / 0911000002']) {
    await q
      .updateTable('eduPhuHuynh')
      .set({ soDienThoai })
      .where('id', '=', phA)
      .execute();
    const refused = await post(admin, '/congPhuHuynh/taoLink', {
      phuHuynhId: phA,
    });
    expect(await reasonOf(refused)).toBe('EDU_PORTAL_PHONE_REQUIRED');
  }
});
