import { expect } from 'vitest';

import { addDays, todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  idByMa,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

/**
 * One list for the register (V-05): old registers stay whole, a student who joined later is not charged, and a coach
 * adds a make-up student of the same branch without being able to read their profile. Made-up names only.
 */
const LIST = '/buoiHoc/danhSachDiemDanh';
const SEARCH = '/buoiHoc/timHocVienBu';
const ADD = '/buoiHoc/themHocVienBu';
const REMOVE = '/buoiHoc/boHocVienBu';
const SAVE = '/diemDanh/luu';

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
  const hlvA = await userWithRole(testApp, admin, 'ds-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'ds-hlv-b', 'edu_hlv');
  const keToan = await userWithRole(testApp, admin, 'ds-kt', 'edu_ke_toan');
  const managerA = await userWithRole(
    testApp,
    admin,
    'ds-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  const addStudent = async (
    ma: string,
    hoTen: string,
    lopId: number | null,
    coSoId: number,
    trangThai = 'dang_hoc',
  ) => {
    await q
      .insertInto('eduHocVien')
      .values({
        ma,
        hoTen,
        namSinh: 2016,
        levelKey: 'tot',
        levelOrder: 1,
        lopId,
        coSoId,
        trangThai,
        soBuoiConLai: 10,
      })
      .execute();
    return idByMa(connection, 'eduHocVien', ma);
  };
  // A second class of branch A, taught by the other coach.
  await q
    .insertInto('eduLop')
    .values({
      ma: 'LOP-A2',
      ten: 'Lớp Mẫu A2',
      coSoId: ids.coSoA,
      levelKey: 'tot',
      levelOrder: 1,
      hlvId: hlvB.id,
    })
    .execute();
  const lopA2 = await idByMa(connection, 'eduLop', 'LOP-A2');
  const stays = await addStudent('DS-1', 'Em Ở Lại', ids.lopA, ids.coSoA);
  const moves = await addStudent('DS-2', 'Em Chuyển Lớp', ids.lopA, ids.coSoA);
  const visitor = await addStudent('DS-3', 'Em Học Bù', lopA2, ids.coSoA);
  const outsider = await addStudent(
    'DS-4',
    'Em Cơ Sở Khác',
    ids.lopB,
    ids.coSoB,
  );
  await q
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: 10 })
    .where('id', '=', ids.hocVienA)
    .execute();
  const lastWeek = addDays(todayVn(), -7);
  const newSession = async (lopId: number, ngay: string) => {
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
  const oldSession = await newSession(ids.lopA, lastWeek);
  const todaySession = await newSession(ids.lopA, todayVn());
  const balance = async (id: number) =>
    Number(
      (
        await q
          .selectFrom('eduHocVien')
          .select('soBuoiConLai')
          .where('id', '=', id)
          .executeTakeFirstOrThrow()
      ).soBuoiConLai,
    );
  return {
    admin,
    hlvA,
    hlvB,
    keToan,
    ids,
    q,
    lopA2,
    stays,
    moves,
    visitor,
    outsider,
    oldSession,
    todaySession,
    addStudent,
    balance,
  };
}

const mark = (hocVienId: number, trangThai = 'co_mat') => ({
  hocVienId,
  trangThai,
});
const byId = (data: any, id: number) =>
  data.hocVien.find((row: any) => row.id === id);

test(
  'an old register keeps a student who moved class, and saving it again charges nobody new',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    await ok(s.hlvA.session, SAVE, {
      buoiHocId: s.oldSession,
      danhSach: [mark(s.stays), mark(s.moves)],
    });
    expect(await s.balance(s.moves)).toBe(9);

    // DS-2 moves to the other class; a new student joins this one.
    await s.q
      .updateTable('eduHocVien')
      .set({ lopId: s.lopA2 })
      .where('id', '=', s.moves)
      .execute();
    const later = await s.addStudent(
      'DS-5',
      'Em Vào Sau',
      s.ids.lopA,
      s.ids.coSoA,
    );

    const list = await ok(s.hlvA.session, LIST, { buoiHocId: s.oldSession });
    expect(byId(list, s.moves)).toMatchObject({
      hoTen: 'Em Chuyển Lớp',
      soBuoiConLai: null,
    });
    expect(byId(list, later)).toBeTruthy();
    expect(list.diemDanh.map((row: any) => row.hocVienId).sort()).toEqual(
      [s.stays, s.moves].sort(),
    );

    // Saving the old register again, with the two lines it has.
    await ok(s.hlvA.session, SAVE, {
      buoiHocId: s.oldSession,
      danhSach: [mark(s.stays), mark(s.moves, 'vang_co_phep')],
    });
    expect(await s.balance(s.moves)).toBe(10);
    expect(await s.balance(later)).toBe(10);
  },
);

test(
  'a coach adds a make-up student of the same branch and saves, without reading the profile',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    // Not on the list yet: the register refuses them.
    expect(
      await refused(s.hlvA.session, SAVE, {
        buoiHocId: s.todaySession,
        danhSach: [mark(s.visitor, 'hoc_bu')],
      }),
    ).toEqual([404, 'EDU_STUDENT_NOT_FOUND']);

    const found = await ok(s.hlvA.session, SEARCH, {
      buoiHocId: s.todaySession,
      tuKhoa: 'Em',
    });
    // Name and level only; nobody of the class itself or of another branch.
    expect(found.hocVien).toEqual([
      { id: s.visitor, hoTen: 'Em Học Bù', levelKey: 'tot' },
    ]);

    expect(
      await refused(s.hlvA.session, ADD, {
        buoiHocId: s.todaySession,
        hocVienId: s.outsider,
      }),
    ).toEqual([400, 'EDU_STUDENT_OTHER_BRANCH']);

    await ok(s.hlvA.session, ADD, {
      buoiHocId: s.todaySession,
      hocVienId: s.visitor,
    });
    // Twice is the same as once.
    await ok(s.hlvA.session, ADD, {
      buoiHocId: s.todaySession,
      hocVienId: s.visitor,
    });
    const list = await ok(s.hlvA.session, LIST, { buoiHocId: s.todaySession });
    expect(byId(list, s.visitor)).toEqual({
      id: s.visitor,
      hoTen: 'Em Học Bù',
      levelKey: 'tot',
      ma: '',
      nhomId: null,
      soBuoiConLai: null,
      hocThu: false,
      baoNghi: null,
      hocBu: true,
      chiDoc: false,
    });

    const saved = await ok(s.hlvA.session, SAVE, {
      buoiHocId: s.todaySession,
      danhSach: [mark(s.visitor, 'hoc_bu')],
    });
    expect(saved.danhSach[0]).toMatchObject({
      hocVienId: s.visitor,
      soBuoiConLai: null,
    });
    expect(await s.balance(s.visitor)).toBe(9);

    // The profile stays closed to this coach.
    const profile = await post(s.hlvA.session, '/hocVien/findMany', {
      filter: { id: s.visitor },
    });
    expect((await json(profile)).data).toEqual([]);

    // Already marked: it cannot be taken off the list.
    expect(
      await refused(s.hlvA.session, REMOVE, {
        buoiHocId: s.todaySession,
        hocVienId: s.visitor,
      }),
    ).toEqual([400, 'EDU_ALREADY_MARKED']);
  },
);

test(
  'a make-up booking is withdrawn before it is marked, and can be made again',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    const body = { buoiHocId: s.todaySession, hocVienId: s.visitor };
    await ok(s.hlvA.session, ADD, body);
    await ok(s.hlvA.session, REMOVE, body);
    expect(
      byId(
        await ok(s.hlvA.session, LIST, { buoiHocId: s.todaySession }),
        s.visitor,
      ),
    ).toBeUndefined();
    await ok(s.hlvA.session, ADD, body);
    expect(
      byId(
        await ok(s.hlvA.session, LIST, { buoiHocId: s.todaySession }),
        s.visitor,
      ),
    ).toMatchObject({ hocBu: true });
  },
);

test(
  'the line of a frozen student is read only',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    await ok(s.hlvA.session, SAVE, {
      buoiHocId: s.oldSession,
      danhSach: [mark(s.stays)],
    });
    await s.q
      .updateTable('eduHocVien')
      .set({ trangThai: 'tam_nghi' })
      .where('id', '=', s.stays)
      .execute();
    expect(
      byId(
        await ok(s.hlvA.session, LIST, { buoiHocId: s.oldSession }),
        s.stays,
      ),
    ).toMatchObject({ chiDoc: true });
    expect(
      await refused(s.hlvA.session, SAVE, {
        buoiHocId: s.oldSession,
        danhSach: [mark(s.stays, 'vang_co_phep')],
      }),
    ).toEqual([400, 'EDU_STUDENT_FROZEN']);
    expect(await s.balance(s.stays)).toBe(9);
  },
);

test(
  'only who may take this register reads or changes its list',
  { timeout: 180_000 },
  async ({ testApp, connection, request }) => {
    const s = await setup(testApp, connection);
    const calls = [
      [LIST, { buoiHocId: s.todaySession }],
      [SEARCH, { buoiHocId: s.todaySession, tuKhoa: 'Em' }],
      [ADD, { buoiHocId: s.todaySession, hocVienId: s.visitor }],
      [REMOVE, { buoiHocId: s.todaySession, hocVienId: s.visitor }],
    ] as const;
    for (const [path, body] of calls) {
      const anonymous = await request(path, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify(body),
      });
      expect(`${path} ${anonymous.status}`).toBe(`${path} 401`);
      // The coach of another class does not see this lesson.
      expect(await refused(s.hlvB.session, path, body)).toEqual([
        404,
        'EDU_SESSION_NOT_FOUND',
      ]);
    }
    for (const [path, body] of calls.slice(1))
      expect((await post(s.keToan.session, path, body)).status).toBe(403);
  },
);
