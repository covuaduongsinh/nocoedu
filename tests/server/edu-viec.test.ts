import { expect } from 'vitest';

import { addDays, todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// The club's to-do list (E-01). Every name is made up.

interface ListBody {
  data: {
    rows: {
      id: number;
      noiDung: string;
      trangThai: string;
      hetHan: boolean;
      cuaToi: boolean;
      lyDoXong: string | null;
      tenNguoiDuocGiao: string | null;
    }[];
    tong: number;
    dem: Record<string, number>;
  };
}

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const adminAsStaff = await userWithRole(
    testApp,
    admin,
    'viec-qt',
    'edu_quan_tri',
  );
  const hlvA = await userWithRole(testApp, admin, 'viec-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'viec-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'viec-ql-a',
    'edu_quan_ly_co_so',
  );
  const accountant = await userWithRole(
    testApp,
    admin,
    'viec-kt',
    'edu_ke_toan',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  return {
    root: admin,
    boss: adminAsStaff,
    hlvA,
    hlvB,
    managerA,
    accountant,
    ids,
  };
}

type Session = Awaited<ReturnType<typeof userWithRole>>['session'];

const create = async (session: Session, body: object): Promise<number> => {
  const response = await post(session, '/viec/tao', body);
  if (response.status !== 201) throw new Error(await response.text());
  return ((await response.json()) as { data: { id: number } }).data.id;
};

const list = async (session: Session, loc?: string): Promise<ListBody> => {
  const response = await post(session, '/viec/danhSach', loc ? { loc } : {});
  expect(response.status).toBe(200);
  return (await response.json()) as ListBody;
};

const ids = (body: ListBody) => body.data.rows.map((row) => row.id).sort();

test('each person sees their own tasks, a manager those of their branch, the administrator all', async ({
  testApp,
  connection,
}) => {
  const {
    root,
    boss,
    hlvA,
    hlvB,
    managerA,
    accountant,
    ids: school,
  } = await setup(testApp, connection);

  // A coach makes a task for themself, never for somebody else.
  const own = await create(hlvA.session, { noiDung: 'Soạn đề kiểm tra' });
  const refused = await post(hlvA.session, '/viec/tao', {
    noiDung: 'Nhờ cô B dạy thay',
    nguoiDuocGiaoId: hlvB.id,
  });
  expect(refused.status).toBe(403);
  expect(await refused.json()).toMatchObject({
    error: { reason: 'EDU_TASK_ASSIGN_DENIED' },
  });

  // The administrator gives tasks in branch A and branch B and one to the whole club.
  const forA = await create(boss.session, {
    noiDung: 'Gọi nhà Học viên Mẫu A về sách',
    coSoId: school.coSoA,
    nguoiDuocGiaoId: hlvA.id,
    hocVienId: school.hocVienA,
  });
  const forB = await create(boss.session, {
    noiDung: 'Nhắc gửi bảng thù lao',
    coSoId: school.coSoB,
    nguoiDuocGiaoId: hlvB.id,
  });
  const club = await create(boss.session, {
    noiDung: 'Việc chung của CLB',
    nguoiDuocGiaoId: accountant.id,
  });

  // Coach A: their own and the one given to them; never the task of coach B.
  expect(ids(await list(hlvA.session))).toEqual([own, forA].sort());
  expect((await post(hlvA.session, '/viec/xong', { id: forB })).status).toBe(
    404,
  );
  expect(ids(await list(hlvB.session))).toEqual([forB]);

  // The manager of A: the tasks of branch A, not those of B nor the whole club's.
  expect(ids(await list(managerA.session))).toEqual([forA]);
  // The accountant: only the task given to them.
  expect(ids(await list(accountant.session))).toEqual([club]);
  // The administrator: every task, the coach's own one too.
  expect(ids(await list(boss.session))).toEqual([own, forA, forB, club].sort());

  // A manager gives a task only in their branch.
  const inA = await create(managerA.session, {
    noiDung: 'Kiểm tra sổ điểm danh',
    coSoId: school.coSoA,
    nguoiDuocGiaoId: hlvA.id,
  });
  expect(ids(await list(hlvA.session))).toContain(inA);
  for (const body of [
    { coSoId: school.coSoB, nguoiDuocGiaoId: hlvB.id },
    { nguoiDuocGiaoId: hlvB.id },
  ]) {
    const outside = await post(managerA.session, '/viec/tao', {
      noiDung: 'Ngoài cơ sở',
      ...body,
    });
    expect(outside.status).toBe(403);
    expect(await outside.json()).toMatchObject({
      error: { reason: 'EDU_OUT_OF_SCOPE' },
    });
  }
  // A link to a student the caller does not see is "not found"; an account that is not staff is refused.
  expect(
    (
      await post(managerA.session, '/viec/tao', {
        noiDung: 'Học viên cơ sở khác',
        hocVienId: school.hocVienB,
      })
    ).status,
  ).toBe(404);
  expect(
    (
      await post(boss.session, '/viec/tao', {
        noiDung: 'Người lạ',
        nguoiDuocGiaoId: 'not-a-user',
      })
    ).status,
  ).toBe(400);

  // The assignees offered: a coach only themself, the administrator every member of staff.
  const coachChoices = (await (
    await post(hlvA.session, '/viec/nguoiNhan', {})
  ).json()) as {
    data: { giaoChoNguoiKhac: boolean; nguoi: { id: string }[] };
  };
  expect(coachChoices.data.giaoChoNguoiKhac).toBe(false);
  // Only an account that assigns within its branches has to name one when it gives a task to somebody else.
  const mustPick = async (session: typeof boss.session) =>
    (
      (await (await post(session, '/viec/nguoiNhan', {})).json()) as {
        data: { phaiChonCoSo: boolean };
      }
    ).data.phaiChonCoSo;
  expect(await mustPick(managerA.session)).toBe(true);
  expect(await mustPick(hlvA.session)).toBe(false);
  expect(await mustPick(boss.session)).toBe(false);
  expect(await mustPick(accountant.session)).toBe(false);
  // The first Super Admin is not asked either, and saving without a branch makes a task of the whole club.
  expect(await mustPick(root)).toBe(false);
  await create(root, { noiDung: 'Việc chung', nguoiDuocGiaoId: hlvA.id });
  expect(coachChoices.data.nguoi.map((p) => p.id)).toEqual([hlvA.id]);
  const bossChoices = (await (
    await post(boss.session, '/viec/nguoiNhan', {})
  ).json()) as { data: { nguoi: { id: string }[] } };
  expect(bossChoices.data.nguoi.map((p) => p.id)).toEqual(
    expect.arrayContaining([hlvA.id, hlvB.id, managerA.id, accountant.id]),
  );
});

test('old tasks hide themselves: open after 30 days, done after 14 days', async ({
  testApp,
  connection,
}) => {
  const { hlvA } = await setup(testApp, connection);
  const today = todayVn();
  const q = connection.query;
  const insert = async (values: Record<string, unknown>) => {
    await q
      .insertInto('eduViec')
      .values({
        nguoiTaoId: hlvA.id,
        nguoiDuocGiaoId: hlvA.id,
        createdAt: new Date(),
        ...values,
      })
      .execute();
    const row = await q
      .selectFrom('eduViec')
      .select('id')
      .where('noiDung', '=', values.noiDung as string)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  const open31 = await insert({
    noiDung: 'Mở 31 ngày',
    trangThai: 'mo',
    ngayTao: addDays(today, -31),
  });
  const open30 = await insert({
    noiDung: 'Mở 30 ngày',
    trangThai: 'mo',
    ngayTao: addDays(today, -30),
  });
  const done15 = await insert({
    noiDung: 'Xong 15 ngày',
    trangThai: 'xong',
    ngayTao: addDays(today, -20),
    ngayXong: addDays(today, -15),
  });
  const done14 = await insert({
    noiDung: 'Xong 14 ngày',
    trangThai: 'xong',
    ngayTao: addDays(today, -20),
    ngayXong: addDays(today, -14),
  });

  expect(ids(await list(hlvA.session))).toEqual([open30]);
  expect(ids(await list(hlvA.session, 'da_xong'))).toEqual([done14]);
  const all = await list(hlvA.session, 'tat_ca');
  expect(ids(all)).toEqual([open31, open30, done15, done14].sort());
  expect(all.data.rows.find((row) => row.id === open31)?.hetHan).toBe(true);
  expect(all.data.rows.find((row) => row.id === open30)?.hetHan).toBe(false);
  expect(all.data.dem).toMatchObject({
    chua_xong: 1,
    da_xong: 1,
    tat_ca: 4,
    het_han: 1,
  });
});

test('a task is closed once with a short reason, can be opened again, and is never deleted', async ({
  testApp,
  connection,
  request,
}) => {
  const { hlvA, boss } = await setup(testApp, connection);
  const id = await create(hlvA.session, { noiDung: 'Ghi nhầm' });

  const closed = await post(hlvA.session, '/viec/xong', {
    id,
    lyDo: 'ghi nhầm',
  });
  expect(closed.status).toBe(200);
  expect((await post(hlvA.session, '/viec/xong', { id })).status).toBe(400);
  const done = await list(hlvA.session, 'da_xong');
  expect(done.data.rows[0]).toMatchObject({
    id,
    trangThai: 'xong',
    lyDoXong: 'ghi nhầm',
  });

  expect((await post(hlvA.session, '/viec/moLai', { id })).status).toBe(200);
  expect((await post(hlvA.session, '/viec/moLai', { id })).status).toBe(400);
  expect(ids(await list(hlvA.session))).toEqual([id]);

  // The administrator sees and closes a task of somebody else; a past deadline is refused.
  expect((await post(boss.session, '/viec/xong', { id })).status).toBe(200);
  expect(
    (
      await post(boss.session, '/viec/tao', {
        noiDung: 'Hạn đã qua',
        hanXuLy: '2020-01-01',
      })
    ).status,
  ).toBe(400);
  expect(
    (
      await post(boss.session, '/viec/tao', {
        noiDung: 'Ngày không có thật',
        hanXuLy: '2099-02-30',
      })
    ).status,
  ).toBe(400);

  // No delete route, and nobody signed out reaches the list.
  expect((await post(hlvA.session, '/viec/xoa', { id })).status).toBe(404);
  for (const path of [
    'tao',
    'danhSach',
    'xong',
    'moLai',
    'nguoiNhan',
    'cuaToi',
  ])
    expect(
      (
        await request(`/viec/${path}`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: 'http://localhost',
          },
          body: '{}',
        })
      ).status,
    ).toBe(401);
});

test('an account with no NocoEdu set may not use the list', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  await seedSchool(connection, { hlvA: 'x', hlvB: 'y', managerA: 'z' });
  const api = await userWithRole(testApp, admin, 'viec-api', 'edu_api_doc');
  expect(
    (await post(api.session, '/viec/tao', { noiDung: 'Không được' })).status,
  ).toBe(403);
  expect((await post(api.session, '/viec/danhSach', {})).status).toBe(403);
  expect((await post(api.session, '/viec/cuaToi', {})).status).toBe(403);
});
