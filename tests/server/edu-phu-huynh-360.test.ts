import { describe, expect, it } from 'vitest';

import {
  computeRisk,
  familyStage,
  riskLevel,
  type RiskInput,
} from '../../server/edu/risk-score.js';
import {
  adminSession,
  idByMa,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// The 360° file of a family and its risk score (D2-12). Every name and phone is made up.
const TODAY = '2026-03-10';
const child = (over: Record<string, unknown> = {}) => ({
  trangThai: 'dang_hoc',
  soBuoiConLai: 10,
  vang: 0,
  ...over,
});
const input = (over: Partial<RiskInput> = {}): RiskInput => ({
  children: [child()],
  lastCallDay: TODAY,
  openComplaints: 0,
  ...over,
});
const reasons = (value: RiskInput) =>
  computeRisk(value, TODAY).lyDo.map((line) => line.ma);

describe('the risk score of a family', () => {
  it('is zero, with no reason, for a family that is fine', () => {
    expect(computeRisk(input(), TODAY)).toMatchObject({
      diem: 0,
      muc: 'thap',
      giaiDoan: 'dang_hoc',
      lyDo: [],
    });
  });

  it('adds each reason once, with its points and the number behind it', () => {
    expect(
      computeRisk(input({ children: [child({ vang: 3 })] }), TODAY).lyDo,
    ).toEqual([{ ma: 'vang_nhieu', diem: 30, so: 3 }]);
    expect(
      computeRisk(input({ children: [child({ soBuoiConLai: 1 })] }), TODAY)
        .lyDo,
    ).toEqual([{ ma: 'sap_het_buoi', diem: 25, so: 1 }]);
    expect(
      computeRisk(input({ lastCallDay: '2026-01-01' }), TODAY).lyDo,
    ).toEqual([{ ma: 'lau_khong_cham_soc', diem: 25, so: 68 }]);
    expect(computeRisk(input({ openComplaints: 2 }), TODAY).lyDo).toEqual([
      { ma: 'phan_anh_mo', diem: 20, so: 2 },
    ]);
  });

  it('counts a family nobody ever called, but not one called 30 days ago', () => {
    expect(reasons(input({ lastCallDay: null }))).toEqual([
      'lau_khong_cham_soc',
    ]);
    expect(reasons(input({ lastCallDay: '2026-02-08' }))).toEqual([]);
    expect(reasons(input({ lastCallDay: '2026-02-07' }))).toEqual([
      'lau_khong_cham_soc',
    ]);
  });

  it('looks at the studying children only, and a family without one is not "uncared"', () => {
    const left = input({
      children: [
        child({ trangThai: 'da_nghi', vang: 9, soBuoiConLai: 0 }),
        child({ trangThai: 'tam_nghi', vang: 9, soBuoiConLai: 0 }),
      ],
      lastCallDay: null,
    });
    expect(reasons(left)).toEqual([]);
    expect(computeRisk(left, TODAY).giaiDoan).toBe('tam_nghi');
  });

  it('adds up to 100 at most and picks the level', () => {
    const worst = computeRisk(
      input({
        children: [child({ vang: 5, soBuoiConLai: 0 })],
        lastCallDay: null,
        openComplaints: 1,
      }),
      TODAY,
    );
    expect(worst).toMatchObject({ diem: 100, muc: 'cao' });
    expect(riskLevel(29)).toBe('thap');
    expect(riskLevel(30)).toBe('trung_binh');
    expect(riskLevel(59)).toBe('trung_binh');
    expect(riskLevel(60)).toBe('cao');
  });

  it('takes the most advanced status of the children as the stage', () => {
    expect(familyStage([])).toBe('chua_co_con');
    expect(
      familyStage([{ trangThai: 'da_nghi' }, { trangThai: 'hoc_thu' }]),
    ).toBe('hoc_thu');
    expect(
      familyStage([{ trangThai: 'hoc_thu' }, { trangThai: 'dang_hoc' }]),
    ).toBe('dang_hoc');
  });
});

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'ph-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'ph-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'ph-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  await connection.query
    .insertInto('eduPhuHuynh')
    .values({
      ma: 'PH-360',
      hoTen: 'Phụ huynh Mẫu 360',
      soDienThoai: '0900000360',
    })
    .execute();
  const phuHuynhId = await idByMa(connection, 'eduPhuHuynh', 'PH-360');
  for (const hocVienId of [ids.hocVienA, ids.hocVienB]) {
    await connection.query
      .insertInto('eduHocVienPhuHuynh')
      .values({ hocVienId, phuHuynhId, quanHe: 'me', lienHeChinh: true })
      .execute();
  }
  return { admin, hlvA, managerA, ids, phuHuynhId };
}

type Answer = {
  data: {
    diem: number;
    muc: string;
    giaiDoan: string;
    lyDo: { ma: string; diem: number }[];
    con: { ma: string }[];
    phanAnhMo: number | null;
    thieu: string[];
  };
};

test('the file shows the children, the score and why; a branch manager sees their own child only; a coach is refused', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, managerA, ids, phuHuynhId } = await setup(
    testApp,
    connection,
  );
  await connection.query
    .insertInto('eduPhanAnh')
    .values({
      ma: 'PA36000',
      coSoId: ids.coSoA,
      phuHuynhId,
      hocVienId: ids.hocVienA,
      kenh: 'goi',
      noiDung: 'Nội dung riêng của phụ huynh mẫu.',
      mucDo: 'nhe',
      trangThai: 'moi',
      ngay: '2026-03-01',
      hanXuLy: new Date('2099-01-01T00:00:00Z'),
      nguoiGhiId: 'u1',
      createdAt: new Date('2026-03-01T00:00:00Z'),
    })
    .execute();

  const response = await post(admin, '/phuHuynh/hoSo360', { phuHuynhId });
  const text = JSON.stringify(await response.clone().json());
  const all = (await response.json()) as Answer;
  expect(all.data.con.map((c) => c.ma).sort()).toEqual(['HS-A', 'HS-B']);
  expect(all.data.phanAnhMo).toBe(1);
  expect(all.data.lyDo.map((l) => l.ma)).toContain('phan_anh_mo');
  // Nobody ever called this family.
  expect(all.data.lyDo.map((l) => l.ma)).toContain('lau_khong_cham_soc');
  expect(all.data.diem).toBe(
    all.data.lyDo.reduce((sum, line) => sum + line.diem, 0),
  );
  // What the family said is never in the file.
  expect(text).not.toContain('Nội dung riêng');

  const mine = (await (
    await post(managerA.session, '/phuHuynh/hoSo360', { phuHuynhId })
  ).json()) as Answer;
  expect(mine.data.con.map((c) => c.ma)).toEqual(['HS-A']);

  expect(
    (await post(hlvA.session, '/phuHuynh/hoSo360', { phuHuynhId })).status,
  ).toBe(403);
  expect(
    (await post(admin, '/phuHuynh/hoSo360', { phuHuynhId: 999_999 })).status,
  ).toBe(404);
});

test('a call to the family takes the "not cared for" reason away', async ({
  testApp,
  connection,
}) => {
  const { admin, ids, phuHuynhId } = await setup(testApp, connection);
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  await connection.query
    .insertInto('eduTuongTac')
    .values({
      coSoId: ids.coSoA,
      phuHuynhId,
      kenh: 'goi',
      chieu: 'di',
      ketQua: 'lien_lac_duoc',
      loai: 'cham_soc',
      noiDung: 'Đã gọi hỏi thăm.',
      ngay: today,
      nguoiGhiId: 'u1',
      createdAt: new Date(),
    })
    .execute();
  const answer = (await (
    await post(admin, '/phuHuynh/hoSo360', { phuHuynhId })
  ).json()) as Answer;
  expect(answer.data.lyDo.map((l) => l.ma)).not.toContain('lau_khong_cham_soc');
});

type List = {
  data: {
    rows: { phuHuynhId: number; diem: number; muc: string; lyDo: string[] }[];
    tong: number;
  };
};

test('the list gives the same score as the file, keeps only who needs attention, and refuses a coach', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, phuHuynhId } = await setup(testApp, connection);
  // A family with no child: score 0.
  await connection.query
    .insertInto('eduPhuHuynh')
    .values({
      ma: 'PH-361',
      hoTen: 'Phụ huynh Mẫu 361',
      soDienThoai: '0900000361',
    })
    .execute();
  const quietId = await idByMa(connection, 'eduPhuHuynh', 'PH-361');

  const one = (await (
    await post(admin, '/phuHuynh/hoSo360', { phuHuynhId })
  ).json()) as Answer;
  const asked = (await (
    await post(admin, '/phuHuynh/ruiRo', {
      phuHuynhIds: [phuHuynhId, quietId],
    })
  ).json()) as List;
  expect(asked.data.rows).toHaveLength(2);
  expect(
    asked.data.rows.find((row) => row.phuHuynhId === phuHuynhId),
  ).toMatchObject({
    diem: one.data.diem,
    muc: one.data.muc,
    lyDo: one.data.lyDo.map((line) => line.ma),
  });
  expect(
    asked.data.rows.find((row) => row.phuHuynhId === quietId),
  ).toMatchObject({ diem: 0, muc: 'thap' });

  const response = await post(admin, '/phuHuynh/ruiRo', {});
  expect(JSON.stringify(await response.clone().json())).not.toContain(
    '0900000360',
  );
  const attention = (await response.json()) as List;
  const listed = attention.data.rows.map((row) => row.phuHuynhId);
  expect(listed).not.toContain(quietId);
  expect(attention.data.rows.every((row) => row.muc !== 'thap')).toBe(true);

  expect((await post(hlvA.session, '/phuHuynh/ruiRo', {})).status).toBe(403);
});
