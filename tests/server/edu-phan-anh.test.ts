import { describe, expect, it } from 'vitest';

import { PHAN_ANH_SLA_GIO } from '../../shared/edu-phan-anh.js';
import {
  complaintStats,
  deadline,
  isDowngrade,
  isOverdue,
} from '../../server/edu/phan-anh.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// Complaints (D2-07). Every name and phone is made up.

describe('the rules of a complaint', () => {
  it('gives the deadline by severity: 48, 72, 120 or 168 hours', () => {
    const start = new Date('2027-01-01T00:00:00Z');
    expect(PHAN_ANH_SLA_GIO).toEqual({
      rat_nghiem_trong: 48,
      nghiem_trong: 72,
      trung_binh: 120,
      nhe: 168,
    });
    expect(deadline(start, 'rat_nghiem_trong').toISOString()).toBe(
      '2027-01-03T00:00:00.000Z',
    );
    expect(deadline(start, 'nhe').toISOString()).toBe(
      '2027-01-08T00:00:00.000Z',
    );
  });

  it('is overdue while open past the deadline, or when resolved after it', () => {
    const han = new Date('2027-01-03T00:00:00Z');
    const after = new Date('2027-01-04T00:00:00Z');
    expect(
      isOverdue({ trangThai: 'moi', hanXuLy: han, giaiQuyetLuc: null }, after),
    ).toBe(true);
    expect(
      isOverdue(
        { trangThai: 'dang_xu_ly', hanXuLy: han, giaiQuyetLuc: null },
        new Date('2027-01-02T00:00:00Z'),
      ),
    ).toBe(false);
    expect(
      isOverdue(
        { trangThai: 'da_giai_quyet', hanXuLy: han, giaiQuyetLuc: after },
        after,
      ),
    ).toBe(true);
    expect(
      isOverdue(
        {
          trangThai: 'da_giai_quyet',
          hanXuLy: han,
          giaiQuyetLuc: new Date('2027-01-02T00:00:00Z'),
        },
        after,
      ),
    ).toBe(false);
  });

  it('tells a lowering of the severity from a raise', () => {
    expect(isDowngrade('nghiem_trong', 'nhe')).toBe(true);
    expect(isDowngrade('nhe', 'nghiem_trong')).toBe(false);
    expect(isDowngrade('nhe', 'nhe')).toBe(false);
  });

  it('counts by cause, the share on time and the average satisfaction', () => {
    const han = new Date('2027-01-03T00:00:00Z');
    const stats = complaintStats([
      {
        trangThai: 'da_giai_quyet',
        nguyenNhan: 'giang_day',
        hanXuLy: han,
        giaiQuyetLuc: new Date('2027-01-02T00:00:00Z'),
        diemHaiLong: 5,
      },
      {
        trangThai: 'dong',
        nguyenNhan: 'giang_day',
        hanXuLy: han,
        giaiQuyetLuc: new Date('2027-01-05T00:00:00Z'),
        diemHaiLong: 3,
      },
      {
        trangThai: 'moi',
        nguyenNhan: null,
        hanXuLy: han,
        giaiQuyetLuc: null,
        diemHaiLong: null,
      },
    ]);
    expect(stats).toMatchObject({
      tong: 3,
      theoNguyenNhan: { giang_day: 2, chua_ro: 1 },
      daGiaiQuyet: 2,
      dungHan: 1,
      tiLeDungHan: 50,
      csat: 4,
      soKhaoSat: 2,
    });
  });
});

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'pa-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'pa-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'pa-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'pa-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  return { admin, hlvA, managerA, keToan, ids };
}

type Session = Awaited<ReturnType<typeof adminSession>>;
const data = async <T>(response: Response): Promise<T> =>
  ((await response.json()) as { data: T }).data;
const open = async (
  session: Session,
  coSoId: number,
  extra: Record<string, unknown> = {},
) =>
  post(session, '/phanAnh/tao', {
    coSoId,
    kenh: 'goi',
    noiDung: 'Phụ huynh phàn nàn lớp đổi giờ.',
    mucDo: 'trung_binh',
    ...extra,
  });

test('a manager opens and works a complaint of their branch; a coach and a stranger see none', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, managerA, keToan, ids } = await setup(
    testApp,
    connection,
  );

  // A coach has no right to complaints at all: the complaint may be about the coach.
  for (const path of ['/phanAnh/tao', '/phanAnh/danhSach', '/phanAnh/thongKe'])
    expect((await post(hlvA.session, path, {})).status).toBe(403);

  const created = await open(managerA.session, ids.coSoA);
  expect(created.status).toBe(201);
  const { id, ma } = await data<{ id: number; ma: string }>(created);
  expect(ma).toBe(`PA${String(id).padStart(5, '0')}`);
  const row = await connection.query
    .selectFrom('eduPhanAnh')
    .selectAll()
    .where('id', '=', id)
    .executeTakeFirstOrThrow();
  // The deadline is the server's: five days (120 hours) after it was received for a middling complaint.
  expect(
    new Date(row.hanXuLy as string).getTime() -
      new Date(row.createdAt as string).getTime(),
  ).toBe(120 * 3_600_000);

  // Out of the manager's branch: refused, and nothing is left behind.
  expect((await open(managerA.session, ids.coSoB)).status).toBe(403);
  expect(
    await connection.query.selectFrom('eduPhanAnh').select('id').execute(),
  ).toHaveLength(1);

  // The administrator opens one in branch B; the manager of A does not see it.
  const other = await data<{ id: number }>(await open(admin, ids.coSoB));
  const list = await data<{ rows: { id: number }[]; total: number }>(
    await post(managerA.session, '/phanAnh/danhSach', {}),
  );
  expect(list.rows.map((r) => r.id)).toEqual([id]);
  expect(
    (await post(managerA.session, '/phanAnh/chiTiet', { id: other.id })).status,
  ).toBe(404);
  expect(
    (
      await post(managerA.session, '/phanAnh/capNhat', {
        id: other.id,
        trangThai: 'dang_xu_ly',
      })
    ).status,
  ).toBe(404);

  // The accountant reads every branch but changes nothing.
  const all = await data<{ total: number }>(
    await post(keToan.session, '/phanAnh/danhSach', {}),
  );
  expect(all.total).toBe(2);
  expect((await open(keToan.session, ids.coSoA)).status).toBe(403);
  expect(
    (await post(keToan.session, '/phanAnh/capNhat', { id, mucDo: 'nhe' }))
      .status,
  ).toBe(403);
});

test('a complaint is resolved only with a resolution, then asked about and counted', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, ids } = await setup(testApp, connection);
  const { id } = await data<{ id: number }>(
    await open(managerA.session, ids.coSoA, { mucDo: 'nghiem_trong' }),
  );

  // Closing needs a resolution first; resolving needs how it was resolved (400).
  expect(
    (
      await post(managerA.session, '/phanAnh/capNhat', {
        id,
        trangThai: 'da_giai_quyet',
      })
    ).status,
  ).toBe(400);
  expect(
    (
      await post(managerA.session, '/phanAnh/capNhat', {
        id,
        trangThai: 'dong',
      })
    ).status,
  ).toBe(400);
  expect(
    (await post(managerA.session, '/phanAnh/hoiHaiLong', { id, diem: 4 }))
      .status,
  ).toBe(400);

  expect(
    (
      await post(managerA.session, '/phanAnh/capNhat', {
        id,
        trangThai: 'da_giai_quyet',
        nguyenNhan: 'lich_hoc',
        cachGiaiQuyet: 'Đã đưa lớp về giờ cũ.',
      })
    ).status,
  ).toBe(200);
  const resolved = await connection.query
    .selectFrom('eduPhanAnh')
    .select(['trangThai', 'giaiQuyetLuc', 'nguyenNhan'])
    .where('id', '=', id)
    .executeTakeFirstOrThrow();
  expect(resolved.trangThai).toBe('da_giai_quyet');
  expect(resolved.giaiQuyetLuc).toBeTruthy();

  // The survey is tied to the complaint.
  expect(
    (await post(managerA.session, '/phanAnh/hoiHaiLong', { id, diem: 4 }))
      .status,
  ).toBe(200);
  const talks = await connection.query
    .selectFrom('eduTuongTac')
    .select(['phanAnhId', 'loai', 'diemHaiLong'])
    .execute();
  expect(talks).toEqual([{ phanAnhId: id, loai: 'khao_sat', diemHaiLong: 4 }]);
  expect(
    (
      await post(managerA.session, '/phanAnh/capNhat', {
        id,
        trangThai: 'dong',
      })
    ).status,
  ).toBe(200);

  const stats = await data<{
    tong: number;
    dungHan: number;
    csat: number;
    theoNguyenNhan: Record<string, number>;
  }>(await post(admin, '/phanAnh/thongKe', {}));
  expect(stats).toMatchObject({
    tong: 1,
    dungHan: 1,
    csat: 4,
    theoNguyenNhan: { lich_hoc: 1 },
  });
  const detail = await data<{
    phanAnh: { quaHan: boolean };
    tuongTac: unknown[];
  }>(await post(managerA.session, '/phanAnh/chiTiet', { id }));
  expect(detail.phanAnh.quaHan).toBe(false);
  expect(detail.tuongTac).toHaveLength(1);
});

test('raising the severity moves the deadline and marks the escalation; lowering it moves it back', async ({
  testApp,
  connection,
}) => {
  const { managerA, ids } = await setup(testApp, connection);
  const { id } = await data<{ id: number }>(
    await open(managerA.session, ids.coSoA, { mucDo: 'nhe' }),
  );
  const read = () =>
    connection.query
      .selectFrom('eduPhanAnh')
      .select(['mucDo', 'hanXuLy', 'createdAt', 'nangCapLuc'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
  const hours = async () => {
    const row = await read();
    return (
      (new Date(row.hanXuLy as string).getTime() -
        new Date(row.createdAt as string).getTime()) /
      3_600_000
    );
  };
  expect(await hours()).toBe(168);
  expect(
    (
      await post(managerA.session, '/phanAnh/capNhat', {
        id,
        mucDo: 'rat_nghiem_trong',
      })
    ).status,
  ).toBe(200);
  expect(await hours()).toBe(48);
  expect((await read()).nangCapLuc).toBeTruthy();
  expect(
    (
      await post(managerA.session, '/phanAnh/capNhat', {
        id,
        mucDo: 'trung_binh',
      })
    ).status,
  ).toBe(200);
  expect(await hours()).toBe(120);
});
