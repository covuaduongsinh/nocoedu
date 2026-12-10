import { describe, expect, it } from 'vitest';

import {
  computePerformance,
  type MarketingLead,
} from '../../server/edu/marketing.js';
import { receiveRegistration } from '../../server/edu/tiep-nhan.js';
import { todayVn } from '../../server/edu/so-du.js';
import { utmLink } from '../../shared/edu-marketing.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// D2-09: which campaign brought the contacts, the trials and the enrolments.

const lead = (over: Partial<MarketingLead>): MarketingLead => ({
  chienDichId: 1,
  ngayTao: '2027-03-01',
  hocThu: false,
  dangKy: false,
  ...over,
});

describe('the performance of a campaign', () => {
  it('counts the window, divides the cost by everything, and never by zero', () => {
    const rows = computePerformance(
      [
        { id: 1, ten: 'Hè', chiPhi: 900_000 },
        { id: 2, ten: 'Thu', chiPhi: 500_000 },
      ],
      [
        lead({ hocThu: true, dangKy: true }),
        lead({ hocThu: true }),
        // Older than the window: in the unit cost, not in the counts.
        lead({ ngayTao: '2026-01-01' }),
        lead({ chienDichId: null }),
        // A campaign the caller does not see counts as unclaimed.
        lead({ chienDichId: 99 }),
      ],
      '2027-01-01',
    );
    expect(rows[0]).toMatchObject({
      lead: 2,
      hocThu: 2,
      dangKy: 1,
      chiPhiMoiLead: 300_000,
      chiPhiMoiHocThu: 450_000,
      chiPhiMoiDangKy: 900_000,
    });
    expect(rows[1]).toMatchObject({
      lead: 0,
      chiPhi: 500_000,
      chiPhiMoiLead: null,
      chiPhiMoiDangKy: null,
    });
    expect(rows[2]).toMatchObject({
      chienDichId: null,
      lead: 2,
      chiPhi: null,
    });
  });

  it('builds a tracked link only for a web address', () => {
    expect(
      utmLink('https://dsc.edu.vn/dang-ky', {
        source: 'zalo',
        medium: '',
        campaign: 'he-2027',
      }),
    ).toBe('https://dsc.edu.vn/dang-ky?utm_source=zalo&utm_campaign=he-2027');
    expect(
      utmLink('javascript:alert(1)', {
        source: 'a',
        medium: 'b',
        campaign: 'c',
      }),
    ).toBeNull();
  });
});

const dataOf = async (response: Response): Promise<any> =>
  ((await response.json()) as { data: unknown }).data;

test('contacts are claimed by their utm and each manager counts only their branch', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'mk-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'mk-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'mk-ql-a',
    'edu_quan_ly_co_so',
  );
  const accountant = await userWithRole(testApp, admin, 'mk-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection as never, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as unknown as { query: any }).query;
  const arrive = (soDienThoai: string, coSoId: number, utmCampaign?: string) =>
    receiveRegistration(
      q,
      {
        hoTen: `Phụ huynh ${soDienThoai}`,
        soDienThoai,
        nguon: 'website',
        utmCampaign,
        dongY: true,
      },
      { coSoId, consent: true, kenh: 'website', note: null },
    );

  // One contact arrives before the campaign is written down, one after.
  await arrive('0904000001', ids.coSoA, 'He-2027');
  const saved = await post(admin, '/marketing/luu', {
    ten: 'Hè toàn CLB',
    utmCampaign: ' HE-2027 ',
    batDau: todayVn(),
    chiPhiUocTinh: 600_000,
  });
  expect(saved.status).toBe(200);
  const campaignId = (await dataOf(saved)).id;
  await arrive('0904000002', ids.coSoB, 'he-2027');
  await arrive('0904000003', ids.coSoA);
  const claimed = await q
    .selectFrom('eduLienHe')
    .select('id')
    .where('chienDichId', '=', campaignId)
    .execute();
  expect(claimed).toHaveLength(2);
  expect(
    (
      await post(admin, '/marketing/luu', {
        ten: 'Trùng',
        utmCampaign: 'he-2027',
        batDau: todayVn(),
      })
    ).status,
  ).toBe(409);
  const branchB = await post(admin, '/marketing/luu', {
    ten: 'Riêng cơ sở B',
    utmCampaign: 'rieng-b',
    coSoId: ids.coSoB,
    batDau: todayVn(),
  });
  expect(branchB.status).toBe(200);

  const all = await dataOf(
    await post(admin, '/marketing/hieuQua', { soNgay: 30 }),
  );
  const of = (data: any, ten: string) =>
    data.dong.find((row: any) => row.ten === ten);
  expect(of(all, 'Hè toàn CLB')).toMatchObject({
    lead: 2,
    chiPhi: 600_000,
    chiPhiMoiLead: 300_000,
  });
  expect(of(all, 'Chưa quy kết').lead).toBe(1);

  // Manager of A: their contacts only, no campaign of B, no share of the club's cost.
  const mine = await dataOf(
    await post(managerA.session, '/marketing/hieuQua', { soNgay: 30 }),
  );
  expect(of(mine, 'Hè toàn CLB')).toMatchObject({ lead: 1, chiPhi: null });
  expect(of(mine, 'Riêng cơ sở B')).toBeUndefined();
  expect(
    (
      await post(managerA.session, '/marketing/luu', {
        ten: 'x',
        utmCampaign: 'x',
        batDau: todayVn(),
      })
    ).status,
  ).toBe(403);
  expect(
    (await post(accountant.session, '/marketing/hieuQua', {})).status,
  ).toBe(200);
  expect((await post(hlvA.session, '/marketing/hieuQua', {})).status).toBe(403);

  const csv = await post(admin, '/marketing/xuatCsv', { soNgay: 90 });
  expect(csv.status).toBe(200);
  const text = await csv.text();
  expect(text).toContain('Hè toàn CLB');
  expect(text).not.toContain('Phụ huynh');
  expect(text).not.toContain('090400000');
  const log = await q
    .selectFrom('eduXuatDuLieuNhatKy')
    .selectAll()
    .where('loai', '=', 'marketing_csv')
    .execute();
  expect(log).toHaveLength(1);
});
