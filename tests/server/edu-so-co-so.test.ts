import { expect } from 'vitest';

import { monthBefore } from '../../server/edu/so-co-so.js';
import { todayVn } from '../../server/edu/so-du.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

/**
 * The branches side by side (V-20): every figure is the one its own report shows. Made-up names only.
 */
type Rows = Record<string, string | number | null>[];

test('each figure matches the report it comes from, and a coach cannot ask', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'so-hlv-a', 'edu_hlv');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    managerA: hlvA.id,
  });
  const q = (connection as any).query;
  const month = monthBefore(todayVn().slice(0, 7));
  const earlier = monthBefore(month);
  await q
    .insertInto('eduGoiHoc')
    .values({
      hocVienId: ids.hocVienA,
      soBuoi: 10,
      donGia: 100000,
      thanhTien: 1000000,
      ngayMua: `${earlier}-01`,
      nguoiTaoId: 'x',
    })
    .execute();
  const pack = await q
    .selectFrom('eduGoiHoc')
    .select('id')
    .executeTakeFirstOrThrow();
  const pay = async (coSoId: number, thang: string, soTien: number) => {
    await q
      .insertInto('eduThanhToan')
      .values({
        goiHocId: pack.id,
        hocVienId: ids.hocVienA,
        coSoId,
        soTien,
        hinhThuc: 'tien_mat',
        ngay: `${thang}-05`,
        thang,
        nguoiGhiNhanId: 'x',
      })
      .execute();
  };
  await pay(ids.coSoA, month, 900_000);
  await pay(ids.coSoA, earlier, 400_000);
  await pay(ids.coSoB, earlier, 250_000);
  for (const ngay of [`${earlier}-10`, `${month}-10`]) {
    await q
      .insertInto('eduBuoiHoc')
      .values({
        lopId: ids.lopA,
        ngay,
        gioBatDau: '17:30',
        gioKetThuc: '19:00',
        trangThai: 'da_diem_danh',
      })
      .execute();
    const session = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .where('ngay', '=', ngay)
      .where('lopId', '=', ids.lopA)
      .executeTakeFirstOrThrow();
    await q
      .insertInto('eduDiemDanh')
      .values({
        buoiHocId: session.id,
        hocVienId: ids.hocVienA,
        trangThai: 'co_mat',
      })
      .execute();
  }

  const read = async (body: Record<string, unknown>): Promise<Rows> => {
    const response = await post(admin, '/baoCao/xem', body);
    expect(response.status).toBe(200);
    return ((await response.json()) as { data: { rows: Rows } }).data.rows;
  };
  const compared = await read({ loai: 'soSanhCoSo' });
  const range = { tuThang: earlier, denThang: month };
  const sources: Record<string, Rows> = {
    kpiGiuChan: await read({ loai: 'kpiGiuChan', ...range }),
    doanhThu: await read({ loai: 'doanhThu', ...range }),
  };
  expect(compared.length).toBeGreaterThan(0);
  for (const row of compared) {
    for (const [key, thang] of [
      ['kyNay', month],
      ['kyTruoc', earlier],
    ] as const) {
      const source = sources[String(row.nguon)]?.find(
        (r) => r.coSo === row.coSo && r.thang === thang,
      );
      expect(row[key]).toBe(
        source?.[String(row.ma)] ?? (row.ma === 'doanhThu' ? 0 : null),
      );
    }
  }
  const money = compared.filter((row) => row.ma === 'doanhThu');
  expect(money.map((row) => [row.kyNay, row.kyTruoc]).sort()).toEqual([
    [0, 250_000],
    [900_000, 400_000],
  ]);

  expect(
    (await post(hlvA.session, '/baoCao/xem', { loai: 'soSanhCoSo' })).status,
  ).toBe(403);
});
