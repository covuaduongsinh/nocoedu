import { expect } from 'vitest';

import { todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// D1-11: marking many terms as "the parent was told" in one request.
const BULK = '/phieuBao/ghiHangLoat';

type Q = Parameters<typeof seedSchool>[0];

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Q,
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'hl-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'hl-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'hl-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'hl-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  await connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: 1 })
    .where('id', 'in', [ids.hocVienA, ids.hocVienB])
    .execute();
  return { admin, hlvA, managerA, keToan, ids };
}

async function packageOf(
  connection: Q,
  hocVienId: number,
  ngayMua = '2026-10-01',
): Promise<number> {
  await connection.query
    .insertInto('eduGoiHoc')
    .values({
      hocVienId,
      soBuoi: 20,
      donGia: 150000,
      thanhTien: 3000000,
      ngayMua,
      nguoiTaoId: 'seed',
    })
    .execute();
  const row = await connection.query
    .selectFrom('eduGoiHoc')
    .select('id')
    .where('hocVienId', '=', hocVienId)
    .where('ngayMua', '=', ngayMua)
    .executeTakeFirstOrThrow();
  return Number(row.id);
}

const json = async <T = Record<string, any>>(response: Response): Promise<T> =>
  (await response.json()) as T;

const marksOf = (connection: Q) =>
  connection.query
    .selectFrom('eduPhieuBao')
    .select(['hocVienId', 'goiHocId', 'ngay', 'soBuoiConLai', 'nguoiBaoId'])
    .orderBy('id')
    .execute();

test('many terms are marked at once, once a day each, and a repeat writes nothing', async ({
  testApp,
  connection,
}) => {
  const { keToan, ids } = await setup(testApp, connection);
  const packA = await packageOf(connection, ids.hocVienA);
  const packB = await packageOf(connection, ids.hocVienB);

  const first = await post(keToan.session, BULK, {
    muc: [
      { hocVienId: ids.hocVienA, goiHocId: packA },
      { hocVienId: ids.hocVienB, goiHocId: packB },
      // The same term twice in one request is one mark.
      { hocVienId: ids.hocVienA, goiHocId: packA },
    ],
  });
  expect(first.status).toBe(201);
  expect((await json(first)).data).toEqual({
    ngay: todayVn(),
    moi: 2,
    daCo: 0,
  });
  expect(await marksOf(connection)).toEqual([
    {
      hocVienId: ids.hocVienA,
      goiHocId: packA,
      ngay: todayVn(),
      soBuoiConLai: 1,
      nguoiBaoId: keToan.id,
    },
    {
      hocVienId: ids.hocVienB,
      goiHocId: packB,
      ngay: todayVn(),
      soBuoiConLai: 1,
      nguoiBaoId: keToan.id,
    },
  ]);

  // Pressing the button again, or marking one of them alone through the old route, never marks anybody twice.
  const again = await post(keToan.session, BULK, {
    muc: [
      { hocVienId: ids.hocVienA, goiHocId: packA },
      { hocVienId: ids.hocVienB, goiHocId: packB },
    ],
  });
  expect(again.status).toBe(200);
  expect((await json(again)).data).toMatchObject({ moi: 0, daCo: 2 });
  const alone = await post(keToan.session, '/phieuBao/ghi', {
    hocVienId: ids.hocVienA,
    goiHocId: packA,
  });
  expect((await json(alone)).data.moi).toBe(false);
  expect(await marksOf(connection)).toHaveLength(2);
});

test('two requests together mark each student once', async ({
  testApp,
  connection,
}) => {
  const { keToan, ids } = await setup(testApp, connection);
  const packA = await packageOf(connection, ids.hocVienA);
  const packB = await packageOf(connection, ids.hocVienB);
  const body = {
    muc: [
      { hocVienId: ids.hocVienA, goiHocId: packA },
      { hocVienId: ids.hocVienB, goiHocId: packB },
    ],
  };
  const answers = await Promise.all([
    post(keToan.session, BULK, body),
    post(keToan.session, BULK, body),
    post(keToan.session, BULK, body),
  ]);
  expect(answers.every((answer) => answer.status < 300)).toBe(true);
  const created = await Promise.all(
    answers.map(async (answer) => (await json(answer)).data.moi as number),
  );
  expect(created.reduce((sum, n) => sum + n, 0)).toBe(2);
  expect(await marksOf(connection)).toHaveLength(2);
});

test('the permission, the scope, the package and the size are checked before anything is written', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, managerA, ids } = await setup(testApp, connection);
  const packA = await packageOf(connection, ids.hocVienA);
  const packB = await packageOf(connection, ids.hocVienB);

  // A coach does not collect tuition: 403.
  expect(
    (
      await post(hlvA.session, BULK, {
        muc: [{ hocVienId: ids.hocVienA, goiHocId: packA }],
      })
    ).status,
  ).toBe(403);

  // One student outside the scope fails the whole request: the first one is not marked either.
  const outside = await post(managerA.session, BULK, {
    muc: [
      { hocVienId: ids.hocVienA, goiHocId: packA },
      { hocVienId: ids.hocVienB, goiHocId: packB },
    ],
  });
  expect(outside.status).toBe(404);
  expect((await json(outside)).error.reason).toBe('EDU_STUDENT_NOT_FOUND');

  // A package of another student is not this student's term.
  const wrong = await post(admin, BULK, {
    muc: [{ hocVienId: ids.hocVienA, goiHocId: packB }],
  });
  expect(wrong.status).toBe(404);
  expect((await json(wrong)).error.reason).toBe('EDU_PACKAGE_NOT_FOUND');
  expect(await marksOf(connection)).toEqual([]);

  // Empty and more than 100 are refused.
  expect((await post(admin, BULK, { muc: [] })).status).toBe(400);
  expect(
    (
      await post(admin, BULK, {
        muc: Array.from({ length: 101 }, (_, i) => ({
          hocVienId: i + 1,
          goiHocId: null,
        })),
      })
    ).status,
  ).toBe(400);

  // The manager marks a student of their own branch, with no package (a manual adjustment term).
  expect(
    (
      await post(managerA.session, BULK, {
        muc: [{ hocVienId: ids.hocVienA, goiHocId: null }],
      })
    ).status,
  ).toBe(201);
  expect(await marksOf(connection)).toHaveLength(1);
});

test('the route needs a session', async ({ testApp, connection, request }) => {
  await setup(testApp, connection);
  const response = await request(BULK, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
    },
    body: '{}',
  });
  expect(response.status).toBe(401);
});
