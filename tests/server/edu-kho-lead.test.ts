import { databaseManagerToken } from '@nocobase/db';
import { expect } from 'vitest';

import { recallIdleLeads } from '../../server/edu/kho-lead.js';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// The lead pool of a branch (G5). Every name and phone is made up.

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const boss = await userWithRole(testApp, admin, 'kl-qt', 'edu_quan_tri');
  const hlvA = await userWithRole(testApp, admin, 'kl-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'kl-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'kl-ql-a',
    'edu_quan_ly_co_so',
  );
  const managerA2 = await userWithRole(
    testApp,
    admin,
    'kl-ql-a2',
    'edu_quan_ly_co_so',
  );
  const accountant = await userWithRole(testApp, admin, 'kl-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  // A second manager of branch A.
  await connection.query
    .insertInto('eduCoSoQuanLy')
    .values({ coSoId: ids.coSoA, userId: managerA2.id })
    .execute();
  const lead = async (
    hoTen: string,
    coSoId: number,
    extra: Record<string, unknown> = {},
  ) => {
    await connection.query
      .insertInto('eduLienHe')
      .values({
        hoTen,
        soDienThoai: '0900000003',
        coSoId,
        trangThai: 'moi',
        ngayTao: '2026-12-10',
        ...extra,
      })
      .execute();
    const row = await connection.query
      .selectFrom('eduLienHe')
      .select('id')
      .where('hoTen', '=', hoTen)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  const stored = (id: number) =>
    connection.query
      .selectFrom('eduLienHe')
      .select(['nguoiPhuTrachId', 'phuTrachLuc', 'daThaLuc', 'lyDoTha'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
  return {
    admin,
    boss,
    hlvA,
    managerA,
    managerA2,
    accountant,
    ids,
    lead,
    stored,
  };
}

type Session = Awaited<ReturnType<typeof userWithRole>>['session'];
const take = (session: Session, lienHeId: number) =>
  post(session, '/khoLead/nhan', { lienHeId });
const reasonOf = async (response: Response) =>
  ((await response.json()) as { error?: { reason?: string } }).error?.reason;

test('taking a lead: the scope of the branch, closed leads, and the permission', async ({
  testApp,
  request,
  connection,
}) => {
  const { managerA, hlvA, accountant, ids, lead, stored } = await setup(
    testApp,
    connection,
  );
  const inA = await lead('Lead Mẫu A', ids.coSoA);
  const inB = await lead('Lead Mẫu B', ids.coSoB);
  const done = await lead('Lead Chốt A', ids.coSoA, { trangThai: 'da_chot' });

  const anonymous = await request('/khoLead/nhan', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost' },
    body: JSON.stringify({ lienHeId: inA }),
  });
  expect(anonymous.status).toBe(401);
  expect((await take(hlvA.session, inA)).status).toBe(403);
  expect((await take(accountant.session, inA)).status).toBe(403);

  // The manager of A takes a lead of A; again is a no-op, a lead of B is "not found", a closed one is refused.
  expect((await take(managerA.session, inA)).status).toBe(200);
  const first = await stored(inA);
  expect(first.nguoiPhuTrachId).toBe(managerA.id);
  expect(first.phuTrachLuc).not.toBeNull();
  expect((await take(managerA.session, inA)).status).toBe(200);
  const refused = await take(managerA.session, inB);
  expect(refused.status).toBe(404);
  expect(await reasonOf(refused)).toBe('EDU_CONTACT_NOT_FOUND');
  const closed = await take(managerA.session, done);
  expect(closed.status).toBe(400);
  expect(await reasonOf(closed)).toBe('EDU_LEAD_CLOSED');
  expect((await stored(done)).nguoiPhuTrachId).toBeNull();
});

test('two people taking the same lead at once: one wins, the other is told', async ({
  testApp,
  connection,
}) => {
  const { boss, managerA, managerA2, ids, lead, stored } = await setup(
    testApp,
    connection,
  );
  const contenders = [boss, managerA, managerA2];
  for (let round = 0; round < 5; round += 1) {
    const id = await lead(`Lead Đua ${round}`, ids.coSoA);
    const answers = await Promise.all(
      contenders.map((person) => take(person.session, id)),
    );
    const winners = contenders.filter((_, i) => answers[i]?.status === 200);
    const losers = answers.filter((answer) => answer.status === 409);
    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(2);
    for (const loser of losers)
      expect(await reasonOf(loser)).toBe('EDU_LEAD_TAKEN');
    // The owner in the database is the one who was told yes.
    expect((await stored(id)).nguoiPhuTrachId).toBe(winners[0]?.id);
  }
});

test('giving a lead goes to an administrator or a manager of its branch only', async ({
  testApp,
  connection,
}) => {
  const { boss, managerA, managerA2, hlvA, ids, lead, stored } = await setup(
    testApp,
    connection,
  );
  const id = await lead('Lead Giao', ids.coSoA);
  await take(managerA.session, id);

  const give = (nguoiId: string) =>
    post(managerA.session, '/khoLead/giao', { lienHeId: id, nguoiId });
  const toCoach = await give(hlvA.id);
  expect(toCoach.status).toBe(400);
  expect(await reasonOf(toCoach)).toBe('EDU_LEAD_RECEIVER_NOT_ALLOWED');
  expect((await give('khong-co-ai')).status).toBe(400);
  expect((await stored(id)).nguoiPhuTrachId).toBe(managerA.id);

  expect((await give(managerA2.id)).status).toBe(200);
  expect((await stored(id)).nguoiPhuTrachId).toBe(managerA2.id);
  expect((await give(boss.id)).status).toBe(200);
  expect((await stored(id)).nguoiPhuTrachId).toBe(boss.id);

  // The people it can be given to are the administrators and the managers of that branch.
  const receivers = (await (
    await post(managerA.session, '/khoLead/nguoiNhan', { lienHeId: id })
  ).json()) as { data: { nguoi: { id: string }[] } };
  const listed = receivers.data.nguoi.map((person) => person.id);
  expect(listed).toEqual(
    expect.arrayContaining([boss.id, managerA.id, managerA2.id]),
  );
  expect(listed).not.toContain(hlvA.id);
});

test('putting a lead back needs a reason, and it can be taken again', async ({
  testApp,
  connection,
}) => {
  const { managerA, managerA2, ids, lead, stored } = await setup(
    testApp,
    connection,
  );
  const id = await lead('Lead Thả', ids.coSoA);
  const release = (session: Session, lyDo: string) =>
    post(session, '/khoLead/tha', { lienHeId: id, lyDo });

  // Already in the pool.
  const inPool = await release(managerA.session, 'Không còn nhu cầu');
  expect(inPool.status).toBe(409);
  expect(await reasonOf(inPool)).toBe('EDU_LEAD_IN_POOL');

  await take(managerA.session, id);
  expect((await release(managerA.session, '')).status).toBe(400);
  expect((await release(managerA.session, 'x'.repeat(201))).status).toBe(400);
  expect((await release(managerA.session, 'Đang quá tải')).status).toBe(200);
  const back = await stored(id);
  expect(back).toMatchObject({
    nguoiPhuTrachId: null,
    phuTrachLuc: null,
    lyDoTha: 'Đang quá tải',
  });
  expect(back.daThaLuc).not.toBeNull();

  // Somebody else takes it and the earlier owner cannot put it back from under them.
  expect((await take(managerA2.session, id)).status).toBe(200);
  const after = await stored(id);
  expect(after).toMatchObject({
    nguoiPhuTrachId: managerA2.id,
    daThaLuc: null,
    lyDoTha: null,
  });
});

test('the board names who has each lead, only for what the caller sees, and the record API cannot hand a lead over', async ({
  testApp,
  connection,
}) => {
  const { managerA, boss, ids, lead } = await setup(testApp, connection);
  const mine = await lead('Lead Của Tôi', ids.coSoA);
  const free = await lead('Lead Trống', ids.coSoA);
  const theirs = await lead('Lead Cơ Sở B', ids.coSoB, {
    nguoiPhuTrachId: boss.id,
  });
  await take(managerA.session, mine);

  const owners = (await (
    await post(managerA.session, '/khoLead/nguoiPhuTrach', {
      lienHeIds: [mine, free, theirs],
    })
  ).json()) as {
    data: {
      nguoi: { lienHeId: number; ten: string; laToi: boolean }[];
    };
  };
  // Only the lead of A that has somebody: not the free one, not the one of branch B.
  expect(owners.data.nguoi).toHaveLength(1);
  expect(owners.data.nguoi[0]).toMatchObject({ lienHeId: mine, laToi: true });
  expect(owners.data.nguoi[0]?.ten).not.toBe('');

  // The ownership columns are readable but not writable through the generic update.
  const direct = await post(managerA.session, '/lienHe/updateOne', {
    filter: { id: free },
    values: { nguoiPhuTrachId: managerA.id },
  });
  expect([400, 403]).toContain(direct.status);
  const row = await connection.query
    .selectFrom('eduLienHe')
    .select('nguoiPhuTrachId')
    .where('id', '=', free)
    .executeTakeFirstOrThrow();
  expect(row.nguoiPhuTrachId).toBeNull();
});

test('the nightly recall does nothing for a branch without the switch and puts idle leads back for one with it', async ({
  testApp,
  connection,
}) => {
  const { boss, ids, lead, stored } = await setup(testApp, connection);
  const database = testApp.application.container.resolve(databaseManagerToken);
  const now = new Date('2026-12-31T05:00:00Z');
  const idle = new Date('2026-12-01T05:00:00Z');
  const idleA = await lead('Lead Để Lâu A', ids.coSoA, {
    nguoiPhuTrachId: boss.id,
    phuTrachLuc: idle,
    trangThai: 'dang_cham_soc',
  });
  const idleB = await lead('Lead Để Lâu B', ids.coSoB, {
    nguoiPhuTrachId: boss.id,
    phuTrachLuc: idle,
    trangThai: 'dang_cham_soc',
  });
  const fresh = await lead('Lead Mới Nhận', ids.coSoA, {
    nguoiPhuTrachId: boss.id,
    phuTrachLuc: new Date('2026-12-28T05:00:00Z'),
  });
  const talked = await lead('Lead Có Liên Hệ', ids.coSoA, {
    nguoiPhuTrachId: boss.id,
    phuTrachLuc: idle,
    trangThai: 'dang_cham_soc',
  });
  await connection.query
    .insertInto('eduTuongTac')
    .values({
      lienHeId: talked,
      coSoId: ids.coSoA,
      kenh: 'dien_thoai',
      chieu: 'di',
      ketQua: 'noi_chuyen',
      loai: 'cham_soc',
      ngay: '2026-12-29',
      nguoiGhiId: boss.id,
      createdAt: now,
    })
    .execute();

  // The switch is empty everywhere: nothing moves.
  expect(await recallIdleLeads(database, '2026-12-31', now)).toBe(0);
  expect((await stored(idleA)).nguoiPhuTrachId).toBe(boss.id);

  // Branch A sets 14 days; branch B is still off.
  await connection.query
    .updateTable('eduCoSo')
    .set({ thuHoiLeadSauNgay: 14 })
    .where('id', '=', ids.coSoA)
    .execute();
  expect(await recallIdleLeads(database, '2026-12-31', now)).toBe(1);
  expect(await stored(idleA)).toMatchObject({
    nguoiPhuTrachId: null,
    lyDoTha: 'thu_hoi_tu_dong',
  });
  expect((await stored(idleB)).nguoiPhuTrachId).toBe(boss.id);
  expect((await stored(fresh)).nguoiPhuTrachId).toBe(boss.id);
  expect((await stored(talked)).nguoiPhuTrachId).toBe(boss.id);

  // Running it again changes nothing.
  expect(await recallIdleLeads(database, '2026-12-31', now)).toBe(0);
});
