import { randomBytes } from 'node:crypto';

import { DEFAULT_ADMIN_CREDENTIALS } from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { afterAll, beforeEach, expect } from 'vitest';

import { createStandaloneServer } from '../../server/standalone.js';
import { resetPortalLimits } from '../../server/routes/edu-cong-phu-huynh-cong-khai.js';
import {
  adminSession,
  post,
  seedSchool,
  userWithRole,
} from '../helpers/edu.js';
import { readNumbersFrom, withDigits } from '../helpers/cong-phu-huynh.js';

// D4-05: a parent asks to go on with the next term, the staff record an answer. Every name and number is made up.
process.env.EDU_PARENT_PORTAL = '1';
afterAll(() => {
  delete process.env.EDU_PARENT_PORTAL;
});
beforeEach(() => {
  resetPortalLimits();
});

const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: {
      secret: 'test-auth-secret-at-least-32-characters',
      trustedOrigins: ['http://localhost'],
    },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
    notification: {
      channels: {
        inbox: { type: 'in-app' },
        webPush: { type: 'web-push' },
      },
    },
    push: {
      contact: 'mailto:admin@covua.edu.vn',
      privateKey: randomBytes(32).toString('hex'),
    },
  },
});

type TestApp = Parameters<typeof adminSession>[0];
type Request = (path: string, init?: RequestInit) => Promise<Response>;

const dataOf = async (response: Response): Promise<any> =>
  ((await response.json()) as { data: unknown }).data;
const reasonOf = async (response: Response): Promise<string> =>
  ((await response.json()) as { error: { reason: string } }).error.reason;

const send = async (
  request: Request,
  path: string,
  body: unknown,
  cookie?: string,
) =>
  request(path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(await withDigits(path, body)),
  });

/** Two families at two branches; family A has signed in. Both children have 1 session left. */
async function arrange(
  testApp: TestApp,
  connection: unknown,
  request: Request,
) {
  const q = (connection as { query: any }).query;
  readNumbersFrom(q);
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'gh-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'gh-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'gh-ql-a',
    'edu_quan_ly_co_so',
  );
  const managerB = await userWithRole(
    testApp,
    admin,
    'gh-ql-b',
    'edu_quan_ly_co_so',
  );
  const accountant = await userWithRole(testApp, admin, 'gh-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection as never, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  await q
    .insertInto('eduCoSoQuanLy')
    .values({ coSoId: ids.coSoB, userId: managerB.id })
    .execute();
  await q
    .updateTable('eduHocVien')
    .set({ trangThai: 'dang_hoc', soBuoiConLai: 1 })
    .allowAllRows()
    .execute();
  const parent = async (ma: string, phone: string, hocVienId: number) => {
    await q
      .insertInto('eduPhuHuynh')
      .values({ ma, hoTen: `Phụ huynh ${ma}`, soDienThoai: phone })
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
    await q
      .insertInto('eduHocVienPhuHuynh')
      .values({ hocVienId, phuHuynhId: id, quanHe: 'me', lienHeChinh: true })
      .execute();
    return id;
  };
  const phA = await parent('PH-A', '0911000001', ids.hocVienA);
  const phB = await parent('PH-B', '0911000002', ids.hocVienB);
  const signIn = async (phuHuynhId: number) => {
    const { token } = await dataOf(
      await post(admin, '/congPhuHuynh/taoLink', { phuHuynhId }),
    );
    const opened = await send(request, '/congPhuHuynh/moLink', { token });
    return opened.headers
      .getSetCookie()
      .find((value) => value.startsWith('edu_ph_phien_'))!
      .split(';')[0]!;
  };
  const cookie = await signIn(phA);

  const read = (hocVienId = ids.hocVienA, as: string | undefined = cookie) =>
    send(request, '/congPhuHuynh/giaHan/xem', { hocVienId }, as);
  const ask = (hocVienId = ids.hocVienA, as: string | undefined = cookie) =>
    send(request, '/congPhuHuynh/giaHan', { hocVienId }, as);
  const rows = async () =>
    (
      await q
        .selectFrom('eduYeuCauGiaHan')
        .selectAll()
        .orderBy('id', 'asc')
        .execute()
    ).map((row: any) => ({ ...row }));
  return {
    q,
    admin,
    hlvA,
    managerA,
    managerB,
    accountant,
    ids,
    phA,
    phB,
    signIn,
    read,
    ask,
    rows,
  };
}

test('a parent of a child who is due asks once; a second request is refused', async ({
  testApp,
  connection,
  request,
}) => {
  const { ids, phA, read, ask, rows } = await arrange(
    testApp,
    connection,
    request,
  );
  const before = await read();
  expect(before.status).toBe(200);
  expect(before.headers.get('cache-control')).toBe('no-store');
  // Three facts and nothing else: no money, no balance, no name.
  expect(await dataOf(before)).toEqual({
    denHan: true,
    dangCho: null,
    daTraLoi: null,
  });

  const first = await ask();
  expect(first.status).toBe(200);
  const answer = await dataOf(first);
  expect(Object.keys(answer).sort()).toEqual(['daTraLoi', 'dangCho', 'denHan']);
  expect(answer.dangCho).toMatch(/^\d{4}-\d{2}-\d{2}$/u);

  const again = await ask();
  expect(again.status).toBe(409);
  expect(await reasonOf(again)).toBe('EDU_RENEWAL_ALREADY_OPEN');
  expect(await rows()).toEqual([
    expect.objectContaining({
      coSoId: ids.coSoA,
      hocVienId: ids.hocVienA,
      phuHuynhId: phA,
      trangThai: 'moi',
      khoaMo: `hv:${ids.hocVienA}`,
    }),
  ]);
});

test('two requests at the same moment make one', async ({
  testApp,
  connection,
  request,
}) => {
  const { ask, rows } = await arrange(testApp, connection, request);
  const answers = await Promise.all([ask(), ask(), ask()]);
  expect(answers.map((response) => response.status).sort()).toEqual([
    200, 409, 409,
  ]);
  expect(await rows()).toHaveLength(1);
});

test('a child who is not due, or not studying, cannot be renewed', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, ids, read, ask, rows } = await arrange(
    testApp,
    connection,
    request,
  );
  for (const values of [
    { soBuoiConLai: 10, trangThai: 'dang_hoc' },
    { soBuoiConLai: 0, trangThai: 'da_nghi' },
  ]) {
    await q
      .updateTable('eduHocVien')
      .set(values)
      .where('id', '=', ids.hocVienA)
      .execute();
    expect((await dataOf(await read())).denHan).toBe(false);
    const refused = await ask();
    expect(refused.status).toBe(400);
    expect(await reasonOf(refused)).toBe('EDU_RENEWAL_NOT_DUE');
  }
  expect(await rows()).toEqual([]);
});

test('the child of another family does not exist, and without a session there is nothing', async ({
  testApp,
  connection,
  request,
}) => {
  const { ids, read, ask, rows } = await arrange(testApp, connection, request);
  for (const hocVienId of [ids.hocVienB, 987_654])
    for (const response of [await read(hocVienId), await ask(hocVienId)]) {
      expect(response.status).toBe(404);
      expect(await reasonOf(response)).toBe('EDU_PORTAL_CHILD_NOT_FOUND');
    }
  for (const path of ['/congPhuHuynh/giaHan', '/congPhuHuynh/giaHan/xem'])
    expect(
      (await send(request, path, { hocVienId: ids.hocVienA })).status,
    ).toBe(401);
  // No parent id is taken from the request.
  expect(
    (
      await send(request, '/congPhuHuynh/giaHan', {
        hocVienId: ids.hocVienA,
        phuHuynhId: 1,
      })
    ).status,
  ).toBe(400);
  expect(await rows()).toEqual([]);
});

test('each branch answers its own queue, and an answer sells nothing and moves no balance', async ({
  testApp,
  connection,
  request,
}) => {
  const {
    q,
    admin,
    hlvA,
    managerA,
    managerB,
    accountant,
    ids,
    phB,
    signIn,
    read,
    ask,
    rows,
  } = await arrange(testApp, connection, request);
  expect((await ask()).status).toBe(200);
  const cookieB = await signIn(phB);
  expect((await ask(ids.hocVienB, cookieB)).status).toBe(200);
  const [forA, forB] = await rows();

  const queue = async (session: typeof admin, input: object = {}) => {
    const response = await post(session, '/giaHan/danhSach', input);
    expect(response.status).toBe(200);
    return (await dataOf(response)).yeuCau as any[];
  };
  expect((await queue(managerA.session)).map((row) => row.id)).toEqual([
    forA.id,
  ]);
  expect((await queue(managerB.session)).map((row) => row.id)).toEqual([
    forB.id,
  ]);
  expect(await queue(accountant.session)).toHaveLength(2);
  expect(await queue(admin)).toHaveLength(2);
  expect((await queue(managerA.session))[0]).toMatchObject({
    hocVienId: ids.hocVienA,
    ma: 'HS-A',
    hoTen: 'Học viên Mẫu A',
    soBuoiConLai: 1,
    dai: 'sap_het',
    trangThai: 'moi',
  });

  // A coach has nothing; a manager does not find the request of another branch; nobody signed out gets in.
  for (const [path, body] of [
    ['/giaHan/danhSach', {}],
    ['/giaHan/xuLy', { id: forA.id, ketQua: 'da_duyet' }],
  ] as const) {
    expect((await post(hlvA.session, path, body)).status).toBe(403);
    expect((await send(request, path, body)).status).toBe(401);
  }
  const foreign = await post(managerB.session, '/giaHan/xuLy', {
    id: forA.id,
    ketQua: 'da_duyet',
  });
  expect(foreign.status).toBe(404);
  expect(await reasonOf(foreign)).toBe('EDU_RENEWAL_NOT_FOUND');
  expect(await rows()).toEqual([forA, forB]);

  const money = async () => {
    const snapshot: Record<string, unknown[]> = {};
    for (const table of [
      'eduGoiHoc',
      'eduThanhToan',
      'eduSoDuNhatKy',
      'eduSoQuy',
      'eduDeNghiThu',
      'eduDotThu',
    ])
      snapshot[table] = await q.selectFrom(table).selectAll().execute();
    snapshot.balances = await q
      .selectFrom('eduHocVien')
      .select(['id', 'soBuoiConLai'])
      .orderBy('id', 'asc')
      .execute();
    return snapshot;
  };
  const untouched = await money();
  const done = await post(managerA.session, '/giaHan/xuLy', {
    id: forA.id,
    ketQua: 'da_duyet',
    ghiChu: 'Đã hẹn thu',
  });
  expect(done.status).toBe(200);
  expect(
    (
      await post(accountant.session, '/giaHan/xuLy', {
        id: forB.id,
        ketQua: 'tu_choi',
      })
    ).status,
  ).toBe(200);
  expect(await money()).toEqual(untouched);

  const twice = await post(admin, '/giaHan/xuLy', {
    id: forA.id,
    ketQua: 'tu_choi',
  });
  expect(twice.status).toBe(400);
  expect(await reasonOf(twice)).toBe('EDU_RENEWAL_ALREADY_PROCESSED');
  expect((await rows())[0]).toMatchObject({
    trangThai: 'da_duyet',
    khoaMo: null,
    nguoiXuLyId: managerA.id,
    ghiChuXuLy: 'Đã hẹn thu',
  });
  expect(await queue(admin)).toEqual([]);
  expect(await queue(admin, { trangThai: 'da_xu_ly' })).toHaveLength(2);
  // After either answer the parent cannot ask again at once, and the portal says why the button is gone.
  for (const [hocVienId, as] of [
    [ids.hocVienA, undefined],
    [ids.hocVienB, cookieB],
  ] as const) {
    const state = await dataOf(await read(hocVienId, as));
    expect(state).toMatchObject({ denHan: true, dangCho: null });
    expect(state.daTraLoi).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
    const refused = await ask(hocVienId, as);
    expect(refused.status).toBe(400);
    expect(await reasonOf(refused)).toBe('EDU_RENEWAL_RECENTLY_ANSWERED');
  }
  expect(await rows()).toHaveLength(2);

  const answeredDaysAgo = (days: number) =>
    q
      .updateTable('eduYeuCauGiaHan')
      .set({ xuLyLuc: new Date(Date.now() - days * 86_400_000) })
      .where('id', '=', forA.id)
      .execute();
  await answeredDaysAgo(13);
  expect((await ask()).status).toBe(400);
  await answeredDaysAgo(15);
  expect((await dataOf(await read())).daTraLoi).toBeNull();
  expect((await ask()).status).toBe(200);
  expect(await rows()).toHaveLength(3);
});

test('a request follows the child who moves to another branch', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, managerA, managerB, ids, ask, rows } = await arrange(
    testApp,
    connection,
    request,
  );
  expect((await ask()).status).toBe(200);
  const [made] = await rows();
  await q
    .updateTable('eduHocVien')
    .set({ coSoId: ids.coSoB })
    .where('id', '=', ids.hocVienA)
    .execute();

  const idsSeenBy = async (session: typeof managerA.session) =>
    (
      (await dataOf(await post(session, '/giaHan/danhSach', {}))).yeuCau as {
        id: number;
      }[]
    ).map((row) => row.id);
  expect(await idsSeenBy(managerA.session)).toEqual([]);
  expect(await idsSeenBy(managerB.session)).toEqual([made.id]);
  const answer = { id: made.id, ketQua: 'da_duyet' };
  expect((await post(managerA.session, '/giaHan/xuLy', answer)).status).toBe(
    404,
  );
  expect((await post(managerB.session, '/giaHan/xuLy', answer)).status).toBe(
    200,
  );
});

test('the staff of the branch are told with the student code and the short name only', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, managerA, managerB, accountant, ids, ask } = await arrange(
    testApp,
    connection,
    request,
  );
  await q
    .updateTable('eduHocVien')
    .set({ hoTen: 'Nguyễn Minh An' })
    .where('id', '=', ids.hocVienA)
    .execute();
  expect((await ask()).status).toBe(200);
  const itemsOf = async (userId: string) =>
    await q
      .selectFrom('notificationInAppItems')
      .select(['title', 'body'])
      .where('userId', '=', userId)
      .where('kind', '=', 'edu.renewal-request')
      .execute();
  await expect.poll(async () => (await itemsOf(managerA.id)).length).toBe(1);
  await expect.poll(async () => (await itemsOf(accountant.id)).length).toBe(1);
  const [item] = await itemsOf(managerA.id);
  const text = `${item.title} ${item.body}`;
  expect(text).toContain('HS-A Nguyễn M. An');
  for (const secret of ['Minh', 'PH-A', 'Phụ huynh PH', '0911000001'])
    expect(text).not.toContain(secret);
  expect(await itemsOf(managerB.id)).toEqual([]);
});

test('a parent with a request on record is not deleted', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, admin, phA, ask } = await arrange(testApp, connection, request);
  expect((await ask()).status).toBe(200);
  await q
    .deleteFrom('eduHocVienPhuHuynh')
    .where('phuHuynhId', '=', phA)
    .execute();
  const refused = await post(admin, '/phuHuynh/xoa', { id: phA });
  expect(refused.status).toBe(400);
  expect(await reasonOf(refused)).toBe('EDU_PARENT_HAS_RENEWAL');
  await q.deleteFrom('eduYeuCauGiaHan').where('phuHuynhId', '=', phA).execute();
  expect((await post(admin, '/phuHuynh/xoa', { id: phA })).status).toBe(200);
});
