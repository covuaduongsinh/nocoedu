import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// The quick search (G3, M17). Every name and phone is made up.

interface Group {
  id: number;
  hoTen?: string;
  ten?: string;
  dienThoaiCuoi?: string | null;
  soDienThoai?: unknown;
}
interface Body {
  data: { lienHe: Group[]; phuHuynh: Group[]; hocVien: Group[]; lop: Group[] };
}

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const boss = await userWithRole(testApp, admin, 'tn-qt', 'edu_quan_tri');
  const hlvA = await userWithRole(testApp, admin, 'tn-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'tn-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'tn-ql-a',
    'edu_quan_ly_co_so',
  );
  const accountant = await userWithRole(testApp, admin, 'tn-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = connection.query;
  for (const [hoTen, coSoId, soDienThoai] of [
    ['Phụ huynh Sao Mai', ids.coSoA, '0912345678'],
    ['Phụ huynh Sao Hôm', ids.coSoB, '0987654321'],
  ] as const) {
    await q
      .insertInto('eduLienHe')
      .values({
        hoTen,
        soDienThoai,
        coSoId,
        trangThai: 'moi',
        ngayTao: '2026-12-01',
      })
      .execute();
  }
  return { boss, hlvA, managerA, accountant, ids };
}

type Session = Awaited<ReturnType<typeof userWithRole>>['session'];
const search = (session: Session, body: object) =>
  post(session, '/timNhanh', body);
const names = (rows: readonly Group[]) =>
  rows.map((row) => row.hoTen ?? row.ten);

test('the quick search answers each group only inside the branch of the caller', async ({
  testApp,
  request,
  connection,
}) => {
  const { boss, managerA, ids } = await setup(testApp, connection);

  // Not signed in.
  const anonymous = await request('/timNhanh', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost' },
    body: JSON.stringify({ q: 'Sao' }),
  });
  expect(anonymous.status).toBe(401);

  // The administrator sees both branches.
  const all = await search(boss.session, { q: 'sao' });
  expect(all.status).toBe(200);
  expect(names(((await all.json()) as Body).data.lienHe).sort()).toEqual([
    'Phụ huynh Sao Hôm',
    'Phụ huynh Sao Mai',
  ]);

  // The manager of A sees the contact of A only, never the one of B, whatever the case of the text.
  const own = (await (
    await search(managerA.session, { q: 'SAO' })
  ).json()) as Body;
  expect(names(own.data.lienHe)).toEqual(['Phụ huynh Sao Mai']);

  const students = (await (
    await search(managerA.session, { q: 'Mẫu' })
  ).json()) as Body;
  expect(students.data.hocVien.map((row) => row.id)).toEqual([ids.hocVienA]);
  expect(students.data.lop.map((row) => row.id)).toEqual([ids.lopA]);
});

test('a phone search finds the contact and answers only the last four digits', async ({
  testApp,
  connection,
}) => {
  const { boss } = await setup(testApp, connection);

  const response = await search(boss.session, { q: '0912 345' });
  expect(response.status).toBe(200);
  const text = await response.text();
  const body = JSON.parse(text) as Body;
  expect(names(body.data.lienHe)).toEqual(['Phụ huynh Sao Mai']);
  expect(body.data.lienHe[0]?.dienThoaiCuoi).toBe('5678');
  // The whole number is never in the answer.
  expect(text).not.toContain('0912345678');
});

test('a coach does not see the contacts, an accountant without the lists is refused', async ({
  testApp,
  connection,
}) => {
  const { hlvA, accountant } = await setup(testApp, connection);

  const coach = await search(hlvA.session, { q: 'Sao' });
  expect(coach.status).toBe(200);
  expect(((await coach.json()) as Body).data.lienHe).toEqual([]);

  const accounting = await search(accountant.session, { q: 'Sao' });
  expect([200, 403]).toContain(accounting.status);
  if (accounting.status === 200) {
    expect(((await accounting.json()) as Body).data.lienHe).toEqual([]);
  }
});

test('the text and the number of rows are bounded', async ({
  testApp,
  connection,
}) => {
  const { boss } = await setup(testApp, connection);

  for (const q of ['a', ' ', 'x'.repeat(61)]) {
    expect((await search(boss.session, { q })).status).toBe(400);
  }
  expect((await search(boss.session, { q: 'Mẫu', limit: 11 })).status).toBe(
    400,
  );
  const one = (await (
    await search(boss.session, { q: 'Mẫu', limit: 1 })
  ).json()) as Body;
  expect(one.data.hocVien).toHaveLength(1);
  expect(one.data.lop).toHaveLength(1);
});
