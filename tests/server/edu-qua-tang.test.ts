import { expect } from 'vitest';

import {
  adminSession,
  idByMa,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

/**
 * Gifts bought with reward points (V-26, part 2): enough points and a gift left, or nothing happens. Made-up names only.
 */
const LIST = '/quaTang/danhSach';
const SAVE = '/quaTang/luu';
const MINE = '/quaTang/cuaHocVien';
const GIVE = '/quaTang/doi';
const CANCEL = '/quaTang/huy';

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
  const hlvA = await userWithRole(testApp, admin, 'qt-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'qt-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'qt-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  await q
    .insertInto('eduHocVien')
    .values({
      ma: 'HV-QT-2',
      hoTen: 'Học viên Mẫu Q2',
      namSinh: 2015,
      coSoId: ids.coSoA,
      lopId: ids.lopA,
      trangThai: 'dang_hoc',
      levelKey: 'tot',
      levelOrder: 1,
      soBuoiConLai: 5,
    })
    .execute();
  const second = await idByMa(connection, 'eduHocVien', 'HV-QT-2');
  const points = async (hocVienId: number, diem: number) =>
    q
      .insertInto('eduSoDiem')
      .values({
        hocVienId,
        coSoId: ids.coSoA,
        diem,
        loai: 'su_kien',
        nguoiTaoId: 'u1',
        createdAt: new Date().toISOString(),
      })
      .execute();
  const gift = async (
    coSoId: number,
    ten: string,
    diem: number,
    soCon: number,
  ) => {
    await ok(admin, SAVE, { coSoId, ten, diem, soCon, dangDung: true });
    const row = await q
      .selectFrom('eduQua')
      .select('id')
      .where('ten', '=', ten)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  return {
    admin,
    hlvA,
    managerA,
    ids,
    q,
    first: ids.hocVienA,
    second,
    points,
    gift,
  };
}

test(
  'the last gift goes to one child only, and a cancelled gift gives both back',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    await s.points(s.first, 10);
    await s.points(s.second, 10);
    const pen = await s.gift(s.ids.coSoA, 'Bút mẫu', 6, 1);

    const answers = await Promise.all(
      [s.first, s.second].map((hocVienId) =>
        post(s.managerA.session, GIVE, { hocVienId, quaId: pen }),
      ),
    );
    expect(answers.filter((response) => response.status === 200)).toHaveLength(
      1,
    );
    const winner = answers[0].status === 200 ? s.first : s.second;
    const loser = winner === s.first ? s.second : s.first;
    expect(
      (await ok(s.managerA.session, MINE, { hocVienId: loser })).tong,
    ).toBe(10);
    const mine = await ok(s.managerA.session, MINE, { hocVienId: winner });
    expect(mine.tong).toBe(4);
    expect(mine.qua).toHaveLength(0);
    expect(mine.daDoi).toMatchObject([{ tenQua: 'Bút mẫu', diem: 6 }]);

    // The name and the price are those of that day.
    await ok(s.admin, SAVE, {
      id: pen,
      coSoId: s.ids.coSoA,
      ten: 'Bút mới',
      diem: 9,
      soCon: 0,
      dangDung: true,
    });
    await ok(s.managerA.session, CANCEL, {
      id: mine.daDoi[0].id,
      lyDo: 'Trao nhầm',
    });
    const after = await ok(s.managerA.session, MINE, { hocVienId: winner });
    expect(after.tong).toBe(10);
    expect(after.daDoi[0]).toMatchObject({ tenQua: 'Bút mẫu', daHuy: true });
    expect(after.qua).toMatchObject([{ ten: 'Bút mới', soCon: 1 }]);
    expect(
      await refused(s.managerA.session, CANCEL, {
        id: mine.daDoi[0].id,
        lyDo: 'lần nữa',
      }),
    ).toEqual([400, 'EDU_GIFT_ALREADY_CANCELLED']);
    // No session and no money moved.
    expect(
      await s.q.selectFrom('eduSoQuy').select('id').execute(),
    ).toHaveLength(0);
  },
);

test(
  'not enough points, a negative total and another branch are refused',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    const book = await s.gift(s.ids.coSoA, 'Vở mẫu', 6, 3);
    const other = await s.gift(s.ids.coSoB, 'Quà cơ sở B', 1, 3);
    await s.points(s.first, 5);
    expect(
      await refused(s.managerA.session, GIVE, {
        hocVienId: s.first,
        quaId: book,
      }),
    ).toEqual([400, 'EDU_POINTS_NOT_ENOUGH']);
    // The refusal left the shelf as it was.
    const list = await ok(s.managerA.session, LIST, {});
    expect(list.qua).toMatchObject([{ id: book, soCon: 3 }]);
    expect(list.coSo.map((row: any) => row.id)).toEqual([s.ids.coSoA]);

    await s.points(s.second, -4);
    expect(
      await refused(s.managerA.session, GIVE, {
        hocVienId: s.second,
        quaId: book,
      }),
    ).toEqual([400, 'EDU_POINTS_NOT_ENOUGH']);
    expect(
      await refused(s.managerA.session, GIVE, {
        hocVienId: s.first,
        quaId: other,
      }),
    ).toEqual([404, 'EDU_GIFT_NOT_FOUND']);
    expect(
      await refused(s.managerA.session, SAVE, {
        coSoId: s.ids.coSoB,
        ten: 'x',
        diem: 1,
        soCon: 1,
        dangDung: true,
      }),
    ).toEqual([404, 'EDU_BRANCH_NOT_FOUND']);
    for (const path of [LIST, MINE, GIVE])
      expect(
        (
          await post(s.hlvA.session, path, {
            hocVienId: s.first,
            quaId: book,
          })
        ).status,
      ).toBe(403);
  },
);
