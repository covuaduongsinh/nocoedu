import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

type Group = { value: unknown; count: number; soBuoiConLai: number };
type BangJson = {
  data: Record<string, unknown>[];
  meta: {
    total: number;
    totals: { soBuoiConLai: number };
    groups?: Group[];
  };
};

test('students table: grouping, totals and one-cell edits stay inside the caller scope', async ({
  testApp,
  connection,
  request,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'bp-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'bp-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'bp-ql-a',
    'edu_quan_ly_co_so',
  );
  await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });

  const bang = async (session: typeof admin, query = '') => {
    const res = await session.fetch(`/hocVien/bang?pageSize=100${query}`);
    expect(res.status).toBe(200);
    return (await res.json()) as BangJson;
  };
  const sum = (rows: Record<string, unknown>[]) =>
    rows.reduce((all, row) => all + Number(row.soBuoiConLai ?? 0), 0);

  // Totals cover the whole filtered result, not only the page that is returned.
  const all = await bang(admin);
  const target = all.data[0]!;
  await connection.query
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: 7 })
    .where('id', '=', Number(target.id))
    .execute();
  const firstPage = await admin.fetch('/hocVien/bang?pageSize=1');
  const firstBody = (await firstPage.json()) as BangJson;
  expect(firstBody.meta.totals.soBuoiConLai).toBe(sum(all.data) + 7);
  expect(firstBody.meta.groups).toBeUndefined();

  // Groups carry their own count and total, and rows of a group are returned together.
  const grouped = await bang(admin, '&groupBy=coSoId');
  const ids = grouped.data.map((row) => Number(row.coSoId));
  expect(ids).toEqual([...ids].sort((a, b) => a - b));
  expect(grouped.meta.groups!.reduce((n, g) => n + g.count, 0)).toBe(
    grouped.meta.total,
  );
  expect(grouped.meta.groups!.reduce((n, g) => n + g.soBuoiConLai, 0)).toBe(
    grouped.meta.totals.soBuoiConLai,
  );

  // A branch manager's totals and groups never include another branch.
  const mine = await bang(managerA.session, '&groupBy=coSoId');
  expect(mine.meta.groups).toHaveLength(1);
  expect(mine.meta.groups![0]!.count).toBe(mine.meta.total);
  expect(mine.meta.totals.soBuoiConLai).toBe(sum(mine.data));

  const badGroup = await admin.fetch('/hocVien/bang?groupBy=ghiChuHlv');
  expect(badGroup.status).toBe(400);

  // One-cell edit.
  const edit = async (
    session: typeof admin,
    id: unknown,
    field: string,
    value: unknown,
    expected?: unknown,
  ) => {
    const row = await read(id);
    return post(session, '/hocVien/suaO', {
      id: Number(id),
      field,
      value,
      expected: expected ?? row[field as keyof typeof row] ?? '',
    });
  };
  const read = async (id: unknown) =>
    connection.query
      .selectFrom('eduHocVien')
      .select(['hoTen', 'namSinh', 'trangThai', 'soBuoiConLai'])
      .where('id', '=', Number(id))
      .executeTakeFirstOrThrow();

  const anon = await request('/hocVien/suaO', { method: 'POST' });
  expect(anon.status).toBe(401);

  const own = mine.data[0]!;
  expect(
    (await edit(managerA.session, own.id, 'hoTen', 'Học viên Mẫu Sửa')).status,
  ).toBe(200);
  expect((await edit(managerA.session, own.id, 'namSinh', 2014)).status).toBe(
    200,
  );
  // A pause needs its reason: without it the cell refuses, with it the status changes.
  expect(
    (await edit(managerA.session, own.id, 'trangThai', 'tam_nghi')).status,
  ).toBe(400);
  expect(
    (
      await post(managerA.session, '/hocVien/suaO', {
        id: Number(own.id),
        field: 'trangThai',
        value: 'tam_nghi',
        expected: (await read(own.id)).trangThai,
        lyDo: 'suc_khoe',
      })
    ).status,
  ).toBe(200);
  expect(await read(own.id)).toMatchObject({
    hoTen: 'Học viên Mẫu Sửa',
    namSinh: 2014,
    trangThai: 'tam_nghi',
  });

  // Bad values and fields that are not editable in a cell are refused.
  expect((await edit(admin, own.id, 'namSinh', 1800)).status).toBe(400);
  expect((await edit(admin, own.id, 'hoTen', '  ')).status).toBe(400);
  expect((await edit(admin, own.id, 'trangThai', 'xoa')).status).toBe(400);
  expect((await edit(admin, own.id, 'soBuoiConLai', 99)).status).toBe(400);
  expect((await edit(admin, own.id, 'levelKey', 'vua')).status).toBe(400);

  // A coach has no manage grant; a manager cannot reach another branch.
  expect((await edit(hlvA.session, own.id, 'hoTen', 'X')).status).toBe(403);
  const mineIds = new Set(mine.data.map((row) => Number(row.id)));
  const other = all.data.find((row) => !mineIds.has(Number(row.id)))!;
  const before = await read(other.id);
  expect((await edit(managerA.session, other.id, 'hoTen', 'X')).status).toBe(
    404,
  );
  expect(await read(other.id)).toEqual(before);

  // Someone else changed the cell after this editor opened: refuse, keep their value.
  const stale = await edit(admin, own.id, 'hoTen', 'Ghi đè', 'Tên cũ lúc mở ô');
  expect(stale.status).toBe(400);
  expect(await stale.text()).toContain('EDU_CELL_CHANGED');
  expect((await read(own.id)).hoTen).toBe('Học viên Mẫu Sửa');
});
