import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// V-16: the suggested comment says only what the register says. No data, no sentence. Every name is made up.

type Q = Parameters<typeof seedSchool>[0];

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Q,
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'gy-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'gy-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'gy-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  return { hlvA, ids };
}

/** One lesson of the class of student A with one line of the register. */
async function lesson(
  connection: Q,
  ids: Awaited<ReturnType<typeof setup>>['ids'],
  day: number,
  line: Record<string, unknown>,
): Promise<void> {
  const ngay = `2026-11-${String(day).padStart(2, '0')}`;
  await connection.query
    .insertInto('eduBuoiHoc')
    .values({ lopId: ids.lopA, ngay, gioBatDau: '18:00', gioKetThuc: '19:30' })
    .execute();
  const buoi = await connection.query
    .selectFrom('eduBuoiHoc')
    .select('id')
    .where('ngay', '=', ngay)
    .where('lopId', '=', ids.lopA)
    .executeTakeFirstOrThrow();
  await connection.query
    .insertInto('eduDiemDanh')
    .values({
      buoiHocId: Number(buoi.id),
      hocVienId: ids.hocVienA,
      soBuoiDaTru: 0,
      ...line,
    })
    .execute();
}

const suggest = async (
  who: Awaited<ReturnType<typeof adminSession>>,
  hocVienId: number,
): Promise<string> => {
  const response = await post(who, '/nhanXet/aiGoiY', {
    hocVienId,
    thang: '2026-11',
  });
  expect(response.status).toBe(200);
  return ((await response.json()) as { data: { goiY: string } }).data.goiY;
};

test('a student with no lesson in the period gets an empty suggestion', async ({
  testApp,
  connection,
}) => {
  const { hlvA, ids } = await setup(testApp, connection);
  expect(await suggest(hlvA.session, ids.hocVienA)).toBe('');
});

test('with attendance only, the suggestion is one sentence about attendance', async ({
  testApp,
  connection,
}) => {
  const { hlvA, ids } = await setup(testApp, connection);
  await lesson(connection, ids, 3, { trangThai: 'co_mat' });
  await lesson(connection, ids, 10, { trangThai: 'vang_co_phep' });
  const text = await suggest(hlvA.session, ids.hocVienA);
  expect(text).toMatch(
    /^Trong tháng 11\/2026, con .+ tham gia 1\/2 buổi học\.$/,
  );
});

test('homework is mentioned only when the register shows it; scores and lesson notes are never copied', async ({
  testApp,
  connection,
}) => {
  const { hlvA, ids } = await setup(testApp, connection);
  await lesson(connection, ids, 3, {
    trangThai: 'co_mat',
    daLamBtvn: true,
    yThucDiem: 4,
    nhanXet: 'Ghi chú riêng của buổi học',
  });
  await lesson(connection, ids, 10, { trangThai: 'co_mat' });
  const text = await suggest(hlvA.session, ids.hocVienA);
  // The two facts and nothing else.
  expect(text).toMatch(
    /^Trong tháng 11\/2026, con .+ tham gia đủ 2\/2 buổi học\. Con đã làm bài tập về nhà ở 1 buổi\.$/,
  );
  expect(text).not.toContain('Ghi chú riêng');
  expect(text).not.toContain('/10');
  expect(text).not.toContain('tập trung');
});
