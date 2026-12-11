import { describe, expect, it } from 'vitest';

import {
  computeCareQueue,
  countQueue,
  leadSlaWeek,
  lastDayOfMonth,
  type QueueInput,
} from '../../server/edu/cham-soc-queue.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// The care queue (D2-04a). Every name and phone is made up.

/** 2026-03-10 10:00 in Vietnam (UTC+7). */
const NOW = new Date('2026-03-10T03:00:00Z');
const TODAY = '2026-03-10';

const empty = (over: Partial<QueueInput> = {}): QueueInput => ({
  contacts: [],
  students: [],
  talks: [],
  parentsOf: new Map(),
  absences: new Map(),
  firstDay: new Map(),
  leftDay: new Map(),
  told: new Map(),
  reviews: [],
  ...over,
});
const contact = (id: number, over: Record<string, unknown> = {}) => ({
  id,
  coSoId: 1,
  trangThai: 'moi',
  ngayTao: TODAY,
  ngayNhac: null,
  ...over,
});
const student = (id: number, over: Record<string, unknown> = {}) => ({
  id,
  coSoId: 1,
  trangThai: 'dang_hoc',
  soBuoiConLai: 10,
  ...over,
});
const talk = (over: Record<string, unknown> = {}) => ({
  lienHeId: null,
  phuHuynhId: null,
  hocVienId: null,
  chieu: 'di',
  ketQua: 'lien_lac_duoc',
  ngay: TODAY,
  henLai: null,
  ...over,
});
const signals = (input: QueueInput) =>
  computeCareQueue(input, NOW).map((i) => `${i.tinHieu}:${i.id}`);

describe('the rules of the care queue', () => {
  it('lists a new prospect with a deadline 24 hours after the end of its first day', () => {
    const [item] = computeCareQueue(
      empty({ contacts: [contact(1, { ngayTao: '2026-03-08' })] }),
      NOW,
    );
    expect(item).toMatchObject({
      tinHieu: 'lead_moi',
      hanChot: '2026-03-10T00:00',
      quaHanGio: 10,
    });
    // Called on the day it came in: nothing left to do.
    expect(
      signals(
        empty({
          contacts: [contact(1, { ngayTao: '2026-03-08' })],
          talks: [talk({ lienHeId: 1, ngay: '2026-03-08' })],
        }),
      ),
    ).toEqual([]);
  });

  it('puts a prospect whose call-back day has come under lead_den_hen only', () => {
    expect(
      signals(
        empty({
          contacts: [
            contact(1, { trangThai: 'dang_cham_soc', ngayNhac: TODAY }),
            contact(2, { ngayNhac: '2026-03-12', ngayTao: '2026-03-01' }),
            contact(3, { ngayNhac: '2026-03-09' }),
            contact(4, { trangThai: 'da_chot', ngayNhac: TODAY }),
          ],
        }),
      ),
    ).toEqual(['lead_moi:2', 'lead_den_hen:3', 'lead_den_hen:1']);
  });

  it('puts an item to sleep while the latest talk gave a later call-back day, and drops it after a call', () => {
    const base = { contacts: [contact(1, { ngayTao: '2026-03-01' })] };
    expect(
      signals(
        empty({
          ...base,
          talks: [
            talk({
              lienHeId: 1,
              chieu: 'den',
              ketQua: 'hen_lai',
              ngay: TODAY,
              henLai: '2026-03-15',
            }),
          ],
        }),
      ),
    ).toEqual([]);
    // A call-back day that has come does not hide it.
    expect(
      signals(
        empty({
          ...base,
          talks: [
            talk({
              lienHeId: 1,
              chieu: 'den',
              ketQua: 'hen_lai',
              ngay: '2026-03-05',
              henLai: '2026-03-09',
            }),
          ],
        }),
      ),
    ).toEqual(['lead_moi:1']);
  });

  it('asks for a payment of a student about to run out, unless a notice or a recent talk exists', () => {
    const students = [
      student(1, { soBuoiConLai: 1 }),
      student(2, { soBuoiConLai: 1 }),
      student(3, { soBuoiConLai: 1 }),
      student(4, { soBuoiConLai: 9 }),
      student(5, { soBuoiConLai: 1, trangThai: 'tam_nghi' }),
    ];
    expect(
      signals(
        empty({
          students,
          told: new Map([[2, TODAY]]),
          parentsOf: new Map([[3, [77]]]),
          talks: [talk({ phuHuynhId: 77, chieu: 'den', ngay: '2026-03-05' })],
        }),
      ),
    ).toEqual(['sap_het_buoi:1']);
  });

  it('flags a student who is often absent, with the same threshold as the home page', () => {
    expect(
      signals(
        empty({
          students: [student(1), student(2), student(3)],
          absences: new Map([
            [1, 3],
            [2, 2],
            [3, 5],
          ]),
        }),
      ).sort(),
    ).toEqual(['vang_nhieu:1', 'vang_nhieu:3']);
  });

  it('flags a new student for 14 days and a leaver for 60 days, and a review call 14 days after the month', () => {
    const items = signals(
      empty({
        students: [
          student(1),
          student(2),
          student(3, { trangThai: 'da_nghi' }),
          student(4, { trangThai: 'da_nghi' }),
          student(5),
        ],
        firstDay: new Map([
          [1, '2026-03-01'],
          [2, '2026-02-20'],
        ]),
        leftDay: new Map([
          [3, '2026-02-01'],
          [4, '2025-12-01'],
        ]),
        reviews: [
          { hocVienId: 5, thang: '2026-01' },
          { hocVienId: 2, thang: '2026-03' },
        ],
      }),
    );
    expect(items.sort()).toEqual([
      'goi_sau_nhan_xet:5',
      'hv_moi:1',
      'win_back:3',
    ]);
    expect(lastDayOfMonth('2026-02')).toBe('2026-02-28');
    const [review] = computeCareQueue(
      empty({
        students: [student(5)],
        reviews: [{ hocVienId: 5, thang: '2026-02' }],
      }),
      NOW,
    );
    // 28 Feb + 14 days = 14 Mar is in the future for 10 Mar: nothing yet.
    expect(review).toBeUndefined();
  });

  it('lists an open complaint past its deadline first, and drops it once resolved or while it is not due', () => {
    const complaint = (id: number, over: Record<string, unknown> = {}) => ({
      id,
      coSoId: 1,
      trangThai: 'moi',
      hanXuLy: new Date('2026-03-09T03:00:00Z'),
      ...over,
    });
    const items = computeCareQueue(
      empty({
        contacts: [contact(1, { ngayTao: '2026-03-09' })],
        complaints: [
          complaint(7),
          // Not due until tomorrow, resolved, closed: none of them is an item.
          complaint(8, { hanXuLy: new Date('2026-03-11T03:00:00Z') }),
          complaint(9, { trangThai: 'da_giai_quyet' }),
          complaint(10, { trangThai: 'dong' }),
        ],
      }),
      NOW,
    );
    expect(items.map((i) => `${i.tinHieu}:${i.loai}:${i.id}`)).toEqual([
      'phan_anh_qua_han:phanAnh:7',
      'lead_moi:lienHe:1',
    ]);
    expect(items[0]).toMatchObject({ quaHanGio: 24 });
    // A call to the family does not close a complaint: only resolving it does.
    expect(
      computeCareQueue(
        empty({
          complaints: [complaint(7)],
          talks: [talk({ phuHuynhId: 1 })],
        }),
        NOW,
      ).map((i) => i.tinHieu),
    ).toEqual(['phan_anh_qua_han']);
    expect(countQueue(items).theoTinHieu.phan_anh_qua_han).toBe(1);
  });

  it('orders by weight and then by how late, and counts what is past its deadline', () => {
    const items = computeCareQueue(
      empty({
        contacts: [
          contact(1, { ngayTao: '2026-03-01' }),
          contact(2, { ngayTao: '2026-03-09' }),
        ],
        students: [student(3, { soBuoiConLai: 0 })],
      }),
      NOW,
    );
    expect(items.map((i) => i.id)).toEqual([1, 2, 3]);
    expect(items[0]!.diem).toBeGreaterThan(items[1]!.diem);
    const counts = countQueue(items);
    expect(counts).toMatchObject({ tong: 3, quaHan: 1 });
    expect(counts.theoTinHieu.lead_moi).toBe(2);
  });

  it('measures the share of prospects called inside the SLA', () => {
    const contacts = [
      contact(1, { ngayTao: '2026-03-05' }),
      contact(2, { ngayTao: '2026-03-05' }),
      contact(3, { ngayTao: '2026-03-10' }),
      contact(4, { ngayTao: '2026-02-01' }),
    ];
    const talks = [
      talk({ lienHeId: 1, ngay: '2026-03-06' }),
      talk({ lienHeId: 2, ngay: '2026-03-09' }),
    ];
    // 1 and 2 are judged (3 is not due yet, 4 is older than a week): one on time.
    expect(leadSlaWeek(contacts, talks, NOW)).toEqual({ tong: 2, dungHan: 1 });
  });
});

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'cq-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'cq-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'cq-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  return { admin, hlvA, managerA, ids };
}

const vnToday = () =>
  new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

test('a manager sees the queue of their branch only; a coach and a signed-out caller see none', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, managerA, ids } = await setup(testApp, connection);
  const today = vnToday();
  await connection.query
    .insertInto('eduLienHe')
    .values([
      {
        hoTen: 'Phụ huynh Mẫu A',
        soDienThoai: '0900000011',
        coSoId: ids.coSoA,
        trangThai: 'moi',
        ngayTao: today,
      },
      {
        hoTen: 'Phụ huynh Mẫu B',
        soDienThoai: '0900000012',
        coSoId: ids.coSoB,
        trangThai: 'moi',
        ngayTao: today,
      },
    ])
    .execute();

  expect((await post(hlvA.session, '/chamSoc/homNay', {})).status).toBe(403);
  expect((await post(hlvA.session, '/chamSoc/dem', {})).status).toBe(403);

  const mine = (await (
    await post(managerA.session, '/chamSoc/homNay', {})
  ).json()) as {
    data: {
      muc: { ten: string; soDienThoai: string | null; tinHieu: string }[];
    };
  };
  const prospects = mine.data.muc.filter((m) => m.tinHieu === 'lead_moi');
  expect(prospects.map((m) => m.ten)).toEqual(['Phụ huynh Mẫu A']);
  expect(prospects[0]).toMatchObject({
    tinHieu: 'lead_moi',
    soDienThoai: '0900000011',
  });

  const all = (await (await post(admin, '/chamSoc/homNay', {})).json()) as {
    data: { muc: unknown[]; dem: { tong: number } };
  };
  expect(
    (all.data.muc as { tinHieu: string }[]).filter(
      (m) => m.tinHieu === 'lead_moi',
    ),
  ).toHaveLength(2);
});

test('an overdue complaint is in the queue by its code only, for who may read complaints', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, managerA, ids } = await setup(testApp, connection);
  await connection.query
    .insertInto('eduPhanAnh')
    .values({
      ma: 'PA00001',
      coSoId: ids.coSoA,
      kenh: 'goi',
      noiDung: 'Phụ huynh Nội Dung Riêng đã gọi vì lớp bị đổi giờ.',
      mucDo: 'nghiem_trong',
      trangThai: 'moi',
      ngay: '2020-01-01',
      hanXuLy: new Date('2020-01-04T00:00:00Z'),
      nguoiGhiId: 'u1',
      createdAt: new Date('2020-01-01T00:00:00Z'),
    })
    .execute();
  type Answer = {
    data: {
      muc: { tinHieu: string; ten: string; soDienThoai: string | null }[];
    };
  };
  for (const who of [admin, managerA.session]) {
    const response = await post(who, '/chamSoc/homNay', {});
    const text = JSON.stringify(await response.clone().json());
    const found = ((await response.json()) as Answer).data.muc.filter(
      (item) => item.tinHieu === 'phan_anh_qua_han',
    );
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ ten: 'PA00001', soDienThoai: null });
    // What the family said is never in the queue.
    expect(text).not.toContain('Nội Dung Riêng');
  }
  expect((await post(hlvA.session, '/chamSoc/homNay', {})).status).toBe(403);
});

test('150 prospects due today are all counted, and a call removes one from the queue', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const today = vnToday();
  const rows = Array.from({ length: 150 }, (_, i) => ({
    hoTen: `Phụ huynh Mẫu ${i}`,
    soDienThoai: `09${String(i).padStart(8, '0')}`,
    coSoId: ids.coSoA,
    trangThai: 'dang_cham_soc',
    ngayNhac: today,
    ngayTao: '2026-01-01',
  }));
  for (let i = 0; i < rows.length; i += 50)
    await connection.query
      .insertInto('eduLienHe')
      .values(rows.slice(i, i + 50))
      .execute();

  const count = async () =>
    (
      (await (await post(admin, '/chamSoc/dem', {})).json()) as {
        data: {
          tong: number;
          theoTinHieu: Record<string, number>;
          slaTuan: { tong: number; dungHan: number };
        };
      }
    ).data;
  const before = await count();
  expect(before.theoTinHieu.lead_den_hen).toBe(150);
  expect(before.slaTuan).toEqual({ tong: 0, dungHan: 0 });

  const first = await connection.query
    .selectFrom('eduLienHe')
    .select('id')
    .orderBy('id', 'asc')
    .executeTakeFirstOrThrow();
  const response = await post(admin, '/tuongTac/ghi', {
    lienHeId: Number(first.id),
    kenh: 'goi',
    chieu: 'di',
    ketQua: 'lien_lac_duoc',
    loai: 'cham_soc',
  });
  expect(response.status).toBeLessThan(300);
  expect((await count()).theoTinHieu.lead_den_hen).toBe(149);
});

describe('trials and waiting sessions (D2-04a)', () => {
  const trial = (hocVienId: number, over: Record<string, unknown> = {}) => ({
    hocVienId,
    ngay: '2026-03-08',
    trangThai: 'da_hen',
    ketQua: null,
    ...over,
  });
  const trying = (id: number) =>
    student(id, { trangThai: 'hoc_thu', soBuoiConLai: 0 });

  it('asks for the outcome of a trial whose day has passed', () => {
    const [item] = computeCareQueue(
      empty({ students: [trying(1)], trials: [trial(1)] }),
      NOW,
    );
    expect(item).toMatchObject({
      tinHieu: 'hoc_thu_chua_ket_qua',
      ngay: '2026-03-08',
      hanChot: '2026-03-10T00:00',
    });
  });

  it('says nothing for an outcome written, a day not passed, a later appointment, one called off, or after a call', () => {
    expect(
      signals(
        empty({
          students: [1, 2, 3, 4, 5, 6].map(trying),
          trials: [
            trial(1, { ketQua: 'can_nhac' }),
            trial(2, { ngay: TODAY }),
            trial(3),
            trial(3, { ngay: '2026-03-12' }),
            trial(4, { trangThai: 'huy' }),
            trial(5),
            // Older than the window.
            trial(6, { ngay: '2026-01-01' }),
          ],
          talks: [talk({ hocVienId: 5, ngay: '2026-03-09' })],
        }),
      ),
    ).toEqual([]);
  });

  it('does not call a student running out while paid sessions are waiting to be credited', () => {
    const students = [student(1, { soBuoiConLai: 0 })];
    expect(signals(empty({ students }))).toEqual(['sap_het_buoi:1']);
    expect(signals(empty({ students, waiting: new Set([1]) }))).toEqual([]);
  });
});
