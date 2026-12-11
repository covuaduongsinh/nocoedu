import { describe, expect, it } from 'vitest';

import { returnsOf } from '../../server/edu/kpi-cham-soc-bao-cao.js';
import {
  computeCareKpi,
  type KpiInput,
  type KpiTalk,
} from '../../server/edu/kpi-cham-soc.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// The care KPIs (D2-13). Every name and phone is made up.
const TODAY = '2026-03-10';
let nextId = 0;
const talk = (over: Partial<KpiTalk> = {}): KpiTalk => ({
  id: ++nextId,
  coSoId: 1,
  lienHeId: null,
  phuHuynhId: null,
  hocVienId: null,
  chieu: 'di',
  ketQua: 'lien_lac_duoc',
  diemHaiLong: null,
  ngay: '2026-03-05',
  nguoiGhiId: 'an',
  ...over,
});
const input = (over: Partial<KpiInput> = {}): KpiInput => ({
  tuNgay: '2026-01-14',
  denNgay: TODAY,
  talks: [],
  contacts: [],
  returns: [],
  parentsOf: new Map(),
  ...over,
});

describe('the rules of the care KPIs', () => {
  it('counts outgoing talks, the share that got through and the average score, per person and branch', () => {
    const rows = computeCareKpi(
      input({
        talks: [
          talk(),
          talk({ ketQua: 'khong_nghe' }),
          talk({ ketQua: 'khong_nghe' }),
          talk({ chieu: 'den', diemHaiLong: 4 }),
          talk({ diemHaiLong: 5, nguoiGhiId: 'binh' }),
          talk({ coSoId: 2 }),
          // Outside the range.
          talk({ ngay: '2025-12-01' }),
        ],
      }),
      TODAY,
    );
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      coSoId: 1,
      nguoiId: 'an',
      soDi: 3,
      tiLeKetNoi: 33.3,
      csat: 4,
      csatSo: 1,
    });
    expect(rows[1]).toMatchObject({ nguoiId: 'binh', soDi: 1, csat: 5 });
    expect(rows[2]).toMatchObject({ coSoId: 2, soDi: 1, csat: null });
  });

  it('leaves a message still waiting for an answer out of the share that got through', () => {
    const [row] = computeCareKpi(
      {
        tuNgay: '2026-01-01',
        denNgay: '2026-12-31',
        talks: [
          talk({ id: 1, ketQua: 'lien_lac_duoc' }),
          talk({ id: 2, ketQua: 'da_nhan' }),
        ],
        contacts: null,
        returns: null,
        parentsOf: new Map(),
      },
      '2027-01-01',
    );
    expect(row).toMatchObject({ soDi: 2, tiLeKetNoi: 100 });
  });

  it('credits a prospect to the first caller, on time or not, and keeps those nobody called', () => {
    const rows = computeCareKpi(
      input({
        contacts: [
          { id: 1, coSoId: 1, ngayTao: '2026-03-01' },
          { id: 2, coSoId: 1, ngayTao: '2026-03-01' },
          { id: 3, coSoId: 1, ngayTao: '2026-03-01' },
          // Its deadline has not passed: not judged.
          { id: 4, coSoId: 1, ngayTao: TODAY },
        ],
        talks: [
          talk({ lienHeId: 1, ngay: '2026-03-02' }),
          talk({ lienHeId: 1, ngay: '2026-03-04', nguoiGhiId: 'binh' }),
          talk({ lienHeId: 2, ngay: '2026-03-06', nguoiGhiId: 'binh' }),
        ],
      }),
      TODAY,
    );
    expect(rows.find((r) => r.nguoiId === 'an')).toMatchObject({
      lienHeTong: 1,
      lienHeDungHan: 1,
      tiLeSla: 100,
    });
    expect(rows.find((r) => r.nguoiId === 'binh')).toMatchObject({
      lienHeTong: 1,
      lienHeDungHan: 0,
      tiLeSla: 0,
    });
    expect(rows.at(-1)).toMatchObject({ nguoiId: '', lienHeTong: 1 });
  });

  it('credits a returning student to the last call between leaving and coming back', () => {
    const rows = computeCareKpi(
      input({
        returns: [
          { hocVienId: 7, ngayNghi: '2026-02-01', ngayQuayLai: '2026-03-01' },
          // Nobody called: nobody is credited.
          { hocVienId: 8, ngayNghi: '2026-02-01', ngayQuayLai: '2026-03-01' },
        ],
        parentsOf: new Map([[7, [70]]]),
        talks: [
          talk({ hocVienId: 7, ngay: '2026-02-10' }),
          talk({ phuHuynhId: 70, ngay: '2026-02-20', nguoiGhiId: 'binh' }),
          // Before the student left.
          talk({ hocVienId: 8, ngay: '2026-01-20' }),
        ],
      }),
      TODAY,
    );
    expect(rows.find((r) => r.nguoiId === 'binh')?.winBack).toBe(1);
    expect(rows.find((r) => r.nguoiId === 'an')?.winBack).toBe(0);
  });

  it('leaves the columns empty, never zero, when the caller may not read their source', () => {
    const [row] = computeCareKpi(
      input({ talks: [talk()], contacts: null, returns: null }),
      TODAY,
    );
    expect(row).toMatchObject({
      lienHeTong: null,
      lienHeDungHan: null,
      tiLeSla: null,
      winBack: null,
    });
  });

  it('reads the days a student came back from the status history', () => {
    expect(
      returnsOf([
        {
          id: 1,
          hocVienId: 7,
          tuTrangThai: 'dang_hoc',
          denTrangThai: 'da_nghi',
          ngay: '2026-02-01',
        },
        {
          id: 2,
          hocVienId: 7,
          tuTrangThai: 'da_nghi',
          denTrangThai: 'dang_hoc',
          ngay: '2026-03-01',
        },
      ]),
    ).toEqual([
      { hocVienId: 7, ngayNghi: '2026-02-01', ngayQuayLai: '2026-03-01' },
    ]);
  });
});

test('the report shows a branch manager their branch only, and a coach none', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'kc-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'kc-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'kc-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  await connection.query
    .insertInto('eduTuongTac')
    .values(
      [ids.coSoA, ids.coSoB].map((coSoId) => ({
        coSoId,
        hocVienId: coSoId === ids.coSoA ? ids.hocVienA : ids.hocVienB,
        kenh: 'goi',
        chieu: 'di',
        ketQua: 'lien_lac_duoc',
        loai: 'cham_soc',
        noiDung: 'Đã gọi hỏi thăm.',
        ngay: today,
        nguoiGhiId: managerA.id,
        createdAt: new Date(),
      })),
    )
    .execute();

  type Answer = { data: { rows: { coSo: string; soDi: number }[] } };
  const all = (await (
    await post(admin, '/baoCao/xem', { loai: 'kpiChamSoc' })
  ).json()) as Answer;
  expect(all.data.rows.map((r) => r.coSo).sort()).toEqual([
    'Cơ sở Mẫu A',
    'Cơ sở Mẫu B',
  ]);
  const mine = (await (
    await post(managerA.session, '/baoCao/xem', { loai: 'kpiChamSoc' })
  ).json()) as Answer;
  expect(mine.data.rows.map((r) => r.coSo)).toEqual(['Cơ sở Mẫu A']);
  expect(mine.data.rows[0]?.soDi).toBe(1);

  expect(
    (await post(hlvA.session, '/baoCao/xem', { loai: 'kpiChamSoc' })).status,
  ).toBe(403);
  expect(
    (
      await post(admin, '/baoCao/xem', {
        loai: 'kpiChamSoc',
        tuNgay: '2020-01-01',
        denNgay: '2026-01-01',
      })
    ).status,
  ).toBe(400);
});
