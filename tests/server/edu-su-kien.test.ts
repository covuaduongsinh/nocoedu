import { describe, expect, it } from 'vitest';

import {
  isOpenFor,
  placeFor,
  promotable,
  publicName,
} from '../../server/edu/su-kien.js';
import { todayVn } from '../../server/edu/so-du.js';
import { PHIEN_BAN_DIEU_KHOAN } from '../../shared/edu-tiep-nhan.js';
import { KHACH_DA_AN } from '../../shared/edu-su-kien.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// D2-10a: events with seats, a waiting list and check-in. Every name and phone is made up.

describe('the rules of an event', () => {
  const event = {
    trangThai: 'mo',
    ngay: '2027-03-10',
    hanDangKy: '2027-03-08',
    hanKhach: '2027-03-05',
  };

  it('closes on its deadline, earlier for guests', () => {
    expect(isOpenFor(event, '2027-03-05', true)).toBe(true);
    expect(isOpenFor(event, '2027-03-06', true)).toBe(false);
    expect(isOpenFor(event, '2027-03-08', false)).toBe(true);
    expect(isOpenFor(event, '2027-03-09', false)).toBe(false);
    expect(
      isOpenFor({ ...event, trangThai: 'dong' }, '2027-03-01', false),
    ).toBe(false);
  });

  it('never splits a group and lets the waiting in order of arrival', () => {
    expect(placeFor(5, 3, 2)).toBe('xac_nhan');
    expect(placeFor(5, 3, 3)).toBe('cho_suat');
    expect(
      promotable(3, [
        { id: 1, soNguoi: 1, trangThai: 'xac_nhan', createdAt: 1 },
        { id: 2, soNguoi: 3, trangThai: 'cho_suat', createdAt: 2 },
        { id: 3, soNguoi: 2, trangThai: 'cho_suat', createdAt: 3 },
        { id: 4, soNguoi: 1, trangThai: 'cho_suat', createdAt: 4 },
      ]),
    ).toEqual([3]);
  });

  it('shows a name on the public list as initials and call name', () => {
    expect(publicName('Nguyễn Văn An')).toBe('N. V. An');
    expect(publicName('An')).toBe('An');
  });
});

const dataOf = async (response: Response): Promise<any> =>
  ((await response.json()) as { data: unknown }).data;

async function arrange(
  testApp: Parameters<typeof adminSession>[0],
  connection: unknown,
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'sk-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'sk-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'sk-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection as never, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as { query: any }).query;
  const create = async (sucChua: number, extra: object = {}) => {
    const response = await post(managerA.session, '/suKien/luu', {
      coSoId: ids.coSoA,
      ten: 'Workshop Mẫu',
      loai: 'workshop',
      ngay: todayVn(),
      sucChua,
      ...extra,
    });
    expect(response.status).toBe(200);
    return (await dataOf(response)).id as number;
  };
  const guest = (suKienId: number, name: string, phone: string) => ({
    suKienId,
    khach: {
      hoTen: 'Phụ huynh Khách',
      soDienThoai: phone,
      hoTenThamGia: name,
    },
    dongY: true,
  });
  return { admin, hlvA, hlvB, managerA, ids, q, create, guest };
}

test('the last seat goes to one of two registrations made at once, and the other moves up after a cancel', async ({
  testApp,
  connection,
}) => {
  const { managerA, ids, q, create, guest } = await arrange(
    testApp,
    connection,
  );
  const suKienId = await create(1);
  const [first, second] = await Promise.all([
    post(managerA.session, '/suKien/dangKy', {
      suKienId,
      hocVienId: ids.hocVienA,
    }),
    post(
      managerA.session,
      '/suKien/dangKy',
      guest(suKienId, 'Bé Khách Một', '0902000001'),
    ),
  ]);
  expect([first.status, second.status]).toEqual([201, 201]);
  const made = [await dataOf(first), await dataOf(second)];
  expect(made.map((row) => row.trangThai).sort()).toEqual([
    'cho_suat',
    'xac_nhan',
  ]);

  // The same student again changes nothing.
  const again = await post(managerA.session, '/suKien/dangKy', {
    suKienId,
    hocVienId: ids.hocVienA,
  });
  expect((await dataOf(again)).daCo).toBe(true);
  expect(
    await q.selectFrom('eduSuKienDangKy').select('id').execute(),
  ).toHaveLength(2);

  const confirmed = made.find((row) => row.trangThai === 'xac_nhan');
  const waiting = made.find((row) => row.trangThai === 'cho_suat');
  const cancelled = await post(managerA.session, '/suKien/huy', {
    id: confirmed.id,
  });
  expect(await dataOf(cancelled)).toMatchObject({ duocVao: 1 });
  const row = await q
    .selectFrom('eduSuKienDangKy')
    .select('trangThai')
    .where('id', '=', waiting.id)
    .executeTakeFirstOrThrow();
  expect(row.trangThai).toBe('xac_nhan');
  // The guest became an admissions contact of the branch, from the event.
  const lead = await q
    .selectFrom('eduLienHe')
    .selectAll()
    .where('soDienThoai', '=', '0902000001')
    .executeTakeFirstOrThrow();
  expect(lead.nguon).toBe('su_kien');
});

test('a coach of the branch checks people in and never sees a phone; another branch sees nothing', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, hlvB, managerA, q, create, guest } = await arrange(
    testApp,
    connection,
  );
  const suKienId = await create(10);
  const made = await dataOf(
    await post(
      managerA.session,
      '/suKien/dangKy',
      guest(suKienId, 'Bé Khách Hai', '0902000002'),
    ),
  );

  const asManager = await post(managerA.session, '/suKien/chiTiet', {
    suKienId,
  });
  expect(await asManager.text()).toContain('0902000002');
  const asCoach = await post(hlvA.session, '/suKien/chiTiet', { suKienId });
  expect(asCoach.status).toBe(200);
  const seen = await asCoach.text();
  expect(seen).toContain('Bé Khách Hai');
  expect(seen).not.toContain('0902000002');
  expect(
    (await post(hlvB.session, '/suKien/chiTiet', { suKienId })).status,
  ).toBe(404);

  expect(
    (await post(hlvA.session, '/suKien/checkIn', { id: made.id, den: true }))
      .status,
  ).toBe(200);
  expect(
    (await post(hlvB.session, '/suKien/checkIn', { id: made.id, den: false }))
      .status,
  ).toBe(404);
  for (const [path, body] of [
    ['/suKien/huy', { id: made.id }],
    ['/suKien/xuatCsv', { suKienId }],
    ['/suKien/dangKy', guest(suKienId, 'Bé Khác', '0902000003')],
  ] as const) {
    expect((await post(hlvA.session, path, body)).status).toBe(403);
  }

  const csv = await post(admin, '/suKien/xuatCsv', { suKienId });
  expect(csv.status).toBe(200);
  expect(await csv.text()).toContain('Bé Khách Hai');
  const log = await q
    .selectFrom('eduXuatDuLieuNhatKy')
    .select(['loai', 'soDong'])
    .where('loai', '=', 'su_kien_csv')
    .execute();
  expect(log).toHaveLength(1);
});

test('the public page is closed unless turned on, and names only who agreed', async ({
  testApp,
  connection,
  request,
}) => {
  const { admin, ids, q, create } = await arrange(testApp, connection);
  const suKienId = await create(10, { choCongKhai: true });
  const send = (body: object) =>
    request('/suKien/dangKyCongKhai', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
      },
      body: JSON.stringify(body),
    });
  const body = {
    suKienId,
    hoTen: 'Phụ huynh Web',
    soDienThoai: '0902000004',
    hoTenThamGia: 'Trần Thị Web',
    dongY: true,
    phienBanDieuKhoan: PHIEN_BAN_DIEU_KHOAN,
    congKhaiTen: true,
  };

  delete process.env.EDU_EVENT_PUBLIC_PAGE;
  expect(await dataOf(await request('/suKien/congKhai'))).toEqual({
    bat: false,
  });
  expect((await send(body)).status).toBe(404);

  process.env.EDU_EVENT_PUBLIC_PAGE = '1';
  try {
    expect((await send(body)).status).toBe(200);
    expect((await send(body)).status).toBe(200);
    expect(
      (
        await send({
          ...body,
          soDienThoai: '0902000005',
          hoTenThamGia: 'Lê Văn Kín',
          congKhaiTen: false,
        })
      ).status,
    ).toBe(200);
    // A student who never agreed to a public list.
    await post(admin, '/suKien/dangKy', { suKienId, hocVienId: ids.hocVienA });

    const listed = await request('/suKien/congKhai');
    const raw = await listed.text();
    expect(raw).toContain('T. T. Web');
    for (const hidden of ['Kín', 'Trần Thị', 'Mẫu A"', '0902000004'])
      expect(raw).not.toContain(hidden);
    expect(
      await q.selectFrom('eduSuKienDangKy').select('id').execute(),
    ).toHaveLength(3);
  } finally {
    delete process.env.EDU_EVENT_PUBLIC_PAGE;
  }
});

test('old guest data is cleared and a deleted contact lets go of its registration', async ({
  testApp,
  connection,
}) => {
  const { admin, q, create, guest } = await arrange(testApp, connection);
  const suKienId = await create(10);
  const made = await dataOf(
    await post(
      admin,
      '/suKien/dangKy',
      guest(suKienId, 'Bé Khách Cũ', '0902000006'),
    ),
  );
  expect(await dataOf(await post(admin, '/suKien/donKhach', {}))).toEqual({
    daAn: 0,
  });
  const lead = await q
    .selectFrom('eduLienHe')
    .select('id')
    .where('soDienThoai', '=', '0902000006')
    .executeTakeFirstOrThrow();
  expect(
    (await post(admin, '/lienHe/xoa', { id: Number(lead.id) })).status,
  ).toBe(200);
  const read = () =>
    q
      .selectFrom('eduSuKienDangKy')
      .selectAll()
      .where('id', '=', made.id)
      .executeTakeFirstOrThrow();
  expect((await read()).lienHeId).toBeNull();
  await q
    .updateTable('eduSuKien')
    .set({ ngay: '2020-01-01' })
    .where('id', '=', suKienId)
    .execute();
  expect(await dataOf(await post(admin, '/suKien/donKhach', {}))).toEqual({
    daAn: 1,
  });
  expect((await read()).hoTenThamGia).toBe(KHACH_DA_AN);
});
