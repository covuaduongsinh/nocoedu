import { expect } from 'vitest';

import { addDays, todayVn } from '../../server/edu/so-du.js';
import { parentMessage, type MessageData } from '../../shared/edu-mau-tin.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// V-14: the facts a ready-made message may use, and who may read them. Every name is made up.

test('the facts of a child come only to whoever may record a talk and see the child', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlv = await userWithRole(testApp, admin, 'mt-hlv', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'mt-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlv.id,
    hlvB: hlv.id,
    managerA: managerA.id,
  });
  const q = connection.query;
  for (const [back, trangThai] of [
    [14, 'co_mat'],
    [7, 'vang_co_phep'],
  ] as const) {
    const ngay = addDays(todayVn(), -back);
    await q
      .insertInto('eduBuoiHoc')
      .values({
        lopId: ids.lopA,
        ngay,
        gioBatDau: '08:00',
        gioKetThuc: '09:00',
        trangThai: 'da_diem_danh',
      })
      .execute();
    const session = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .where('lopId', '=', ids.lopA)
      .where('ngay', '=', ngay)
      .executeTakeFirstOrThrow();
    await q
      .insertInto('eduDiemDanh')
      .values({
        buoiHocId: Number(session.id),
        hocVienId: ids.hocVienA,
        trangThai,
        daLamBtvn: trangThai === 'co_mat',
      })
      .execute();
  }

  const answer = await post(managerA.session, '/mauTin/duLieu', {
    hocVienId: ids.hocVienA,
  });
  expect(answer.status).toBe(200);
  const { data } = (await answer.json()) as { data: MessageData };
  expect(data).toMatchObject({
    buoiHoc: 2,
    buoiCoMat: 1,
    baiTap: 1,
    ngayVangCuoi: addDays(todayVn(), -7),
    hocThu: null,
    hanBaoLuu: null,
  });
  // No money travels with it.
  expect(JSON.stringify(data)).not.toMatch(/tien|gia[A-Z]|donGia/u);
  expect(parentMessage('tien_bo', data)).toContain('1/2 buổi');

  // A student of another branch, and a person without the right.
  expect(
    (
      await post(managerA.session, '/mauTin/duLieu', {
        hocVienId: ids.hocVienB,
      })
    ).status,
  ).toBe(404);
  const reader = await userWithRole(testApp, admin, 'mt-api', 'edu_api_doc');
  expect(
    (
      await post(reader.session, '/mauTin/duLieu', {
        hocVienId: ids.hocVienA,
      })
    ).status,
  ).toBe(403);
});
