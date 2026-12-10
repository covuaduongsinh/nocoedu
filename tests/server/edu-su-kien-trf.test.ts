import { describe, expect, it } from 'vitest';

import { buildTrf, fideName } from '../../server/edu/trf.js';
import { todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// D2-10b: the confirmed players of a tournament as a TRF-16 file for the pairing software.

describe('the TRF file', () => {
  it('writes plain names, family name first', () => {
    expect(fideName('Nguyễn Văn Đức')).toBe('Nguyen, Van Duc');
    expect(fideName('=HYPERLINK("x")\n001 Kẻ Lạ')).not.toMatch(/[="\n]/u);
  });

  it('puts every field in its column, with and without a FIDE number', () => {
    const file = buildTrf(
      { ten: 'Giải Mẫu', diaDiem: 'Nhà văn hoá', ngay: '2027-03-01' },
      [
        { hoTen: 'Trần Thị Mẫu', namSinh: 2016, fideId: '12400001' },
        { hoTen: 'Lê Mẫu', namSinh: null, fideId: null },
      ],
    );
    const lines = file.split('\r\n');
    expect(lines[0]).toBe('012 Giai Mau');
    expect(lines).toContain('042 2027/03/01');
    expect(lines).toContain('062 2');
    const [first, second] = lines.filter((line) => line.startsWith('001'));
    expect(first).toHaveLength(89);
    expect(first!.slice(4, 8)).toBe('   1');
    expect(first!.slice(14, 47).trimEnd()).toBe('Tran, Thi Mau');
    expect(first!.slice(53, 56)).toBe('VIE');
    expect(first!.slice(57, 68)).toBe('   12400001');
    expect(first!.slice(69, 79)).toBe('2016/00/00');
    expect(second).toHaveLength(89);
    expect(second!.slice(57, 68).trim()).toBe('');
    expect(second!.slice(69, 79).trim()).toBe('');
  });
});

test('only the confirmed are exported, by who manages the event, and the export is logged', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'trf-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'trf-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'trf-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection as never, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as unknown as { query: any }).query;
  const saved = await post(managerA.session, '/suKien/luu', {
    coSoId: ids.coSoA,
    ten: 'Giải Mẫu',
    loai: 'giai_dau',
    ngay: todayVn(),
    sucChua: 1,
  });
  expect(saved.status).toBe(200);
  const suKienId = ((await saved.json()) as { data: { id: number } }).data.id;
  expect(
    (await post(managerA.session, '/suKien/xuatTrf', { suKienId })).status,
  ).toBe(400);

  const register = (hoTenThamGia: string, soDienThoai: string) =>
    post(managerA.session, '/suKien/dangKy', {
      suKienId,
      khach: { hoTen: 'Phụ huynh Mẫu', soDienThoai, hoTenThamGia },
      dongY: true,
    });
  expect((await register('Nguyễn Được Vào', '0903000001')).status).toBe(201);
  expect((await register('Trần Đang Chờ', '0903000002')).status).toBe(201);

  const response = await post(managerA.session, '/suKien/xuatTrf', {
    suKienId,
  });
  expect(response.status).toBe(200);
  const file = await response.text();
  expect(file).toContain('Nguyen, Duoc Vao');
  expect(file).not.toContain('Dang Cho');
  expect(file).not.toContain('090300000');
  expect(file).not.toContain('Phu huynh');

  const log = await q
    .selectFrom('eduXuatDuLieuNhatKy')
    .selectAll()
    .where('loai', '=', 'su_kien_trf')
    .execute();
  expect(log).toHaveLength(1);
  expect(Number(log[0].soDong)).toBe(1);

  // A coach checks people in but does not take the list away.
  expect(
    (await post(hlvA.session, '/suKien/xuatTrf', { suKienId })).status,
  ).toBe(403);
});
