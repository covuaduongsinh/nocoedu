import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const ASSIGN = '/goiHoc/ganBuoiHoc';
const DETAIL = '/goiHoc/chiTiet';
const PROFILE = '/hocVien/hoSo360';

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'gb-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'gb-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'gb-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'gb-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = connection.query;

  const makePackage = async (
    hocVienId: number,
    soBuoi: number,
    ngayMua: string,
    trangThai = 'hieu_luc',
  ) => {
    await q
      .insertInto('eduGoiHoc')
      .values({
        hocVienId,
        soBuoi,
        donGia: 100000,
        thanhTien: soBuoi * 100000,
        ngayMua,
        trangThai,
        nguoiTaoId: 'seed',
      })
      .execute();
    const row = await q
      .selectFrom('eduGoiHoc')
      .select('id')
      .where('hocVienId', '=', hocVienId)
      .where('ngayMua', '=', ngayMua)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };

  let balanceA = 12;
  const makeSession = async (
    lopId: number,
    hocVienId: number,
    ngay: string,
    trangThai: string,
    soBuoiDaTru: number,
  ) => {
    await q
      .insertInto('eduBuoiHoc')
      .values({
        lopId,
        ngay,
        gioBatDau: '18:00',
        gioKetThuc: '19:30',
        trangThai: 'da_diem_danh',
      })
      .execute();
    const session = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .where('lopId', '=', lopId)
      .where('ngay', '=', ngay)
      .executeTakeFirstOrThrow();
    await q
      .insertInto('eduDiemDanh')
      .values({
        buoiHocId: Number(session.id),
        hocVienId,
        trangThai,
        soBuoiDaTru,
      })
      .execute();
    const mark = await q
      .selectFrom('eduDiemDanh')
      .select('id')
      .where('buoiHocId', '=', Number(session.id))
      .where('hocVienId', '=', hocVienId)
      .executeTakeFirstOrThrow();
    if (soBuoiDaTru > 0 && hocVienId === ids.hocVienA) {
      balanceA -= soBuoiDaTru;
      await q
        .insertInto('eduSoDuNhatKy')
        .values({
          hocVienId,
          thayDoi: -soBuoiDaTru,
          soDuSau: balanceA,
          lyDo: 'diem_danh',
          diemDanhId: Number(mark.id),
          createdAt: new Date().toISOString(),
        })
        .execute();
    }
    return Number(mark.id);
  };

  const pack1 = await makePackage(ids.hocVienA, 2, '2026-09-01');
  const pack2 = await makePackage(ids.hocVienA, 10, '2026-10-01');
  const packCancelled = await makePackage(
    ids.hocVienA,
    5,
    '2026-08-01',
    'da_huy',
  );
  const packB = await makePackage(ids.hocVienB, 5, '2026-09-01');

  const mark1 = await makeSession(
    ids.lopA,
    ids.hocVienA,
    '2026-10-02',
    'co_mat',
    1,
  );
  const mark2 = await makeSession(
    ids.lopA,
    ids.hocVienA,
    '2026-10-09',
    'co_mat',
    1,
  );
  const mark3 = await makeSession(
    ids.lopA,
    ids.hocVienA,
    '2026-10-16',
    'co_mat',
    1,
  );
  const markFree = await makeSession(
    ids.lopA,
    ids.hocVienA,
    '2026-10-23',
    'hoc_thu',
    0,
  );
  const markB = await makeSession(
    ids.lopB,
    ids.hocVienB,
    '2026-10-03',
    'co_mat',
    1,
  );

  await q
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: balanceA })
    .where('id', '=', ids.hocVienA)
    .execute();

  return {
    admin,
    hlvA,
    managerA,
    keToan,
    ids,
    pack1,
    pack2,
    packCancelled,
    packB,
    mark1,
    mark2,
    mark3,
    markFree,
    markB,
  };
}

test('assigning sessions enforces authentication, permissions and branch scope', async ({
  testApp,
  connection,
  request,
}) => {
  const s = await setup(testApp, connection);

  const anon = await request(ASSIGN, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost' },
    body: JSON.stringify({
      hocVienId: s.ids.hocVienA,
      goiHocId: s.pack2,
      diemDanhIds: [s.mark1],
    }),
  });
  expect(anon.status).toBe(401);

  // Coach holds no package permission -> 403.
  const coachRes = await post(s.hlvA.session, ASSIGN, {
    hocVienId: s.ids.hocVienA,
    goiHocId: s.pack2,
    diemDanhIds: [s.mark1],
  });
  expect(coachRes.status).toBe(403);

  // Branch manager cannot touch student or package of another branch -> 404.
  const outOfScope = await post(s.managerA.session, ASSIGN, {
    hocVienId: s.ids.hocVienB,
    goiHocId: s.packB,
    diemDanhIds: [s.markB],
  });
  expect(outOfScope.status).toBe(404);

  // Branch manager can assign within their own branch.
  const inScope = await post(s.managerA.session, ASSIGN, {
    hocVienId: s.ids.hocVienA,
    goiHocId: s.pack2,
    diemDanhIds: [s.mark1],
  });
  expect(inScope.status).toBe(200);
});

test('assigning one or more sessions updates term remaining sessions across chiTiet and hoSo360, and supports unpinning', async ({
  testApp,
  connection,
}) => {
  const s = await setup(testApp, connection);

  // Accountant pins mark1 and mark2 into pack2 (10 sessions); mark3 remains unpinned and fills pack1 (2 sessions) via FIFO.
  const assignRes = await post(s.keToan.session, ASSIGN, {
    hocVienId: s.ids.hocVienA,
    goiHocId: s.pack2,
    diemDanhIds: [s.mark1, s.mark2],
  });
  expect(assignRes.status).toBe(200);
  const assignBody = (await assignRes.json()) as {
    data: {
      soBuoiGan: number;
      soBuoiBoGan: number;
      ky: { goiHocId: number; soBuoi: number; daDung: number; conLai: number };
    };
  };
  expect(assignBody.data.soBuoiGan).toBe(2);
  expect(assignBody.data.soBuoiBoGan).toBe(0);
  expect(assignBody.data.ky).toEqual({
    goiHocId: s.pack2,
    soBuoi: 10,
    daDung: 2,
    conLai: 8,
  });

  // Package 1 now has 1 used (mark3 via FIFO) and 1 left; Package 2 has 2 pinned (mark1, mark2) and 8 left.
  const detail1 = (
    (await (await post(s.admin, DETAIL, { goiHocId: s.pack1 })).json()) as {
      data: {
        daDung: number;
        conLai: number;
        cacBuoi: { diemDanhId: number; ganTay: boolean }[];
      };
    }
  ).data;
  expect([detail1.daDung, detail1.conLai]).toEqual([1, 1]);
  expect(detail1.cacBuoi.map((b) => [b.diemDanhId, b.ganTay])).toEqual([
    [s.mark3, false],
  ]);

  const detail2 = (
    (await (await post(s.admin, DETAIL, { goiHocId: s.pack2 })).json()) as {
      data: {
        daDung: number;
        conLai: number;
        cacBuoi: { diemDanhId: number; ganTay: boolean }[];
      };
    }
  ).data;
  expect([detail2.daDung, detail2.conLai]).toEqual([2, 8]);
  expect(detail2.cacBuoi.map((b) => [b.diemDanhId, b.ganTay])).toEqual([
    [s.mark1, true],
    [s.mark2, true],
  ]);

  // Student file reflects the exact manual pins and remaining sessions.
  const profile = (
    (await (
      await post(s.admin, PROFILE, { hocVienId: s.ids.hocVienA })
    ).json()) as {
      data: {
        hocPhi: {
          cacKy: {
            goiHocId: number;
            kySo: number;
            daDung: number;
            conLai: number;
            soBuoiGanTay: number;
          }[];
        };
        buoiHoc: {
          diemDanhId: number;
          kySo: number | null;
          goiHocId: number | null;
          ganTayGoiHocId: number | null;
        }[];
      };
    }
  ).data;
  expect(
    profile.hocPhi.cacKy.map((k) => [
      k.goiHocId,
      k.daDung,
      k.conLai,
      k.soBuoiGanTay,
    ]),
  ).toEqual([
    [s.pack1, 1, 1, 0],
    [s.pack2, 2, 8, 2],
  ]);
  const byMark = new Map(profile.buoiHoc.map((b) => [b.diemDanhId, b]));
  expect(byMark.get(s.mark1)).toMatchObject({
    kySo: 2,
    goiHocId: s.pack2,
    ganTayGoiHocId: s.pack2,
  });
  expect(byMark.get(s.mark3)).toMatchObject({
    kySo: 1,
    goiHocId: s.pack1,
    ganTayGoiHocId: null,
  });

  // Atomic swap: pin mark3 into pack2 while unpinning mark1 back to FIFO in one call.
  const swapRes = await post(s.admin, ASSIGN, {
    hocVienId: s.ids.hocVienA,
    goiHocId: s.pack2,
    diemDanhIds: [s.mark3],
    boGanIds: [s.mark1],
  });
  expect(swapRes.status).toBe(200);
  const swapBody = (await swapRes.json()) as {
    data: {
      soBuoiGan: number;
      soBuoiBoGan: number;
      ky: { daDung: number; conLai: number };
    };
  };
  expect(swapBody.data.soBuoiGan).toBe(1);
  expect(swapBody.data.soBuoiBoGan).toBe(1);
  expect(swapBody.data.ky).toMatchObject({ daDung: 2, conLai: 8 });

  // Reset remaining pins back to automatic FIFO (`goiHocId: null`).
  const resetRes = await post(s.admin, ASSIGN, {
    hocVienId: s.ids.hocVienA,
    goiHocId: null,
    diemDanhIds: [s.mark2, s.mark3],
  });
  expect(resetRes.status).toBe(200);
  const detailAfterReset = (
    (await (await post(s.admin, DETAIL, { goiHocId: s.pack1 })).json()) as {
      data: { daDung: number; conLai: number };
    }
  ).data;
  expect([detailAfterReset.daDung, detailAfterReset.conLai]).toEqual([2, 0]);
});

test('assigning rejects non-deducted sessions, inactive packages, cross-student records and overlapping ids', async ({
  testApp,
  connection,
}) => {
  const s = await setup(testApp, connection);

  const nonDeducted = await post(s.admin, ASSIGN, {
    hocVienId: s.ids.hocVienA,
    goiHocId: s.pack2,
    diemDanhIds: [s.markFree],
  });
  expect(nonDeducted.status).toBe(400);

  const inactivePack = await post(s.admin, ASSIGN, {
    hocVienId: s.ids.hocVienA,
    goiHocId: s.packCancelled,
    diemDanhIds: [s.mark1],
  });
  expect(inactivePack.status).toBe(400);

  const otherStudentPack = await post(s.admin, ASSIGN, {
    hocVienId: s.ids.hocVienA,
    goiHocId: s.packB,
    diemDanhIds: [s.mark1],
  });
  expect(otherStudentPack.status).toBe(400);

  const otherStudentMark = await post(s.admin, ASSIGN, {
    hocVienId: s.ids.hocVienA,
    goiHocId: s.pack2,
    diemDanhIds: [s.markB],
  });
  expect(otherStudentMark.status).toBe(400);

  const overlapping = await post(s.admin, ASSIGN, {
    hocVienId: s.ids.hocVienA,
    goiHocId: s.pack2,
    diemDanhIds: [s.mark1],
    boGanIds: [s.mark1],
  });
  expect(overlapping.status).toBe(400);

  const empty = await post(s.admin, ASSIGN, {
    hocVienId: s.ids.hocVienA,
    goiHocId: s.pack2,
    diemDanhIds: [],
  });
  expect(empty.status).toBe(400);
});

test('assigning uncounted historical attendance sessions activates balance deduction, writes ledger rows, and updates remaining sessions', async ({
  testApp,
  connection,
}) => {
  const s = await setup(testApp, connection);
  const q = connection.query;

  const addHistorical = async (ngay: string, trangThai: string) => {
    await q
      .insertInto('eduBuoiHoc')
      .values({
        lopId: s.ids.lopA,
        ngay,
        gioBatDau: '18:00',
        gioKetThuc: '19:30',
        trangThai: 'da_diem_danh',
      })
      .execute();
    const session = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .where('lopId', '=', s.ids.lopA)
      .where('ngay', '=', ngay)
      .executeTakeFirstOrThrow();
    await q
      .insertInto('eduDiemDanh')
      .values({
        buoiHocId: Number(session.id),
        hocVienId: s.ids.hocVienA,
        trangThai,
        soBuoiDaTru: 0,
        tinhVaoSoDu: false,
      })
      .execute();
    const mark = await q
      .selectFrom('eduDiemDanh')
      .select('id')
      .where('buoiHocId', '=', Number(session.id))
      .where('hocVienId', '=', s.ids.hocVienA)
      .executeTakeFirstOrThrow();
    return Number(mark.id);
  };

  const hist1 = await addHistorical('2026-10-25', 'co_mat');
  const hist2 = await addHistorical('2026-10-27', 'co_mat');
  const histTrial = await addHistorical('2026-10-29', 'hoc_thu');

  // Student file surfaces uncounted deductible rows (`chuaTinhSoDu: true`) to tuition staff, not trial rows or coaches.
  const beforeProfile = (
    (await (
      await post(s.admin, PROFILE, { hocVienId: s.ids.hocVienA })
    ).json()) as {
      data: {
        tongHop: { soBuoiConLai: number };
        buoiHoc: {
          diemDanhId: number;
          soBuoiDaTru: number;
          chuaTinhSoDu?: boolean;
        }[];
      };
    }
  ).data;
  const beforeMap = new Map(
    beforeProfile.buoiHoc.map((row) => [row.diemDanhId, row]),
  );
  expect(beforeMap.get(hist1)?.chuaTinhSoDu).toBe(true);
  expect(beforeMap.get(hist2)?.chuaTinhSoDu).toBe(true);
  expect(beforeMap.get(histTrial)?.chuaTinhSoDu).toBeUndefined();
  const balanceBefore = beforeProfile.tongHop.soBuoiConLai;

  const coachProfile = (
    (await (
      await post(s.hlvA.session, PROFILE, { hocVienId: s.ids.hocVienA })
    ).json()) as {
      data: {
        buoiHoc: { diemDanhId: number; chuaTinhSoDu?: boolean }[];
      };
    }
  ).data;
  expect(
    coachProfile.buoiHoc.every((row) => row.chuaTinhSoDu === undefined),
  ).toBe(true);

  // Uncounted trial session is still refused even though `tinhVaoSoDu = false`.
  const trialRes = await post(s.admin, ASSIGN, {
    hocVienId: s.ids.hocVienA,
    goiHocId: s.pack2,
    diemDanhIds: [histTrial],
  });
  expect(trialRes.status).toBe(400);

  // Pinning the 2 uncounted present sessions into pack2 activates deduction and updates term remaining sessions.
  const assignRes = await post(s.keToan.session, ASSIGN, {
    hocVienId: s.ids.hocVienA,
    goiHocId: s.pack2,
    diemDanhIds: [hist1, hist2],
  });
  expect(assignRes.status).toBe(200);
  const assignBody = (await assignRes.json()) as {
    data: {
      soBuoiGan: number;
      soBuoiKichHoat: number;
      ky: { goiHocId: number; soBuoi: number; daDung: number; conLai: number };
    };
  };
  expect(assignBody.data.soBuoiGan).toBe(2);
  expect(assignBody.data.soBuoiKichHoat).toBe(2);
  // pack2 (10 sessions): 2 pinned historical + 1 FIFO overflow from mark3 = 3 used, 7 left.
  expect(assignBody.data.ky).toEqual({
    goiHocId: s.pack2,
    soBuoi: 10,
    daDung: 3,
    conLai: 7,
  });

  // Student balance moved down by 2 and 2 ledger rows were written.
  const studentRow = await q
    .selectFrom('eduHocVien')
    .select('soBuoiConLai')
    .where('id', '=', s.ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(Number(studentRow.soBuoiConLai)).toBe(balanceBefore - 2);
  const ledgerRows = await q
    .selectFrom('eduSoDuNhatKy')
    .select(['diemDanhId', 'thayDoi', 'lyDo'])
    .where('diemDanhId', 'in', [hist1, hist2])
    .execute();
  expect(ledgerRows).toHaveLength(2);
  expect(
    ledgerRows.every(
      (row) => Number(row.thayDoi) === -1 && row.lyDo === 'diem_danh',
    ),
  ).toBe(true);

  // After saving, the rows are normal counted pinned sessions with no `chuaTinhSoDu` flag.
  const afterProfile = (
    (await (
      await post(s.admin, PROFILE, { hocVienId: s.ids.hocVienA })
    ).json()) as {
      data: {
        buoiHoc: {
          diemDanhId: number;
          soBuoiDaTru: number;
          ganTayGoiHocId: number | null;
          chuaTinhSoDu?: boolean;
        }[];
      };
    }
  ).data;
  const afterMap = new Map(
    afterProfile.buoiHoc.map((row) => [row.diemDanhId, row]),
  );
  expect(afterMap.get(hist1)).toMatchObject({
    soBuoiDaTru: 1,
    ganTayGoiHocId: s.pack2,
  });
  expect(afterMap.get(hist1)?.chuaTinhSoDu).toBeUndefined();
});
