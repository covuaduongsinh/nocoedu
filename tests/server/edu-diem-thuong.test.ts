import { expect } from 'vitest';

import { addDays, todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

/**
 * Reward points (V-26, part 1): a ledger that follows the register and never moves a balance. Made-up names only.
 */
const SAVE = '/diemDanh/luu';
const POINTS = '/diemThuong/xem';
const LESSON = '/diemThuong/buoi';
const PRAISE = '/diemThuong/khen';
const EVENT = '/diemThuong/suKien';
const REVERSE = '/diemThuong/dao';
const SETTINGS = '/diemThuong/caiDat/xem';
const CHANGE = '/diemThuong/caiDat/luu';

type Session = Parameters<typeof post>[0];
const json = async (response: Response) => (await response.json()) as any;
const ok = async (session: Session, path: string, body: unknown) => {
  const response = await post(session, path, body);
  const result = await json(response);
  expect(`${path} ${response.status} ${result.error?.reason ?? ''}`).toMatch(
    new RegExp(`^${path} 20[01] $`, 'u'),
  );
  return result.data;
};
const refused = async (session: Session, path: string, body: unknown) => {
  const response = await post(session, path, body);
  return [response.status, (await json(response)).error?.reason];
};

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'dt-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'dt-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'dt-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  const today = todayVn();
  const newSession = async (ngay: string, gioBatDau = '17:30') => {
    await q
      .insertInto('eduBuoiHoc')
      .values({ lopId: ids.lopA, ngay, gioBatDau, gioKetThuc: '21:00' })
      .execute();
    const row = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .where('lopId', '=', ids.lopA)
      .where('ngay', '=', ngay)
      .where('gioBatDau', '=', gioBatDau)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  const student = ids.hocVienA;
  await q
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: 10 })
    .where('id', '=', student)
    .execute();
  const mark = (buoiHocId: number, trangThai: string, daLamBtvn = false) =>
    ok(hlvA.session, SAVE, {
      buoiHocId,
      danhSach: [{ hocVienId: student, trangThai, daLamBtvn }],
    });
  const total = async () =>
    (await ok(managerA.session, POINTS, { hocVienId: student })).tong;
  const turnOn = () =>
    ok(admin, CHANGE, { coSo: [{ id: ids.coSoA, tuNgay: today }] });
  return {
    admin,
    hlvA,
    hlvB,
    managerA,
    ids,
    q,
    today,
    student,
    newSession,
    mark,
    total,
    turnOn,
  };
}

test(
  'attendance points follow the register, are never added twice and move no balance',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    const first = await s.newSession(s.today);
    // Off until the administrator gives a first day.
    await s.mark(first, 'co_mat', true);
    expect(await s.total()).toBe(0);

    await s.turnOn();
    await s.mark(first, 'co_mat', true);
    expect(await s.total()).toBe(2);
    await s.mark(first, 'co_mat', true);
    expect(await s.total()).toBe(2);
    // No homework after all.
    await s.mark(first, 'co_mat', false);
    expect(await s.total()).toBe(1);
    await s.mark(first, 'vang_co_phep');
    expect(await s.total()).toBe(0);
    await s.mark(first, 'co_mat', true);
    expect(await s.total()).toBe(2);

    // A gifted lesson earns nothing, a day before the first day neither.
    await s.mark(await s.newSession(s.today, '19:00'), 'tang');
    await s.mark(await s.newSession(addDays(s.today, -7)), 'co_mat', true);
    expect(await s.total()).toBe(2);

    // A new number applies to what is added later only.
    await ok(s.admin, CHANGE, { muc: [{ loai: 'co_mat', diem: 3 }] });
    await s.mark(first, 'co_mat', true);
    expect(await s.total()).toBe(2);

    const balance = await s.q
      .selectFrom('eduHocVien')
      .select('soBuoiConLai')
      .where('id', '=', s.student)
      .executeTakeFirstOrThrow();
    // Two lessons paid (today 17:30 and the one a week ago).
    expect(Number(balance.soBuoiConLai)).toBe(8);
    expect(
      await s.q.selectFrom('eduSoQuy').select('id').execute(),
    ).toHaveLength(0);

    // Switched off: nothing new, but a correction still takes back.
    await ok(s.admin, CHANGE, { coSo: [{ id: s.ids.coSoA, tuNgay: null }] });
    await s.mark(first, 'vang_co_phep');
    expect(await s.total()).toBe(0);
    await s.mark(first, 'co_mat', true);
    expect(await s.total()).toBe(0);
  },
);

test(
  'praise is limited per lesson, events are written by the branch and mistakes are reversed',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    const lesson = await s.newSession(s.today);
    const praise = (diem: number) => ({
      buoiHocId: lesson,
      hocVienId: s.student,
      diem,
      lyDo: 'tien_bo',
    });
    expect(await refused(s.hlvA.session, PRAISE, praise(1))).toEqual([
      400,
      'EDU_POINTS_OFF',
    ]);
    await s.turnOn();

    await ok(s.hlvA.session, PRAISE, praise(2));
    expect(await refused(s.hlvA.session, PRAISE, praise(2))).toEqual([
      400,
      'EDU_PRAISE_LIMIT',
    ]);
    await ok(s.hlvA.session, PRAISE, praise(1));
    expect(
      await ok(s.hlvA.session, LESSON, { buoiHocId: lesson }),
    ).toMatchObject({ bat: true, daKhen: { [s.student]: 3 } });
    // A coach of another branch neither reads nor writes.
    expect((await post(s.hlvB.session, PRAISE, praise(1))).status).toBe(404);
    expect(
      (await post(s.hlvB.session, LESSON, { buoiHocId: lesson })).status,
    ).toBe(404);

    // The same submission sent twice gives the points once.
    const headers = jsonHeaders({
      'idempotency-key': `${Date.now()}.0b9d8a52-6f0e-4c77-9a53-1d6f2f0c7a11`,
    });
    for (let i = 0; i < 2; i += 1) {
      const response = await s.managerA.session.fetch(EVENT, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          hocVienId: s.student,
          ghiChu: 'Giải nội bộ tháng 1',
        }),
      });
      expect(response.status).toBe(200);
    }
    const view = await ok(s.managerA.session, POINTS, {
      hocVienId: s.student,
    });
    expect(view.tong).toBe(8);

    const event = view.dong.find((row: any) => row.loai === 'su_kien');
    expect(
      (
        await post(s.hlvA.session, EVENT, {
          hocVienId: s.student,
          ghiChu: 'x',
        })
      ).status,
    ).toBe(403);
    expect(
      (await post(s.hlvA.session, REVERSE, { id: event.id, ghiChu: 'x' }))
        .status,
    ).toBe(403);
    await ok(s.managerA.session, REVERSE, {
      id: event.id,
      ghiChu: 'Ghi nhầm em',
    });
    expect(await s.total()).toBe(3);
    expect(
      await refused(s.managerA.session, REVERSE, {
        id: event.id,
        ghiChu: 'lần nữa',
      }),
    ).toEqual([400, 'EDU_POINTS_NOT_REVERSIBLE']);
  },
);

test(
  'attendance points are corrected through the register only; settings belong to the administrator',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    expect((await post(s.managerA.session, SETTINGS, {})).status).toBe(403);
    expect(
      (
        await post(s.managerA.session, CHANGE, {
          coSo: [{ id: s.ids.coSoA, tuNgay: s.today }],
        })
      ).status,
    ).toBe(403);
    expect(
      await refused(s.admin, CHANGE, {
        coSo: [{ id: s.ids.coSoA, tuNgay: addDays(s.today, -1) }],
      }),
    ).toEqual([400, 'EDU_DATE_IN_PAST']);
    await s.turnOn();
    await s.mark(await s.newSession(s.today), 'co_mat');
    const view = await ok(s.managerA.session, POINTS, {
      hocVienId: s.student,
    });
    expect(view.dong).toHaveLength(1);
    expect(view.dong[0].coTheDao).toBe(false);
    expect(
      await refused(s.managerA.session, REVERSE, {
        id: view.dong[0].id,
        ghiChu: 'x',
      }),
    ).toEqual([400, 'EDU_POINTS_NOT_REVERSIBLE']);
  },
);
