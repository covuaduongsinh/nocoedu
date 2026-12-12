import { expect } from 'vitest';

import { todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

/**
 * E-03 PR2 (`docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`): a postponement must choose its make-up, a
 * postponed session without one is listed until it gets one or becomes "no make-up", and neither choice changes a
 * student's sessions.
 */
const PATH = '/buoiHoc/hoanHuy';
const LIST = '/buoiHoc/choBu';
const later = (days: number) =>
  new Date(Date.parse(`${todayVn()}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
const MAKEUP = { ngay: later(7), gioBatDau: '08:00', gioKetThuc: '09:30' };

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'cb-hlv-a', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'cb-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  const insert = async (lopId: number, ngay: string) => {
    await q
      .insertInto('eduBuoiHoc')
      .values({ lopId, ngay, gioBatDau: '17:30', gioKetThuc: '19:00' })
      .execute();
    const row = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .where('lopId', '=', lopId)
      .where('ngay', '=', ngay)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  const a1 = await insert(ids.lopA, later(1));
  const a2 = await insert(ids.lopA, later(2));
  const a3 = await insert(ids.lopA, later(3));
  const b1 = await insert(ids.lopB, later(1));
  for (const id of [ids.hocVienA, ids.hocVienB]) {
    await q
      .updateTable('eduHocVien')
      .set({ soBuoiConLai: 10 })
      .where('id', '=', id)
      .execute();
  }
  const session = async (id: number) =>
    q
      .selectFrom('eduBuoiHoc')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
  return { admin, hlvA, managerA, ids, q, a1, a2, a3, b1, session };
}

const reasonOf = async (response: Response) =>
  ((await response.json()) as { error?: { reason?: string } }).error?.reason;

interface Waiting {
  id: number;
  lop: string;
  buSauHan: string | null;
  quaHan: boolean;
}
const listOf = async (session: Parameters<typeof post>[0]) => {
  const response = await post(session, LIST, {});
  expect(response.status).toBe(200);
  return (
    (await response.json()) as { data: { tong: number; buoi: Waiting[] } }
  ).data;
};

test('postponing with neither a make-up nor a later deadline is refused and changes nothing', async ({
  testApp,
  connection,
}) => {
  const { managerA, a1, session } = await setup(testApp, connection);
  const call = (body: object) =>
    post(managerA.session, PATH, {
      buoiHocId: a1,
      loai: 'hoan',
      lyDo: 'HLV ốm',
      ...body,
    });

  const bare = await call({});
  expect(bare.status).toBe(400);
  expect(await reasonOf(bare)).toBe('EDU_MAKEUP_REQUIRED');
  const both = await call({ buoiBu: MAKEUP, buSauHan: later(10) });
  expect(both.status).toBe(400);
  expect(await reasonOf(both)).toBe('EDU_MAKEUP_ONE_CHOICE');
  const past = await call({ buSauHan: later(-1) });
  expect(past.status).toBe(400);
  expect(await reasonOf(past)).toBe('EDU_MAKEUP_IN_PAST');
  const cancelWithDeadline = await post(managerA.session, PATH, {
    buoiHocId: a1,
    loai: 'huy',
    lyDo: 'HLV ốm',
    buSauHan: later(10),
  });
  expect(cancelWithDeadline.status).toBe(400);
  expect(await reasonOf(cancelWithDeadline)).toBe('EDU_MAKEUP_NOT_ALLOWED');
  expect(await session(a1)).toMatchObject({
    trangThai: 'du_kien',
    buSauHan: null,
  });
});

test('"make up later" with a deadline is accepted and the session waits on the list until it is made up or cancelled', async ({
  testApp,
  connection,
}) => {
  const { managerA, admin, hlvA, a1, a2, a3, b1, session } = await setup(
    testApp,
    connection,
  );
  const postpone = (id: number, body: object) =>
    post(managerA.session, PATH, {
      buoiHocId: id,
      loai: 'hoan',
      lyDo: 'Sửa chữa trung tâm',
      ...body,
    });

  expect((await postpone(a1, { buSauHan: later(20) })).status).toBe(200);
  expect((await postpone(a2, { buSauHan: later(5) })).status).toBe(200);
  // Made up at once: never on the list.
  expect((await postpone(a3, { buoiBu: MAKEUP })).status).toBe(200);
  expect(await session(a1)).toMatchObject({
    trangThai: 'hoan',
    buSauHan: later(20),
  });
  expect((await session(a3)).buSauHan).toBeNull();
  // Branch B: the administrator postpones it; manager A never sees it.
  expect(
    (
      await post(admin, PATH, {
        buoiHocId: b1,
        loai: 'hoan',
        lyDo: 'HLV ốm',
        buSauHan: later(1),
      })
    ).status,
  ).toBe(200);

  let list = await listOf(managerA.session);
  expect(list.tong).toBe(2);
  // Nearest deadline first.
  expect(list.buoi.map((row) => [row.id, row.buSauHan])).toEqual([
    [a2, later(5)],
    [a1, later(20)],
  ]);
  expect(list.buoi[0]).toMatchObject({ lop: 'Lớp Mẫu A1', quaHan: false });
  expect((await listOf(admin)).buoi.map((row) => row.id)).toEqual([b1, a2, a1]);
  // A coach may not call sessions off and does not read the list.
  expect((await post(hlvA.session, LIST, {})).status).toBe(403);

  // The deadline can be moved while no make-up exists.
  expect((await postpone(a1, { buSauHan: later(4) })).status).toBe(200);
  expect((await session(a1)).buSauHan).toBe(later(4));

  // a2 gets its make-up: it leaves the list.
  expect(
    (await postpone(a2, { buoiBu: { ...MAKEUP, ngay: later(8) } })).status,
  ).toBe(200);
  list = await listOf(managerA.session);
  expect(list.buoi.map((row) => row.id)).toEqual([a1]);

  // a1 is switched to "no make-up": it leaves the list, its reason stays.
  expect(
    (
      await post(managerA.session, PATH, {
        buoiHocId: a1,
        loai: 'huy',
        lyDo: 'Không dạy bù được',
      })
    ).status,
  ).toBe(200);
  expect(await session(a1)).toMatchObject({
    trangThai: 'huy',
    buSauHan: null,
    lyDoNghi: 'Sửa chữa trung tâm',
  });
  expect((await listOf(managerA.session)).tong).toBe(0);

  // A session that was made up cannot be switched to "no make-up", nor get a deadline.
  const made = await post(managerA.session, PATH, {
    buoiHocId: a2,
    loai: 'huy',
    lyDo: 'Đổi ý',
  });
  expect(made.status).toBe(400);
  expect(await reasonOf(made)).toBe('EDU_MAKEUP_EXISTS');
  const deadline = await postpone(a2, { buSauHan: later(9) });
  expect(deadline.status).toBe(400);
  expect(await reasonOf(deadline)).toBe('EDU_MAKEUP_EXISTS');
  expect(await session(a2)).toMatchObject({ trangThai: 'hoan' });
  // A cancelled session takes no make-up any more.
  const reopened = await postpone(a1, { buSauHan: later(9) });
  expect(reopened.status).toBe(400);
  expect(await reasonOf(reopened)).toBe('EDU_SESSION_CALLED_OFF');
});

test("choosing postpone or cancel never changes a student's sessions", async ({
  testApp,
  connection,
}) => {
  const { managerA, ids, q, a1, a2 } = await setup(testApp, connection);
  const snapshot = async () => ({
    students: (
      await q
        .selectFrom('eduHocVien')
        .select(['id', 'soBuoiConLai'])
        .orderBy('id')
        .execute()
    ).map((row: { id: unknown; soBuoiConLai: unknown }) => [
      Number(row.id),
      Number(row.soBuoiConLai),
    ]),
    ledger: (await q.selectFrom('eduSoDuNhatKy').select('id').execute()).length,
    marks: (await q.selectFrom('eduDiemDanh').select('id').execute()).length,
  });
  const before = await snapshot();
  expect(before.students).toContainEqual([ids.hocVienA, 10]);

  const call = (body: object) => post(managerA.session, PATH, body);
  expect(
    (
      await call({
        buoiHocId: a1,
        loai: 'hoan',
        lyDo: 'HLV ốm',
        buSauHan: later(6),
      })
    ).status,
  ).toBe(200);
  expect(await snapshot()).toEqual(before);
  expect(
    (await call({ buoiHocId: a1, loai: 'huy', lyDo: 'Không bù' })).status,
  ).toBe(200);
  expect(await snapshot()).toEqual(before);
  expect(
    (await call({ buoiHocId: a2, loai: 'huy', lyDo: 'HLV ốm' })).status,
  ).toBe(200);
  expect(await snapshot()).toEqual(before);
});
