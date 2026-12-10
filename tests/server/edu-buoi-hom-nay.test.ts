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
 * "Hôm nay của tôi" (L7): `/buoiHoc/luuTron` against the three routes it replaces, the sessions of a coach's day and
 * the quick draft. Made-up names only.
 */
const SAVE_ALL = '/buoiHoc/luuTron';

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
  const hlvA = await userWithRole(testApp, admin, 'hn-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'hn-hlv-b', 'edu_hlv');
  const sub = await userWithRole(testApp, admin, 'hn-sub', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'hn-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'hn-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  await q.deleteFrom('eduDiemDanhNhatKy').allowAllRows().execute();
  for (const [ma, hoTen] of [
    ['HS-A2', 'Học viên Mẫu A2'],
    ['HS-A3', 'Học viên Mẫu A3'],
  ])
    await q
      .insertInto('eduHocVien')
      .values({
        ma,
        hoTen,
        namSinh: 2016,
        levelKey: 'tot',
        levelOrder: 1,
        lopId: ids.lopA,
        coSoId: ids.coSoA,
      })
      .execute();
  const students = [
    ids.hocVienA,
    await idByMa(connection, 'eduHocVien', 'HS-A2'),
    await idByMa(connection, 'eduHocVien', 'HS-A3'),
  ];
  const today = todayVn();
  const newSession = async (
    lopId: number,
    ngay: string,
    extra: Record<string, unknown> = {},
    gioBatDau = '17:30',
  ) => {
    await q
      .insertInto('eduBuoiHoc')
      .values({ lopId, ngay, gioBatDau, gioKetThuc: '19:00', ...extra })
      .execute();
    const row = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .where('lopId', '=', lopId)
      .where('ngay', '=', ngay)
      .where('gioBatDau', '=', gioBatDau)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  const sessionA = await newSession(ids.lopA, today);
  const sessionB = await newSession(ids.lopB, today);
  const topic = await ok(admin, '/chuongTrinh/chuDe/luu', {
    levelKey: 'tot',
    ma: 'T01',
    ten: 'Chủ đề mẫu',
  });
  const skill = await ok(admin, '/chuongTrinh/kyNang/luu', {
    chuDeId: topic.id,
    ma: 'T01-01',
    ten: 'Kỹ năng mẫu',
  });
  return {
    admin,
    hlvA,
    hlvB,
    sub,
    managerA,
    keToan,
    ids,
    students,
    q,
    today,
    sessionA,
    sessionB,
    newSession,
    skillId: Number(skill.id),
  };
}

/** Empties what a save writes and gives every student 10 sessions again. */
async function reset(q: any, students: readonly number[]) {
  for (const table of [
    'eduHocVienKyNang',
    'eduBuoiHocKyNang',
    'eduDiemDanhNhatKy',
    'eduSoDuNhatKy',
    'eduDiemDanh',
  ])
    await q.deleteFrom(table).allowAllRows().execute();
  await q
    .updateTable('eduBuoiHoc')
    .set({
      trangThai: 'du_kien',
      truVangCoPhep: null,
      truVangKhongPhep: null,
      keHoachDay: null,
      kienThucMoi: null,
      giaoBtvn: null,
      keHoachBuoiSau: null,
    })
    .allowAllRows()
    .execute();
  for (const id of students)
    await q
      .updateTable('eduHocVien')
      .set({ soBuoiConLai: 10 })
      .where('id', '=', id)
      .execute();
}

/** Everything a save may change, without row ids and clock times. */
async function snapshot(q: any, sessionId: number) {
  const rows = async (table: string, columns: string[], order: string[]) => {
    let query = q.selectFrom(table).select(columns);
    for (const column of order) query = query.orderBy(column);
    return (await query.execute()) as Record<string, unknown>[];
  };
  return {
    balances: await rows('eduHocVien', ['id', 'soBuoiConLai'], ['id']),
    ledger: await rows(
      'eduSoDuNhatKy',
      ['hocVienId', 'thayDoi', 'soDuSau', 'lyDo'],
      ['hocVienId', 'id'],
    ),
    attendance: await rows(
      'eduDiemDanh',
      [
        'hocVienId',
        'trangThai',
        'daLamBtvn',
        'nhanXet',
        'soBuoiDaTru',
        'yThucDiem',
        'nguoiDiemDanhId',
      ],
      ['hocVienId'],
    ),
    corrections: await rows(
      'eduDiemDanhNhatKy',
      ['hocVienId', 'trangThaiCu', 'trangThaiMoi'],
      ['hocVienId', 'id'],
    ),
    session: await q
      .selectFrom('eduBuoiHoc')
      .select([
        'trangThai',
        'keHoachDay',
        'kienThucMoi',
        'giaoBtvn',
        'keHoachBuoiSau',
      ])
      .where('id', '=', sessionId)
      .executeTakeFirstOrThrow(),
    taught: await rows(
      'eduBuoiHocKyNang',
      ['kyNangId', 'nhomId'],
      ['kyNangId'],
    ),
    learned: await rows(
      'eduHocVienKyNang',
      ['hocVienId', 'kyNangId', 'mucDo', 'nguon'],
      ['hocVienId', 'kyNangId'],
    ),
  };
}

function lesson(
  students: readonly number[],
  statuses: readonly string[],
  skillId: number,
) {
  const [a, b, c] = students as [number, number, number];
  return {
    danhSach: [
      {
        hocVienId: a,
        trangThai: statuses[0],
        daLamBtvn: true,
        nhanXet: 'Tập trung',
      },
      { hocVienId: b, trangThai: statuses[1], daLamBtvn: false },
      { hocVienId: c, trangThai: statuses[2], daLamBtvn: false },
    ],
    noiDung: { keHoachDay: 'Chiếu hết 1 nước', keHoachBuoiSau: 'Bắt đôi' },
    yThuc: [
      { hocVienId: a, diem: 9 },
      { hocVienId: b, diem: null },
    ],
    kyNang: [{ nhomId: null, kyNangIds: [skillId] }],
  };
}

async function threeCalls(
  who: Session,
  buoiHocId: number,
  body: ReturnType<typeof lesson>,
) {
  await ok(who, '/diemDanh/luu', { buoiHocId, danhSach: body.danhSach });
  await ok(who, '/buoiHoc/noiDung/luu', {
    buoiHocId,
    noiDung: body.noiDung,
    yThuc: body.yThuc,
  });
  await ok(who, '/buoiHoc/kyNang/luu', { buoiHocId, ...body.kyNang[0] });
}

test(
  'saving a lesson at once gives the same balances and ledger as the three calls, also on a correction',
  { timeout: 120_000 },
  async ({ testApp, connection }) => {
    const { hlvA, students, sessionA, q, skillId } = await setup(
      testApp,
      connection,
    );
    const first = lesson(
      students,
      ['co_mat', 'vang_co_phep', 'hoc_bu'],
      skillId,
    );
    const corrected = lesson(
      students,
      ['vang_khong_phep', 'co_mat', 'tang'],
      skillId,
    );

    await reset(q, students);
    await threeCalls(hlvA.session, sessionA, first);
    const oldFirst = await snapshot(q, sessionA);
    await threeCalls(hlvA.session, sessionA, corrected);
    const oldCorrected = await snapshot(q, sessionA);

    await reset(q, students);
    const saved = await ok(hlvA.session, SAVE_ALL, {
      buoiHocId: sessionA,
      ...first,
    });
    expect(saved.danhSach.map((row: any) => row.soBuoiConLai)).toEqual([
      9, 10, 9,
    ]);
    expect(await snapshot(q, sessionA)).toEqual(oldFirst);
    await ok(hlvA.session, SAVE_ALL, { buoiHocId: sessionA, ...corrected });
    expect(await snapshot(q, sessionA)).toEqual(oldCorrected);

    // The comparison is not between two empty results.
    expect(oldFirst.ledger).toHaveLength(2);
    expect(oldFirst.learned).toHaveLength(2);
    expect(oldCorrected.ledger.length).toBeGreaterThan(2);
  },
);

test(
  'sending the same lesson again never deducts twice, with or without an operation key',
  { timeout: 120_000 },
  async ({ testApp, connection }) => {
    const { hlvA, students, sessionA, q, skillId } = await setup(
      testApp,
      connection,
    );
    await reset(q, students);
    const body = {
      buoiHocId: sessionA,
      ...lesson(students, ['co_mat', 'co_mat', 'co_mat'], skillId),
    };
    const send = (key?: string) => {
      const headers = jsonHeaders();
      if (key) headers['idempotency-key'] = key;
      else delete headers['idempotency-key'];
      return hlvA.session.fetch(SAVE_ALL, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
    };

    expect((await send()).status).toBe(200);
    const once = await snapshot(q, sessionA);
    expect(once.ledger).toHaveLength(3);
    expect((await send()).status).toBe(200);
    expect(await snapshot(q, sessionA)).toEqual(once);

    await reset(q, students);
    const key = `${Date.now()}.${crypto.randomUUID()}`;
    const answer = await json(await send(key));
    expect(await json(await send(key))).toEqual(answer);
    expect((await snapshot(q, sessionA)).ledger).toHaveLength(3);

    // The same key for another request is refused.
    const other = await hlvA.session.fetch(SAVE_ALL, {
      method: 'POST',
      headers: { ...jsonHeaders(), 'idempotency-key': key },
      body: JSON.stringify({ ...body, noiDung: { keHoachDay: 'Khác' } }),
    });
    expect(other.status).toBe(409);

    // Two requests at the same moment: one of them may be told to reload, the balance moves once.
    await reset(q, students);
    const both = await Promise.all([send(), send()]);
    expect(both.some((response) => response.status === 200)).toBe(true);
    const after = await snapshot(q, sessionA);
    expect(after.ledger).toHaveLength(3);
    expect(
      after.balances
        .filter((row) => students.includes(Number(row.id)))
        .map((row) => Number(row.soBuoiConLai)),
    ).toEqual([9, 9, 9]);
  },
);

test(
  'a student outside the scope refuses the whole lesson, and nothing is written',
  { timeout: 120_000 },
  async ({ testApp, connection }) => {
    const { hlvA, hlvB, keToan, ids, students, sessionA, q, skillId } =
      await setup(testApp, connection);
    await reset(q, students);
    const untouched = await snapshot(q, sessionA);
    const body = {
      buoiHocId: sessionA,
      ...lesson(students, ['co_mat', 'co_mat', 'co_mat'], skillId),
    };

    expect(
      await refused(hlvA.session, SAVE_ALL, {
        ...body,
        danhSach: [
          ...body.danhSach,
          { hocVienId: ids.hocVienB, trangThai: 'co_mat' },
        ],
      }),
    ).toEqual([404, 'EDU_STUDENT_NOT_FOUND']);
    expect(await snapshot(q, sessionA)).toEqual(untouched);

    // A score for a student who is not in the register: the register of the same request is rolled back too.
    expect(
      await refused(hlvA.session, SAVE_ALL, {
        ...body,
        yThuc: [{ hocVienId: ids.hocVienB, diem: 5 }],
      }),
    ).toEqual([404, 'EDU_ATTENDANCE_NOT_FOUND']);
    expect(await snapshot(q, sessionA)).toEqual(untouched);

    // A skill that does not exist.
    expect(
      await refused(hlvA.session, SAVE_ALL, {
        ...body,
        kyNang: [{ nhomId: null, kyNangIds: [skillId + 999] }],
      }),
    ).toEqual([404, 'EDU_SKILL_NOT_FOUND']);
    expect(await snapshot(q, sessionA)).toEqual(untouched);

    // Another coach, and a role that does not take registers.
    expect(await refused(hlvB.session, SAVE_ALL, body)).toEqual([
      404,
      'EDU_SESSION_NOT_FOUND',
    ]);
    expect((await post(keToan.session, SAVE_ALL, body)).status).toBe(403);
    expect(await snapshot(q, sessionA)).toEqual(untouched);

    // A cancelled session takes no register.
    await q
      .updateTable('eduBuoiHoc')
      .set({ trangThai: 'huy' })
      .where('id', '=', sessionA)
      .execute();
    expect(await refused(hlvA.session, SAVE_ALL, body)).toEqual([
      400,
      'EDU_SESSION_CALLED_OFF',
    ]);
    expect((await snapshot(q, sessionA)).ledger).toHaveLength(0);
  },
);

test('the three routes need a signed-in user', async ({ request }) => {
  for (const path of [SAVE_ALL, '/buoiHoc/soanGhi', '/homNay/cuaToi']) {
    const headers = jsonHeaders();
    const anonymous = await request(path, {
      method: 'POST',
      headers,
      body: JSON.stringify({ buoiHocId: 1 }),
    });
    expect(anonymous.status).toBe(401);
  }
});

test(
  'my day lists the sessions I teach: my own, given to me or assisted, not the ones given away',
  { timeout: 120_000 },
  async ({ testApp, connection }) => {
    const { hlvA, hlvB, sub, ids, sessionA, sessionB, q, today, newSession } =
      await setup(testApp, connection);
    const mine = async (who: { session: Session }) =>
      (await ok(who.session, '/homNay/cuaToi', {})).buoi as any[];

    const own = await mine(hlvA);
    expect(own).toEqual([
      expect.objectContaining({
        id: sessionA,
        lopId: ids.lopA,
        vaiTro: 'chinh',
        trangThai: 'du_kien',
        siSo: 3,
        chonKyNang: true,
      }),
    ]);
    expect((await mine(hlvB)).map((s) => s.id)).toEqual([sessionB]);
    expect(await mine(sub)).toEqual([]);

    // Yesterday is not today.
    await newSession(ids.lopA, addDays(today, -1));
    expect((await mine(hlvA)).map((s) => s.id)).toEqual([sessionA]);

    // Given to a substitute: it moves to their day, and they may not choose the skills of a class that is not theirs.
    await q
      .updateTable('eduBuoiHoc')
      .set({ hlvId: sub.id })
      .where('id', '=', sessionA)
      .execute();
    expect(await mine(hlvA)).toEqual([]);
    expect(await mine(sub)).toEqual([
      expect.objectContaining({ id: sessionA, chonKyNang: false, siSo: 3 }),
    ]);

    // An assistant sees it too.
    await q
      .insertInto('eduBuoiHocGiaoVien')
      .values({
        buoiHocId: sessionB,
        lopId: ids.lopB,
        ngay: today,
        userId: hlvA.id,
        vaiTro: 'tro_giang',
        nguon: 'giao_dien',
        nguoiGhiId: hlvB.id,
        createdAt: new Date(),
      })
      .execute();
    expect(await mine(hlvA)).toEqual([
      expect.objectContaining({ id: sessionB, vaiTro: 'tro_giang' }),
    ]);

    // A cancelled session says so.
    await q
      .updateTable('eduBuoiHoc')
      .set({ trangThai: 'huy' })
      .where('id', '=', sessionB)
      .execute();
    expect((await mine(hlvB))[0].trangThai).toBe('huy');
  },
);

test(
  'the quick draft takes the plan and the latest remark of earlier sessions the caller may read',
  { timeout: 120_000 },
  async ({ testApp, connection }) => {
    const { hlvA, hlvB, sub, ids, students, sessionA, q, today, newSession } =
      await setup(testApp, connection);
    await reset(q, students);
    const older = await newSession(ids.lopA, addDays(today, -14), {
      trangThai: 'da_diem_danh',
      keHoachBuoiSau: 'Kế hoạch cũ',
    });
    const previous = await newSession(ids.lopA, addDays(today, -7), {
      trangThai: 'da_diem_danh',
      keHoachBuoiSau: 'Ôn chiếu hết',
    });
    const mark = (buoiHocId: number, hocVienId: number, nhanXet: string) =>
      q
        .insertInto('eduDiemDanh')
        .values({
          buoiHocId,
          hocVienId,
          trangThai: 'co_mat',
          nhanXet,
          soBuoiDaTru: 1,
          nguoiDiemDanhId: hlvA.id,
        })
        .execute();
    const [a, b] = students as [number, number, number];
    await mark(older, a, 'Nhận xét cũ của A');
    await mark(previous, a, 'Nhận xét mới của A');
    await mark(older, b, 'Nhận xét cũ của B');
    await mark(previous, b, '');

    const draft = await ok(hlvA.session, '/buoiHoc/soanGhi', {
      buoiHocId: sessionA,
    });
    expect(draft.buoiTruoc).toEqual({ id: previous, ngay: addDays(today, -7) });
    expect(draft.keHoachDay).toBe('Ôn chiếu hết');
    expect(
      Object.fromEntries(
        draft.nhanXet.map((row: any) => [row.hocVienId, row.nhanXet]),
      ),
    ).toEqual({ [a]: 'Nhận xét mới của A', [b]: 'Nhận xét cũ của B' });

    expect(
      await refused(hlvB.session, '/buoiHoc/soanGhi', { buoiHocId: sessionA }),
    ).toEqual([404, 'EDU_SESSION_NOT_FOUND']);
    // A substitute reads today's session only, so nothing of the earlier ones.
    await q
      .updateTable('eduBuoiHoc')
      .set({ hlvId: sub.id })
      .where('id', '=', sessionA)
      .execute();
    const given = await ok(sub.session, '/buoiHoc/soanGhi', {
      buoiHocId: sessionA,
    });
    expect(given).toMatchObject({
      buoiTruoc: null,
      keHoachDay: '',
      nhanXet: [],
    });
  },
);

test(
  'a substitute takes the register but cannot write the skills or the grades of a class that is not theirs',
  { timeout: 120_000 },
  async ({ testApp, connection }) => {
    const { hlvA, sub, students, sessionA, q, skillId } = await setup(
      testApp,
      connection,
    );
    await reset(q, students);
    await q
      .updateTable('eduBuoiHoc')
      .set({ hlvId: sub.id })
      .where('id', '=', sessionA)
      .execute();
    const untouched = await snapshot(q, sessionA);
    const body = lesson(students, ['co_mat', 'co_mat', 'co_mat'], skillId);

    expect(
      await refused(sub.session, '/buoiHoc/kyNang/luu', {
        buoiHocId: sessionA,
        ...body.kyNang[0],
      }),
    ).toEqual([403, 'EDU_OUT_OF_SCOPE']);
    expect(
      await refused(sub.session, SAVE_ALL, { buoiHocId: sessionA, ...body }),
    ).toEqual([403, 'EDU_OUT_OF_SCOPE']);
    expect(await snapshot(q, sessionA)).toEqual(untouched);

    // They read the students of the session they cover, which does not let them grade one.
    const cell = { hocVienId: students[0], kyNangId: skillId, mucDo: 'vung' };
    expect(await refused(sub.session, '/kienThuc/cham', { o: [cell] })).toEqual(
      [403, 'EDU_OUT_OF_SCOPE'],
    );
    expect(await snapshot(q, sessionA)).toEqual(untouched);

    // Without the skills the same lesson is theirs to save.
    await ok(sub.session, SAVE_ALL, {
      buoiHocId: sessionA,
      danhSach: body.danhSach,
    });

    // The coach of the class grades as before, and the substitute can neither change nor clear that grade.
    await ok(hlvA.session, '/kienThuc/cham', { o: [cell] });
    const graded = await snapshot(q, sessionA);
    expect(graded.learned).toHaveLength(1);
    for (const mucDo of ['chua_vung', null])
      expect(
        await refused(sub.session, '/kienThuc/cham', {
          o: [{ ...cell, mucDo }],
        }),
      ).toEqual([403, 'EDU_OUT_OF_SCOPE']);
    expect(await snapshot(q, sessionA)).toEqual(graded);
  },
);
