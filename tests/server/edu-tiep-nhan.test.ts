import { describe, expect, it } from 'vitest';

import { createRateLimiter } from '../../server/edu/gioi-han.js';
import { landingPath } from '../../server/edu/tiep-nhan.js';
import {
  adminSession,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// The intake gate (D2-03a). Every name and phone is made up.

const GATE = '/tiepNhan/dangKy';
const SECRET = 'test-intake-secret-value';

describe('the helpers of the gate', () => {
  it('keeps only the path of a landing page', () => {
    expect(landingPath('https://dsc.edu.vn/dang-ky?utm_source=x#top')).toBe(
      '/dang-ky',
    );
    expect(landingPath('/dang-ky?phone=0900000000')).toBe('/dang-ky');
    expect(landingPath('dang-ky')).toBe('/dang-ky');
    expect(landingPath('https://dsc.edu.vn')).toBe('/');
    expect(landingPath('')).toBeNull();
    expect(landingPath(undefined)).toBeNull();
  });

  it('lets a key through up to the limit inside the window, then again after it', () => {
    const limiter = createRateLimiter(2, 1000);
    expect(limiter.hit('a', 0)).toBe(true);
    expect(limiter.hit('a', 10)).toBe(true);
    expect(limiter.hit('a', 20)).toBe(false);
    expect(limiter.hit('b', 20)).toBe(true);
    expect(limiter.hit('a', 1500)).toBe(true);
  });
});

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'tn-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'tn-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'tn-ql-a',
    'edu_quan_ly_co_so',
  );
  return seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
}

async function withEnv<T>(
  values: Record<string, string | undefined>,
  run: () => Promise<T>,
): Promise<T> {
  const before: Record<string, string | undefined> = {};
  for (const [name, value] of Object.entries(values)) {
    before[name] = process.env[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  try {
    return await run();
  } finally {
    for (const [name, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

type Req = (path: string, init: RequestInit) => Promise<Response>;

const send = (
  request: Req,
  body: Record<string, unknown>,
  headers: Record<string, string> = { 'x-edu-intake-token': SECRET },
  path = GATE,
) =>
  request(path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      ...headers,
    },
    body: JSON.stringify(body),
  });

const form = (n: string, extra: Record<string, unknown> = {}) => ({
  hoTen: `Phụ huynh Mẫu ${n}`,
  soDienThoai: `09${n.padStart(8, '0')}`,
  coSoMa: 'CS-A',
  dongY: true,
  clientIp: `10.0.0.${n}`,
  ...extra,
});

test('the gate is refused without a configured secret and without the right one', async ({
  testApp,
  connection,
  request,
}) => {
  await setup(testApp, connection);
  await withEnv({ EDU_INTAKE_TOKEN: undefined }, async () => {
    expect((await send(request, form('11'))).status).toBe(403);
  });
  await withEnv({ EDU_INTAKE_TOKEN: SECRET }, async () => {
    expect((await send(request, form('12'), {})).status).toBe(401);
    expect(
      (await send(request, form('12'), { 'x-edu-intake-token': 'wrong' }))
        .status,
    ).toBe(401);
    // A secret in the address is not read.
    expect(
      (await send(request, form('12'), {}, `${GATE}?token=${SECRET}`)).status,
    ).toBe(401);
  });
  expect(
    await connection.query.selectFrom('eduLienHe').select('id').execute(),
  ).toHaveLength(0);
});

test('a bot, a missing consent and a bad phone write nothing', async ({
  testApp,
  connection,
  request,
}) => {
  await setup(testApp, connection);
  await withEnv({ EDU_INTAKE_TOKEN: SECRET }, async () => {
    const bot = await send(request, form('21', { website: 'http://spam' }));
    expect(bot.status).toBe(200);
    expect(await bot.json()).toMatchObject({ data: { ok: true } });
    expect((await send(request, form('22', { dongY: false }))).status).toBe(
      400,
    );
    const noConsent = form('23') as Record<string, unknown>;
    delete noConsent.dongY;
    expect((await send(request, noConsent)).status).toBe(400);
    expect(
      (await send(request, form('24', { soDienThoai: '12' }))).status,
    ).toBe(400);
    expect((await send(request, form('25', { hoTen: '' }))).status).toBe(400);
  });
  expect(
    await connection.query.selectFrom('eduLienHe').select('id').execute(),
  ).toHaveLength(0);
});

test('a registration is stored with its source, marks, landing path and consent', async ({
  testApp,
  connection,
  request,
}) => {
  await setup(testApp, connection);
  await withEnv({ EDU_INTAKE_TOKEN: SECRET }, async () => {
    const response = await send(
      request,
      form('31', {
        nguon: 'facebook',
        utmSource: 'fb',
        utmCampaign: 'he-2027',
        trangDich: 'https://dsc.edu.vn/dang-ky?phone=0912345678',
        phienBanDieuKhoan: '2026-12',
        ghiChu: 'Con 7 tuổi',
        khoaTiepNhan: 'form-31',
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { ok: true } });
  });
  const rows = await connection.query
    .selectFrom('eduLienHe')
    .selectAll()
    .execute();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    nguon: 'facebook',
    kenh: 'facebook',
    utmSource: 'fb',
    utmCampaign: 'he-2027',
    trangDich: '/dang-ky',
    phienBanDieuKhoan: '2026-12',
    khoaTiepNhan: 'form-31',
    trangThai: 'moi',
    ghiChu: '[Web] Con 7 tuổi',
  });
  expect(rows[0]?.chapNhanLienHeLuc).toBeTruthy();
  // The visitor's address is used to count and is kept nowhere.
  expect(JSON.stringify(rows[0])).not.toContain('10.0.0.31');
});

test('a resend with the same key changes nothing, and the same family is one contact with one more talk', async ({
  testApp,
  connection,
  request,
}) => {
  await setup(testApp, connection);
  await withEnv({ EDU_INTAKE_TOKEN: SECRET }, async () => {
    const first = form('41', { khoaTiepNhan: 'k-41-a' });
    expect((await send(request, first)).status).toBe(200);
    expect((await send(request, first)).status).toBe(200);
    expect(
      await connection.query.selectFrom('eduLienHe').select('id').execute(),
    ).toHaveLength(1);
    expect(
      await connection.query.selectFrom('eduTuongTac').select('id').execute(),
    ).toHaveLength(0);

    // Same phone and branch, another key: no second contact, one incoming talk and the call-back is today.
    const again = { ...first, khoaTiepNhan: 'k-41-b' };
    expect((await send(request, again)).status).toBe(200);
    expect((await send(request, again)).status).toBe(200);
  });
  expect(
    await connection.query.selectFrom('eduLienHe').select('id').execute(),
  ).toHaveLength(1);
  const talks = await connection.query
    .selectFrom('eduTuongTac')
    .select(['chieu', 'ketQua', 'nguoiGhiId', 'lienHeId'])
    .execute();
  expect(talks).toHaveLength(1);
  expect(talks[0]).toMatchObject({
    chieu: 'den',
    nguoiGhiId: 'system:tiep-nhan',
  });
});

test('100 requests with one phone make one contact and the rest are throttled', async ({
  testApp,
  connection,
  request,
}) => {
  await setup(testApp, connection);
  const statuses: number[] = [];
  await withEnv({ EDU_INTAKE_TOKEN: SECRET }, async () => {
    for (let i = 0; i < 100; i += 1) {
      statuses.push(
        (await send(request, form('51', { clientIp: `10.1.${i}.1` }))).status,
      );
    }
  });
  expect(statuses.filter((s) => s === 200).length).toBeGreaterThan(0);
  expect(statuses.filter((s) => s === 429).length).toBeGreaterThan(0);
  expect(statuses.every((s) => s === 200 || s === 429)).toBe(true);
  expect(
    await connection.query.selectFrom('eduLienHe').select('id').execute(),
  ).toHaveLength(1);
});

test('one client address is throttled across phones', async ({
  testApp,
  connection,
  request,
}) => {
  await setup(testApp, connection);
  const statuses: number[] = [];
  await withEnv({ EDU_INTAKE_TOKEN: SECRET }, async () => {
    for (let i = 0; i < 40; i += 1) {
      statuses.push(
        (
          await send(
            request,
            form(String(600 + i), { clientIp: '203.0.113.9' }),
          )
        ).status,
      );
    }
  });
  expect(statuses.slice(0, 30).every((s) => s === 200)).toBe(true);
  expect(statuses.slice(30).every((s) => s === 429)).toBe(true);
});

test('the branch is named by its code; with none named the default is used, and with no default the request is refused', async ({
  testApp,
  connection,
  request,
}) => {
  const ids = await setup(testApp, connection);
  await withEnv({ EDU_INTAKE_TOKEN: SECRET }, async () => {
    const unknown = await send(request, form('71', { coSoMa: 'CS-NOPE' }));
    expect(unknown.status).toBe(400);
    const none = form('72') as Record<string, unknown>;
    delete none.coSoMa;
    expect((await send(request, none)).status).toBe(400);
    // The old way of naming a branch, by id, is not accepted.
    expect((await send(request, { ...none, coSoId: ids.coSoB })).status).toBe(
      400,
    );
  });
  await withEnv(
    { EDU_INTAKE_TOKEN: SECRET, EDU_INTAKE_DEFAULT_CO_SO: 'CS-B' },
    async () => {
      const none = form('73') as Record<string, unknown>;
      delete none.coSoMa;
      expect((await send(request, none)).status).toBe(200);
    },
  );
  const rows = await connection.query
    .selectFrom('eduLienHe')
    .select('coSoId')
    .execute();
  expect(rows).toHaveLength(1);
  expect(Number(rows[0]?.coSoId)).toBe(ids.coSoB);
});

test('the old CRM webhook goes through the same service and keeps working without a consent', async ({
  testApp,
  connection,
  request,
}) => {
  await setup(testApp, connection);
  await withEnv({ EDU_CRM_WEBHOOK_TOKEN: 'crm-secret-for-alias' }, async () => {
    const call = () =>
      send(
        request,
        { hoTen: 'Phụ huynh Mẫu CRM', soDienThoai: '0900000881' },
        { 'x-crm-token': 'crm-secret-for-alias' },
        '/edu/crm/lead-sync',
      );
    expect((await call()).status).toBe(200);
    expect((await call()).status).toBe(200);
  });
  const rows = await connection.query
    .selectFrom('eduLienHe')
    .select(['nguon', 'kenh', 'chapNhanLienHeLuc', 'ghiChu'])
    .execute();
  // The second call is the same family: still one contact.
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    nguon: 'nococrm',
    kenh: 'nococrm',
    chapNhanLienHeLuc: null,
    ghiChu: '[NocoCRM Đồng bộ]',
  });
});

const PUBLIC = '/tiepNhan/dangKyCongKhai';
const publicForm = (n: string, extra: Record<string, unknown> = {}) => ({
  hoTen: `Phụ huynh Công khai ${n}`,
  soDienThoai: `09${n.padStart(8, '0')}`,
  coSoMa: 'CS-A',
  dongY: true,
  phienBanDieuKhoan: '2026-12',
  ...extra,
});
const noToken = {};

test('the public page is closed unless the flag is on, and then needs no secret', async ({
  testApp,
  connection,
  request,
}) => {
  await setup(testApp, connection);
  await withEnv({ EDU_INTAKE_PUBLIC_PAGE: undefined }, async () => {
    expect(
      (await send(request, publicForm('81'), noToken, PUBLIC)).status,
    ).toBe(404);
    const info = await request('/tiepNhan/congKhai', { method: 'GET' });
    expect(await info.json()).toEqual({ data: { bat: false } });
  });
  await withEnv({ EDU_INTAKE_PUBLIC_PAGE: '0' }, async () => {
    expect(
      (await send(request, publicForm('81'), noToken, PUBLIC)).status,
    ).toBe(404);
  });
  expect(
    await connection.query.selectFrom('eduLienHe').select('id').execute(),
  ).toHaveLength(0);

  await withEnv({ EDU_INTAKE_PUBLIC_PAGE: '1' }, async () => {
    const info = await request('/tiepNhan/congKhai', { method: 'GET' });
    const body = (await info.json()) as {
      data: { bat: boolean; phienBanDieuKhoan: string; coSo: { ma: string }[] };
    };
    expect(body.data.bat).toBe(true);
    expect(body.data.phienBanDieuKhoan).toBe('2026-12');
    expect(body.data.coSo.map((b) => b.ma)).toEqual(['CS-A', 'CS-B']);

    expect(
      (await send(request, publicForm('82'), noToken, PUBLIC)).status,
    ).toBe(200);
    // The wrong version of the terms, a missing consent and the honeypot write nothing.
    expect(
      (
        await send(
          request,
          publicForm('83', { phienBanDieuKhoan: '1999' }),
          noToken,
          PUBLIC,
        )
      ).status,
    ).toBe(400);
    expect(
      (await send(request, publicForm('84', { dongY: false }), noToken, PUBLIC))
        .status,
    ).toBe(400);
    expect(
      (
        await send(
          request,
          publicForm('85', { website: 'http://spam' }),
          noToken,
          PUBLIC,
        )
      ).status,
    ).toBe(200);
  });
  const rows = await connection.query
    .selectFrom('eduLienHe')
    .select(['nguon', 'phienBanDieuKhoan', 'trangDich', 'soDienThoai'])
    .execute();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    nguon: 'website',
    phienBanDieuKhoan: '2026-12',
    trangDich: '/dang-ky',
    soDienThoai: '0900000082',
  });
});

test('the public page throttles one phone and never takes a sender-chosen address or source', async ({
  testApp,
  connection,
  request,
}) => {
  await setup(testApp, connection);
  const statuses: number[] = [];
  await withEnv({ EDU_INTAKE_PUBLIC_PAGE: 'true' }, async () => {
    for (let i = 0; i < 6; i += 1) {
      statuses.push(
        (
          await send(
            request,
            publicForm('91', { nguon: 'nococrm', clientIp: `10.9.${i}.1` }),
            noToken,
            PUBLIC,
          )
        ).status,
      );
    }
  });
  expect(statuses.slice(0, 3)).toEqual([200, 200, 200]);
  expect(statuses.slice(3).every((s) => s === 429)).toBe(true);
  const rows = await connection.query
    .selectFrom('eduLienHe')
    .select('nguon')
    .execute();
  expect(rows).toEqual([{ nguon: 'website' }]);
});
