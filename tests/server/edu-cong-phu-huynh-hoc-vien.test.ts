import { afterAll, beforeEach, expect } from 'vitest';

import { PORTAL_UPCOMING_DAYS } from '../../server/edu/cong-phu-huynh-hoc-vien.js';
import { todayVn, weekdayOf } from '../../server/edu/so-du.js';
import { addDays } from '../../server/edu/thu-dot.js';
import { resetPortalLimits } from '../../server/routes/edu-cong-phu-huynh-cong-khai.js';
import type { ParentChildPage } from '../../shared/edu-cong-phu-huynh.js';
import type { Profile } from '../../shared/edu-phieu-bao.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';
import { readNumbersFrom, withDigits } from '../helpers/cong-phu-huynh.js';

// D4-03b: what a parent sees of one child. Two families with something in every block, and a marker in every field
// that must never leave the server. Every name, phone number, amount and remark is made up.
process.env.EDU_PARENT_PORTAL = '1';
afterAll(() => {
  delete process.env.EDU_PARENT_PORTAL;
});
beforeEach(() => {
  resetPortalLimits();
});

type TestApp = Parameters<typeof adminSession>[0];
type Request = (path: string, init?: RequestInit) => Promise<Response>;
type Side = 'A' | 'B';

const TODAY = todayVn();

/** What each family has, different in every block so one can never pass for the other. */
const FAMILY = {
  A: {
    slot: ['17:15', '18:45'],
    marked: '16:00',
    status: 'co_mat',
    sessions: 12,
    waiting: 8,
  },
  B: {
    slot: ['08:45', '10:15'],
    marked: '07:30',
    status: 'vang_co_phep',
    sessions: 30,
    waiting: 3,
  },
} as const;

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

const childPage = (request: Request, cookie: string, hocVienId: number) =>
  send(request, '/congPhuHuynh/hocVien', { hocVienId }, cookie);

const pageOf = async (
  request: Request,
  cookie: string,
  hocVienId: number,
): Promise<ParentChildPage> => {
  const response = await childPage(request, cookie, hocVienId);
  expect(response.status).toBe(200);
  return ((await response.json()) as { data: ParentChildPage }).data;
};

const answerOf = async (response: Response) => {
  const { requestId: _id, ...error } = (
    (await response.json()) as { error: Record<string, unknown> }
  ).error;
  return { status: response.status, error };
};

async function arrange(
  testApp: TestApp,
  connection: unknown,
  request: Request,
) {
  const q = (connection as { query: any }).query;
  readNumbersFrom(q);
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'nd-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'nd-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'nd-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection as never, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const add = async (table: string, values: Record<string, unknown>) => {
    await q.insertInto(table).values(values).execute();
    const row = await q
      .selectFrom(table)
      .select('id')
      .orderBy('id', 'desc')
      .limit(1)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };

  const family = async (side: Side) => {
    const own = FAMILY[side];
    const hocVienId = side === 'A' ? ids.hocVienA : ids.hocVienB;
    const lopId = side === 'A' ? ids.lopA : ids.lopB;
    const coSoId = side === 'A' ? ids.coSoA : ids.coSoB;
    const hlvId = side === 'A' ? hlvA.id : hlvB.id;
    await q
      .updateTable('eduHocVien')
      .set({
        hoTen: `Nguyễn Văn Bí${side}`,
        ghiChuHlv: `GHI-CHU-HLV-${side}`,
        soBuoiConLai: own.sessions - 2,
      })
      .where('id', '=', hocVienId)
      .execute();
    const phuHuynhId = await add('eduPhuHuynh', {
      ma: `PH-${side}`,
      hoTen: `Phụ huynh Kín ${side}`,
      soDienThoai: side === 'A' ? '0911000001' : '0911000002',
      ghiChu: `GHI-CHU-PH-${side}`,
    });
    await add('eduHocVienPhuHuynh', {
      hocVienId,
      phuHuynhId,
      quanHe: 'me',
      lienHeChinh: true,
    });

    // Money: a package, its payment and an instalment that waits.
    const goiHocId = await add('eduGoiHoc', {
      hocVienId,
      soBuoi: own.sessions,
      donGia: 137_000,
      thanhTien: 7_771_000,
      ngayMua: '2026-09-01',
      chiaDot: true,
      nguoiTaoId: 'seed',
    });
    await add('eduThanhToan', {
      hocVienId,
      goiHocId,
      coSoId,
      soTien: 4_441_000,
      hinhThuc: 'chuyen_khoan',
      ngay: '2026-09-01',
      thang: '2026-09',
      soPhieu: `BL-BIMAT-${side}`,
      noiDungCk: `CK-BIMAT-${side}`,
      nguoiGhiNhanId: managerA.id,
    });
    await add('eduDotThu', {
      goiHocId,
      thuTu: 2,
      soBuoi: own.waiting,
      hocPhi: 3_330_000,
      tienSach: 0,
      trangThai: 'cho_cong',
      createdAt: new Date('2026-09-01T01:00:00.000Z'),
    });

    const session = (values: Record<string, unknown>) =>
      add('eduBuoiHoc', {
        lopId,
        hlvId,
        gioKetThuc: '23:00',
        keHoachDay: `KE-HOACH-${side}`,
        keHoachBuoiSau: `KE-HOACH-SAU-${side}`,
        ...values,
      });
    let balance = own.sessions;
    const mark = async (ngay: string, trangThai: string, tru: number) => {
      const buoiHocId = await session({
        ngay,
        gioBatDau: own.marked,
        trangThai: 'da_diem_danh',
      });
      const diemDanhId = await add('eduDiemDanh', {
        buoiHocId,
        hocVienId,
        trangThai,
        soBuoiDaTru: tru,
        nhanXet: `NHAN-XET-BUOI-${side}`,
        yThucDiem: 7,
      });
      if (tru) {
        balance -= tru;
        await add('eduSoDuNhatKy', {
          hocVienId,
          thayDoi: -tru,
          soDuSau: balance,
          lyDo: 'diem_danh',
          diemDanhId,
          createdAt: `${ngay}T12:00:00.000Z`,
        });
      }
      return buoiHocId;
    };
    await mark(addDays(TODAY, -14), own.status, 1);
    await mark(addDays(TODAY, -7), own.status, 1);

    const comment = (
      thang: string,
      trangThai: 'nhap' | 'da_phat_hanh',
      noiDung: string,
      by = hlvId,
    ) =>
      add('eduNhanXetThang', {
        hocVienId,
        lopId,
        hlvId: by,
        thang,
        noiDung,
        trangThai,
        ...(trangThai === 'da_phat_hanh'
          ? {
              phatHanhLuc: new Date(`${thang}-28T00:00:00.000Z`),
              nguoiPhatHanhId: managerA.id,
            }
          : {}),
      });
    await comment('2026-09', 'da_phat_hanh', `NX-THANG-9-${side}`);
    const published = await comment(
      '2026-10',
      'da_phat_hanh',
      `NX-THANG-10-${side}`,
    );
    // A second writer of the same month, and a draft nobody may see.
    await comment(
      '2026-10',
      'da_phat_hanh',
      `NX-THANG-10-HAI-${side}`,
      managerA.id,
    );
    await comment('2026-11', 'nhap', `NX-NHAP-${side}`);

    await add('eduLopLich', {
      lopId,
      thu: weekdayOf(addDays(TODAY, 1)),
      gioBatDau: own.slot[0],
      gioKetThuc: own.slot[1],
    });
    return { hocVienId, lopId, coSoId, phuHuynhId, session, mark, published };
  };

  const a = await family('A');
  const b = await family('B');

  const open = async (phuHuynhId: number): Promise<string> => {
    const made = await post(admin, '/congPhuHuynh/taoLink', { phuHuynhId });
    expect(made.status).toBe(200);
    const { token } = ((await made.json()) as { data: { token: string } }).data;
    const opened = await send(request, '/congPhuHuynh/moLink', { token });
    expect(opened.status).toBe(200);
    return opened.headers
      .getSetCookie()
      .find((value) => value.startsWith('edu_ph_phien_'))!
      .split(';')[0]!;
  };

  return {
    q,
    add,
    admin,
    managerA,
    a,
    b,
    cookieA: await open(a.phuHuynhId),
    cookieB: await open(b.phuHuynhId),
  };
}

/** One check per block: what the block of a family holds. */
const BLOCKS: readonly [
  name: string,
  check: (page: ParentChildPage, side: Side) => void,
][] = [
  [
    'con',
    (page, side) => {
      expect(page.con.ten).toBe(`Nguyễn V. Bí${side}`);
      expect(page.con.lop).toBe(`Lớp Mẫu ${side}1`);
      expect(page.con.lichTuan).toEqual([
        {
          thu: weekdayOf(addDays(TODAY, 1)),
          gioBatDau: FAMILY[side].slot[0],
          gioKetThuc: FAMILY[side].slot[1],
        },
      ]);
    },
  ],
  [
    'soBuoi',
    (page, side) => {
      expect(page.soBuoi).toEqual({
        dangHoc: FAMILY[side].sessions - 2,
        choCong: FAMILY[side].waiting,
        ky: {
          kySo: 1,
          soBuoi: FAMILY[side].sessions,
          daHoc: 2,
          conLai: FAMILY[side].sessions - 2,
        },
      });
    },
  ],
  [
    'buoiGanDay',
    (page, side) => {
      expect(page.buoiGanDay).toEqual(
        [-7, -14].map((days) => ({
          ngay: addDays(TODAY, days),
          gioBatDau: FAMILY[side].marked,
          gioKetThuc: '23:00',
          lop: `Lớp Mẫu ${side}1`,
          trangThai: FAMILY[side].status,
        })),
      );
    },
  ],
  [
    'nhanXetThang',
    (page, side) => {
      expect(page.nhanXetThang).toEqual([
        { ky: '2026-10', noiDung: `NX-THANG-10-HAI-${side}` },
        { ky: '2026-10', noiDung: `NX-THANG-10-${side}` },
        { ky: '2026-09', noiDung: `NX-THANG-9-${side}` },
      ]);
    },
  ],
  [
    'lichSapToi',
    (page, side) => {
      expect(page.lichSapToi).toHaveLength(PORTAL_UPCOMING_DAYS / 7);
      expect(page.lichSapToi[0]).toEqual({
        ngay: addDays(TODAY, 1),
        gioBatDau: FAMILY[side].slot[0],
        gioKetThuc: FAMILY[side].slot[1],
        trangThai: 'du_kien',
        hocBu: false,
        baoNghi: 'co_the',
      });
      expect(
        page.lichSapToi.every((l) => l.gioBatDau === FAMILY[side].slot[0]),
      ).toBe(true);
    },
  ],
];

for (const [name, check] of BLOCKS) {
  test(`block ${name}: each family gets its own, and the id of the other child gets nothing`, async ({
    testApp,
    connection,
    request,
  }) => {
    const { a, b, cookieA, cookieB } = await arrange(
      testApp,
      connection,
      request,
    );
    check(await pageOf(request, cookieA, a.hocVienId), 'A');
    check(await pageOf(request, cookieB, b.hocVienId), 'B');
    // The id swapped: exactly what a student that does not exist answers, so there is no block to read.
    const missing = await answerOf(await childPage(request, cookieA, 999_999));
    expect(missing.status).toBe(404);
    expect(missing.error.reason).toBe('EDU_PORTAL_CHILD_NOT_FOUND');
    expect(
      await answerOf(await childPage(request, cookieA, b.hocVienId)),
    ).toEqual(missing);
    expect(
      await answerOf(await childPage(request, cookieB, a.hocVienId)),
    ).toEqual(missing);
  });
}

test('nothing but the allowed fields leaves the server: no money, phone, staff or remark', async ({
  testApp,
  connection,
  request,
}) => {
  const { a, cookieA, managerA } = await arrange(testApp, connection, request);
  const response = await childPage(request, cookieA, a.hocVienId);
  expect(response.headers.get('cache-control')).toBe('no-store');
  const text = await response.text();
  const keys = new Set<string>();
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object')
      for (const [key, child] of Object.entries(value)) {
        keys.add(key);
        walk(child);
      }
  };
  walk(JSON.parse(text));
  // The whole list of field names: a new one has to be added here on purpose.
  expect([...keys].sort()).toEqual(
    [
      'baoNghi',
      'buoiGanDay',
      'choCong',
      'con',
      'conLai',
      'daHoc',
      'dangHoc',
      'data',
      'gioBatDau',
      'gioKetThuc',
      'hocBu',
      'id',
      'ky',
      'kySo',
      'lichSapToi',
      'lichTuan',
      'lop',
      'ngay',
      'nhanXetThang',
      'noiDung',
      'soBuoi',
      'ten',
      'thu',
      'trangThai',
    ].sort(),
  );
  for (const forbidden of [
    // Field names.
    'keHoachDay',
    'keHoachBuoiSau',
    'ghiChuHlv',
    'ghiChu',
    'ngaySinh',
    'namSinh',
    'soTien',
    'thanhTien',
    'donGia',
    'conNo',
    'daThanhToan',
    'soDienThoai',
    'phuHuynh',
    'hoTen',
    'yThucDiem',
    '"nhanXet"',
    'hlvId',
    'nguoiBao',
    'soPhieu',
    // Values: money, phone numbers, birth year, staff, remarks, drafts, the full name.
    '137000',
    '7771000',
    '4441000',
    '3330000',
    '0911000001',
    '2016',
    managerA.id,
    'nd-hlv-a',
    'nd-ql-a',
    'Nguyễn Văn',
    'GHI-CHU',
    'KE-HOACH',
    'NHAN-XET-BUOI',
    'BIMAT',
    'NX-NHAP',
  ])
    expect([forbidden, text.includes(forbidden)]).toEqual([forbidden, false]);
});

test('the numbers are the ones of the staff file', async ({
  testApp,
  connection,
  request,
}) => {
  const { admin, a, cookieA } = await arrange(testApp, connection, request);
  const response = await post(admin, '/hocVien/hoSo360', {
    hocVienId: a.hocVienId,
  });
  expect(response.status).toBe(200);
  const file = ((await response.json()) as { data: Profile }).data;
  const page = await pageOf(request, cookieA, a.hocVienId);

  expect(page.soBuoi.dangHoc).toBe(file.tongHop.soBuoiConLai);
  expect(page.soBuoi.choCong).toBe(file.tongHop.soBuoiChoCong);
  const term = file.hocPhi!.cacKy.find((t) => t.kySo === page.soBuoi.ky?.kySo)!;
  expect(page.soBuoi.ky).toEqual({
    kySo: term.kySo,
    soBuoi: term.soBuoi,
    daHoc: term.daDung,
    conLai: term.conLai,
  });
  expect(page.buoiGanDay.map((row) => [row.ngay, row.trangThai])).toEqual(
    file
      .buoiHoc!.map((row) => [row.ngay, row.trangThai])
      .reverse()
      .slice(0, 20),
  );
});

test('a comment is shown only while it is published', async ({
  testApp,
  connection,
  request,
}) => {
  const { admin, a, cookieA } = await arrange(testApp, connection, request);
  const texts = async () =>
    (await pageOf(request, cookieA, a.hocVienId)).nhanXetThang.map(
      (c) => c.noiDung,
    );
  expect(await texts()).not.toContain('NX-NHAP-A');
  expect(await texts()).toContain('NX-THANG-10-A');
  const withdrawn = await post(admin, '/nhanXet/thuHoiPhatHanh', {
    ids: [a.published],
    xacNhan: true,
  });
  expect(withdrawn.status).toBe(200);
  expect(await texts()).toEqual(['NX-THANG-10-HAI-A', 'NX-THANG-9-A']);
});

test('the recent sessions stop at twenty and leave out a session that was called off', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, a, cookieA } = await arrange(testApp, connection, request);
  let calledOff = 0;
  for (let week = 3; week <= 24; week += 1) {
    const id = await a.mark(addDays(TODAY, -7 * week), 'co_mat', 0);
    if (week === 3) calledOff = id;
  }
  await q
    .updateTable('eduBuoiHoc')
    .set({ trangThai: 'huy' })
    .where('id', '=', calledOff)
    .execute();
  const { buoiGanDay } = await pageOf(request, cookieA, a.hocVienId);
  expect(buoiGanDay).toHaveLength(20);
  expect(buoiGanDay[0]?.ngay).toBe(addDays(TODAY, -7));
  expect(buoiGanDay.map((row) => row.ngay)).not.toContain(addDays(TODAY, -21));
});

test('the coming lessons say which are postponed, cancelled, on a holiday or made up', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, add, a, b, cookieA } = await arrange(testApp, connection, request);
  const day = (n: number) => addDays(TODAY, n);
  const [start] = FAMILY.A.slot;
  await a.session({
    ngay: day(1),
    gioBatDau: start,
    trangThai: 'hoan',
    lyDoNghi: 'LY-DO-BIMAT',
  });
  await a.session({ ngay: day(8), gioBatDau: start, trangThai: 'huy' });
  await a.session({
    ngay: day(10),
    gioBatDau: '09:00',
    trangThai: 'du_kien',
    loai: 'bu',
  });
  const holiday = (coSoId: number | null, ngay: string) =>
    add('eduNgayNghi', {
      tuNgay: ngay,
      denNgay: ngay,
      coSoId,
      lyDo: 'LY-DO-BIMAT',
      trangThai: 'hieu_luc',
      nguoiTaoId: 'seed',
      taoLuc: new Date().toISOString(),
    });
  await holiday(a.coSoId, day(15));
  // The holiday of another branch changes nothing here.
  await holiday(b.coSoId, day(22));

  const response = await childPage(request, cookieA, a.hocVienId);
  const text = await response.text();
  expect(text).not.toContain('LY-DO-BIMAT');
  const { lichSapToi } = (JSON.parse(text) as { data: ParentChildPage }).data;
  expect(lichSapToi.map((l) => [l.ngay, l.trangThai, l.hocBu])).toEqual([
    [day(1), 'hoan', false],
    [day(8), 'huy', false],
    [day(10), 'du_kien', true],
    [day(15), 'nghi_le', false],
    [day(22), 'du_kien', false],
  ]);

  // A child who paused has no lessons coming.
  await q
    .updateTable('eduHocVien')
    .set({ trangThai: 'tam_nghi' })
    .where('id', '=', a.hocVienId)
    .execute();
  const paused = await pageOf(request, cookieA, a.hocVienId);
  expect(paused.lichSapToi).toEqual([]);
  expect(paused.con.lichTuan).toEqual([]);
});

test('no session, an unlinked child and a malformed request are refused', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, a, cookieA } = await arrange(testApp, connection, request);
  const anonymous = await send(request, '/congPhuHuynh/hocVien', {
    hocVienId: a.hocVienId,
  });
  expect(anonymous.status).toBe(401);
  for (const body of [
    {},
    { hocVienId: 'x' },
    { hocVienId: -1 },
    { hocVienId: a.hocVienId, phuHuynhId: a.phuHuynhId },
  ])
    expect(
      (await send(request, '/congPhuHuynh/hocVien', body, cookieA)).status,
    ).toBe(400);

  await q
    .deleteFrom('eduHocVienPhuHuynh')
    .where('hocVienId', '=', a.hocVienId)
    .execute();
  expect((await childPage(request, cookieA, a.hocVienId)).status).toBe(404);

  // Switched off while running: the path does not exist any more.
  process.env.EDU_PARENT_PORTAL = '';
  const off = await childPage(request, cookieA, a.hocVienId);
  process.env.EDU_PARENT_PORTAL = '1';
  expect((await answerOf(off)).error.reason).toBe('ROUTE_NOT_FOUND');
});

test('a parent reports a coming absence, and the staff see it as their own', async ({
  testApp,
  connection,
  request,
}) => {
  const { q, admin, a, b, cookieA } = await arrange(
    testApp,
    connection,
    request,
  );
  const [start] = FAMILY.A.slot;
  const next = { ngay: addDays(TODAY, 1), gioBatDau: start };
  const report = (body: Record<string, unknown>) =>
    send(request, '/congPhuHuynh/baoNghi', body, cookieA);

  // Another family's child, a day without a lesson and a visitor without a session write nothing.
  expect((await report({ hocVienId: b.hocVienId, ...next })).status).toBe(404);
  expect(
    (await report({ hocVienId: a.hocVienId, ...next, ngay: TODAY })).status,
  ).toBe(400);
  expect(
    (
      await send(request, '/congPhuHuynh/baoNghi', {
        hocVienId: a.hocVienId,
        ...next,
      })
    ).status,
  ).toBe(401);
  expect(await q.selectFrom('eduDangKyBuoi').select('id').execute()).toEqual(
    [],
  );

  const sent = await report({ hocVienId: a.hocVienId, ...next });
  expect(sent.status).toBe(200);
  const page = ((await sent.json()) as { data: ParentChildPage }).data;
  const first = page.lichSapToi[0]!;
  // Tomorrow's lesson may be less than two hours away only just before midnight.
  expect(['da_bao', 'da_bao_muon']).toContain(first.baoNghi);
  expect(page.lichSapToi[1]?.baoNghi).toBe('co_the');

  // Sending it again changes nothing: one row, with the time of the first notice.
  const rows = () => q.selectFrom('eduDangKyBuoi').selectAll().execute();
  const [written] = await rows();
  expect((await report({ hocVienId: a.hocVienId, ...next })).status).toBe(200);
  expect(await rows()).toEqual([written]);

  // The staff screen shows it with the notices the staff write.
  const staff = await post(admin, '/hocVien/baoNghi/xem', {
    hocVienId: a.hocVienId,
  });
  expect(staff.status).toBe(200);
  expect(
    ((await staff.json()) as { data: { baoNghi: unknown[] } }).data.baoNghi,
  ).toEqual([expect.objectContaining({ lopId: a.lopId, ...next })]);
});
