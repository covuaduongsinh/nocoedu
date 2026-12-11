import { expect } from 'vitest';

import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

/**
 * Books on the shelf (V-23): a handout takes one, cancelling it puts it back, a count sets the figure from then on.
 * Made-up names only.
 */
type Who = Awaited<ReturnType<typeof adminSession>>;

const record = (who: Who, body: Record<string, unknown>) =>
  who.fetch('/tonSach/ghi', {
    method: 'POST',
    headers: {
      ...jsonHeaders(),
      'idempotency-key': `${Date.now()}.${crypto.randomUUID()}`,
    },
    body: JSON.stringify(body),
  });

test('a handout takes one book, cancelling it gives it back, and a count starts again', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const managerA = await userWithRole(
    testApp,
    admin,
    'ton-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, { managerA: managerA.id });
  const q = (connection as any).query;
  await q
    .insertInto('eduSach')
    .values({ kyHieu: 'S-MAU', ten: 'Sách Mẫu', giaBia: 60000, giaBan: 50000 })
    .execute();
  const sachId = Number(
    (
      await q
        .selectFrom('eduSach')
        .select('id')
        .where('kyHieu', '=', 'S-MAU')
        .executeTakeFirstOrThrow()
    ).id,
  );
  const shelf = async (coSoId: number): Promise<number | undefined> =>
    (
      (await (await post(admin, '/tonSach/xem', {})).json()) as {
        data: { rows: { sachId: number; coSoId: number; ton: number }[] };
      }
    ).data.rows.find((row) => row.sachId === sachId && row.coSoId === coSoId)
      ?.ton;
  const give = async () => {
    const response = await post(managerA.session, '/phatSach/ghi', {
      hocVienId: ids.hocVienA,
      sachId,
    });
    expect(response.status).toBe(201);
    return ((await response.json()) as { data: { id: number } }).data.id;
  };

  // Nothing written yet: no figure, and a handout is not refused.
  await give();
  expect(await shelf(ids.coSoA)).toBeUndefined();

  expect(
    (
      await record(managerA.session, {
        sachId,
        coSoId: ids.coSoA,
        loai: 'nhap',
        soLuong: 3,
      })
    ).status,
  ).toBe(200);
  // The handout made before the books were written down does not count.
  expect(await shelf(ids.coSoA)).toBe(3);

  const handout = await give();
  expect(await shelf(ids.coSoA)).toBe(2);

  // The manager cannot cancel; the administrator can, once.
  const cancel = { id: handout, lyDo: 'Ghi nhầm' };
  expect((await post(managerA.session, '/phatSach/huy', cancel)).status).toBe(
    403,
  );
  expect((await post(admin, '/phatSach/huy', cancel)).status).toBe(200);
  expect(await shelf(ids.coSoA)).toBe(3);
  expect((await post(admin, '/phatSach/huy', cancel)).status).toBe(400);
  // Its price is no longer taken from the book fund: only the first handout is.
  const fund = (
    (await (await post(admin, '/quySach/xem', {})).json()) as {
      data: { rows: { hocVienId: number; daPhat: number }[] };
    }
  ).data.rows.find((row) => row.hocVienId === ids.hocVienA);
  expect(fund?.daPhat).toBe(50000);

  // A move writes both ends.
  await record(managerA.session, {
    sachId,
    coSoId: ids.coSoA,
    loai: 'chuyen',
    soLuong: 2,
    denCoSoId: ids.coSoB,
  });
  expect(await shelf(ids.coSoA)).toBe(1);
  expect(await shelf(ids.coSoB)).toBe(2);

  // A count sets the figure from that moment on.
  await record(managerA.session, {
    sachId,
    coSoId: ids.coSoA,
    loai: 'kiem_ke',
    soLuong: 0,
  });
  expect(await shelf(ids.coSoA)).toBe(0);
  // An empty shelf only warns.
  await give();
  expect(await shelf(ids.coSoA)).toBe(-1);

  // Another branch is not the manager's to write to.
  expect(
    (
      await record(managerA.session, {
        sachId,
        coSoId: ids.coSoB,
        loai: 'nhap',
        soLuong: 1,
      })
    ).status,
  ).toBe(404);
});
