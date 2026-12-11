import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { PHIEN_BAN_DONG_Y } from '../../server/edu/dieu-khoan.js';
import { dongYHieuLuc, needsChildAgreement } from '../../server/edu/dong-y.js';
import { resetPortalLimits } from '../../server/routes/edu-cong-phu-huynh-cong-khai.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';
import { readNumbersFrom, withDigits } from '../helpers/cong-phu-huynh.js';

// D4-07: a parent agrees, declines and withdraws in the portal. Every name and number is made up.
process.env.EDU_PARENT_PORTAL = '1';
afterAll(() => {
  delete process.env.EDU_PARENT_PORTAL;
});
beforeEach(() => {
  resetPortalLimits();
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

/** A school with two families; family A has signed in through its private link. Both children were born in 2016. */
async function arrange(
  testApp: TestApp,
  connection: unknown,
  request: Request,
) {
  const q = (connection as { query: any }).query;
  readNumbersFrom(q);
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'dy-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'dy-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'dy-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection as never, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  await q
    .updateTable('eduHocVien')
    .set({ namSinh: 2016, trangThai: 'dang_hoc' })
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
  const { token } = await dataOf(
    await post(admin, '/congPhuHuynh/taoLink', { phuHuynhId: phA }),
  );
  const opened = await send(request, '/congPhuHuynh/moLink', { token });
  const cookie = opened.headers
    .getSetCookie()
    .find((value) => value.startsWith('edu_ph_phien_'))!
    .split(';')[0]!;

  const read = (hocVienId = ids.hocVienA) =>
    send(request, '/congPhuHuynh/dongY', { hocVienId }, cookie);
  const answer = (over: Record<string, unknown> = {}) =>
    send(
      request,
      '/congPhuHuynh/dongY/ghiNhan',
      {
        hocVienId: ids.hocVienA,
        mucDich: 'hoc_tap',
        dongY: true,
        treDongY: true,
        phienBan: PHIEN_BAN_DONG_Y,
        ...over,
      },
      cookie,
    );
  const withdraw = (over: Record<string, unknown> = {}) =>
    send(
      request,
      '/congPhuHuynh/dongY/rutLai',
      { hocVienId: ids.hocVienA, mucDich: 'hoc_tap', ...over },
      cookie,
    );
  const rows = async () =>
    (
      await q.selectFrom('eduDongY').selectAll().orderBy('id', 'asc').execute()
    ).map((row: any) => ({ ...row }));
  const inForce = (hocVienId = ids.hocVienA) =>
    dongYHieuLuc(q, hocVienId, 'hoc_tap');
  return {
    q,
    admin,
    managerA,
    ids,
    phA,
    phB,
    token,
    cookie,
    read,
    answer,
    withdraw,
    rows,
    inForce,
  };
}

const stateOf = async (response: Response, mucDich = 'hoc_tap') => {
  expect(response.status).toBe(200);
  return (await dataOf(response)).mucDich.find(
    (item: any) => item.mucDich === mucDich,
  ).trangThai as string;
};

describe('who has to agree', () => {
  it('asks the child from the 7th birthday, and when only the year is known from the year of it', () => {
    const today = '2027-03-10';
    expect(needsChildAgreement({ ngaySinh: '2020-03-10' }, today)).toBe(true);
    expect(needsChildAgreement({ ngaySinh: '2020-03-11' }, today)).toBe(false);
    // The full date wins over the year.
    expect(
      needsChildAgreement({ ngaySinh: '2020-12-01', namSinh: 2020 }, today),
    ).toBe(false);
    expect(needsChildAgreement({ namSinh: 2020 }, today)).toBe(true);
    expect(needsChildAgreement({ namSinh: 2021 }, today)).toBe(false);
    // Nothing known: ask.
    expect(needsChildAgreement({}, today)).toBe(true);
  });
});

test('a parent agrees for their child, and the record says through what, when and to which version', async ({
  testApp,
  connection,
  request,
}) => {
  const { admin, ids, phA, read, answer, rows, inForce } = await arrange(
    testApp,
    connection,
    request,
  );
  const before = await read();
  expect(before.status).toBe(200);
  expect(before.headers.get('cache-control')).toBe('no-store');
  const raw = await before.text();
  for (const secret of ['2016', 'namSinh', 'ngaySinh', '0911000001', 'ph:'])
    expect(raw).not.toContain(secret);
  const page = (JSON.parse(raw) as { data: any }).data;
  expect(page.phienBan).toBe(PHIEN_BAN_DONG_Y);
  expect(page.canTreDongY).toBe(true);
  expect(page.dieuKhoan.vi.ghiChuPhapLy).toContain('tiếng Việt');
  expect(page.mucDich.map((item: any) => item.trangThai)).toEqual([
    'chua_tra_loi',
    'chua_tra_loi',
    'chua_tra_loi',
  ]);
  expect(await inForce()).toBe(false);

  const missing = async () =>
    (await dataOf(await post(admin, '/baoCao/xem', { loai: 'thieuDongY' })))
      .rows.length as number;
  const missingBefore = await missing();

  expect(await stateOf(await answer())).toBe('dong_y');
  expect(await inForce()).toBe(true);
  expect(await missing()).toBe(missingBefore - 1);
  // Pressing again adds nothing.
  expect(await stateOf(await answer())).toBe('dong_y');
  expect(await rows()).toHaveLength(1);

  // What the student file lists, read as the staff do.
  const listed = await dataOf(
    await post(admin, '/dongY/findMany', {
      filter: { hocVienId: ids.hocVienA },
    }),
  );
  expect(listed).toEqual([
    expect.objectContaining({
      phuHuynhId: phA,
      mucDich: 'hoc_tap',
      dongY: true,
      treDongY: true,
      kenh: 'cong_ph_link',
      phienBanDieuKhoan: PHIEN_BAN_DONG_Y,
      nguoiGhiNhanId: `ph:${phA}`,
    }),
  ]);
  expect(listed[0].thoiDiem).toBeTruthy();
});

test('withdrawing deletes nothing, and agreeing, withdrawing and agreeing again end up right', async ({
  testApp,
  connection,
  request,
}) => {
  const { phA, answer, withdraw, rows, inForce } = await arrange(
    testApp,
    connection,
    request,
  );
  expect(await stateOf(await answer())).toBe('dong_y');
  expect(await stateOf(await withdraw())).toBe('da_rut');
  expect(await inForce()).toBe(false);
  let stored = await rows();
  expect(stored).toHaveLength(1);
  expect(stored[0].rutLaiLuc).not.toBeNull();
  expect(stored[0].lyDoRut).toContain(`ph:${phA}`);
  // Withdrawing what is not in force changes nothing.
  expect(await stateOf(await withdraw())).toBe('da_rut');

  expect(await stateOf(await answer())).toBe('dong_y');
  expect(await inForce()).toBe(true);
  stored = await rows();
  expect(stored).toHaveLength(2);
  expect(stored[0].rutLaiLuc).not.toBeNull();
  expect(stored[1].rutLaiLuc).toBeNull();

  // A "no" ends the "yes" in force.
  expect(await stateOf(await answer({ dongY: false }))).toBe('tu_choi');
  expect(await inForce()).toBe(false);
  expect(await rows()).toHaveLength(3);
});

test('a parent cannot read or write anything about the child of another family', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, ids, phB, cookie, read, answer, withdraw, rows, inForce } =
    await arrange(testApp, connection, request);
  await q
    .insertInto('eduDongY')
    .values({
      hocVienId: ids.hocVienB,
      phuHuynhId: phB,
      mucDich: 'hoc_tap',
      dongY: true,
      treDongY: false,
      phienBanDieuKhoan: PHIEN_BAN_DONG_Y,
      thoiDiem: new Date(),
      kenh: 'giay',
      nguoiGhiNhanId: 'u1',
    })
    .execute();
  const stored = await rows();
  for (const hocVienId of [ids.hocVienB, 987_654])
    for (const response of [
      await read(hocVienId),
      await answer({ hocVienId }),
      await answer({ hocVienId, dongY: false }),
      // Even with an old version: the child is checked first.
      await answer({ hocVienId, phienBan: 'cu' }),
      await withdraw({ hocVienId }),
    ]) {
      expect(response.status).toBe(404);
      expect(await reasonOf(response)).toBe('EDU_PORTAL_CHILD_NOT_FOUND');
    }
  expect(await rows()).toEqual(stored);
  expect(await inForce(ids.hocVienB)).toBe(true);

  // No parent id is taken from the request.
  expect((await answer({ phuHuynhId: phB })).status).toBe(400);
  // Without a session there is nothing.
  for (const path of [
    '/congPhuHuynh/dongY',
    '/congPhuHuynh/dongY/ghiNhan',
    '/congPhuHuynh/dongY/rutLai',
  ]) {
    const body = path.endsWith('rutLai')
      ? { hocVienId: ids.hocVienA, mucDich: 'hoc_tap' }
      : path.endsWith('ghiNhan')
        ? {
            hocVienId: ids.hocVienA,
            mucDich: 'hoc_tap',
            dongY: true,
            phienBan: PHIEN_BAN_DONG_Y,
          }
        : { hocVienId: ids.hocVienA };
    expect((await send(request, path, body)).status).toBe(401);
  }
  // Untied from the child, the same session writes nothing.
  await q
    .deleteFrom('eduHocVienPhuHuynh')
    .where('hocVienId', '=', ids.hocVienA)
    .execute();
  expect((await answer()).status).toBe(404);
  expect(
    (
      await send(
        request,
        '/congPhuHuynh/dongY',
        { hocVienId: ids.hocVienA },
        cookie,
      )
    ).status,
  ).toBe(404);
  expect(await rows()).toEqual(stored);
});

test('an old version of the terms is refused, and a child of 7 or more has to agree too', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, ids, read, answer, rows } = await arrange(
    testApp,
    connection,
    request,
  );
  const old = await answer({ phienBan: 'dong-y-cu' });
  expect(old.status).toBe(400);
  expect(await reasonOf(old)).toBe('EDU_CONSENT_TERMS_VERSION');

  for (const over of [{ treDongY: false }, { treDongY: undefined }]) {
    const alone = await answer(over);
    expect(alone.status).toBe(400);
    expect(await reasonOf(alone)).toBe('EDU_CONSENT_CHILD_REQUIRED');
  }
  expect(await rows()).toEqual([]);
  // Declining does not need the child.
  expect(
    await stateOf(
      await answer({ mucDich: 'anh_video', dongY: false, treDongY: false }),
      'anh_video',
    ),
  ).toBe('tu_choi');

  // A child under 7: the parent alone is enough, and nothing claims the child agreed.
  await q
    .updateTable('eduHocVien')
    .set({ namSinh: new Date().getFullYear() - 4 })
    .where('id', '=', ids.hocVienA)
    .execute();
  expect((await dataOf(await read())).canTreDongY).toBe(false);
  expect((await answer({ treDongY: true })).status).toBe(200);
  expect(Boolean((await rows()).at(-1).treDongY)).toBe(false);
});

test('answers are limited per session', async ({
  testApp,
  connection,
  request,
}) => {
  const { withdraw } = await arrange(testApp, connection, request);
  for (let i = 0; i < 30; i += 1) expect((await withdraw()).status).toBe(200);
  const limited = await withdraw();
  expect(limited.status).toBe(429);
  expect(await reasonOf(limited)).toBe('EDU_PORTAL_RATE_LIMITED');
});

test('opening the link again gives no new allowance of answers', async ({
  testApp,
  connection,
  request,
}) => {
  const { ids, token } = await arrange(testApp, connection, request);
  const session = async () => {
    const opened = await send(request, '/congPhuHuynh/moLink', { token });
    return opened.headers
      .getSetCookie()
      .find((value) => value.startsWith('edu_ph_phien_'))!
      .split(';')[0]!;
  };
  const withdraw = (cookie: string) =>
    send(
      request,
      '/congPhuHuynh/dongY/rutLai',
      { hocVienId: ids.hocVienA, mucDich: 'hoc_tap' },
      cookie,
    );
  // Two sessions use their 30 each: the 60 of the parent.
  for (const cookie of [await session(), await session()])
    for (let i = 0; i < 30; i += 1)
      expect((await withdraw(cookie)).status).toBe(200);
  const limited = await withdraw(await session());
  expect(limited.status).toBe(429);
  expect(await reasonOf(limited)).toBe('EDU_PORTAL_RATE_LIMITED');
});

test('a "no" recorded by the staff ends the earlier "yes", and cannot be withdrawn to bring it back', async ({
  testApp,
  connection,
  request,
}) => {
  const { managerA, ids, phA, answer, rows, inForce } = await arrange(
    testApp,
    connection,
    request,
  );
  const record = async (dongY: boolean, mucDich = 'hoc_tap') => {
    const response = await post(managerA.session, '/dongY/ghiNhan', {
      hocVienId: ids.hocVienA,
      phuHuynhId: phA,
      mucDich,
      dongY,
      phienBanDieuKhoan: PHIEN_BAN_DONG_Y,
      kenh: 'giay',
    });
    expect(response.status).toBe(201);
    return Number((await dataOf(response)).id);
  };
  // One "yes" from the portal, one on paper, and one for another purpose that must stay.
  expect(await stateOf(await answer())).toBe('dong_y');
  await record(true);
  await record(true, 'anh_video');

  const no = await record(false);
  expect(await inForce()).toBe(false);
  const stored = await rows();
  expect(
    stored.map((row: any) => [row.mucDich, row.rutLaiLuc != null]),
  ).toEqual([
    ['hoc_tap', true],
    ['hoc_tap', true],
    ['anh_video', false],
    ['hoc_tap', false],
  ]);

  const refused = await post(managerA.session, '/dongY/rutLai', { id: no });
  expect(refused.status).toBe(400);
  expect(await reasonOf(refused)).toBe('EDU_CONSENT_NOT_A_YES');
  expect(await rows()).toEqual(stored);
  expect(await inForce()).toBe(false);
});

test('the staff record a consent against the same version of the terms', async ({
  testApp,
  connection,
  request,
}) => {
  const { managerA, ids, phA, rows, inForce } = await arrange(
    testApp,
    connection,
    request,
  );
  const record = (phienBanDieuKhoan: string) =>
    post(managerA.session, '/dongY/ghiNhan', {
      hocVienId: ids.hocVienA,
      phuHuynhId: phA,
      mucDich: 'hoc_tap',
      dongY: true,
      phienBanDieuKhoan,
      kenh: 'giay',
    });
  const old = await record('v1');
  expect(old.status).toBe(400);
  expect(await reasonOf(old)).toBe('EDU_CONSENT_TERMS_VERSION');
  expect(await rows()).toEqual([]);
  expect((await record(PHIEN_BAN_DONG_Y)).status).toBe(201);
  expect(await inForce()).toBe(true);
});
