import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// D4-06: the public lookup of certificates is off by default. With `EDU_CERT_PUBLIC_PAGE` unset when the application
// starts, its path is not registered; the staff issue and print all the same.
delete process.env.EDU_CERT_PUBLIC_PAGE;
delete process.env.EDU_CERT_VERIFY_URL;

const dataOf = async (response: Response): Promise<any> =>
  ((await response.json()) as { data: unknown }).data;

test('with the switch off, the lookup does not exist and is not in the API document', async ({
  testApp,
  request,
}) => {
  for (const method of ['GET', 'POST']) {
    const response = await request('/chungNhan/traCuu', {
      method,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
      },
      ...(method === 'POST'
        ? { body: JSON.stringify({ ma: 'ABCDE-FGH23' }) }
        : {}),
    });
    expect(response.status).toBe(404);
    expect(
      ((await response.json()) as { error: { reason: string } }).error.reason,
    ).toBe('ROUTE_NOT_FOUND');
  }
  const admin = await adminSession(testApp);
  const paths = Object.keys(
    (
      (await (await admin.fetch('/swagger')).json()) as {
        paths: Record<string, unknown>;
      }
    ).paths,
  );
  expect(paths).toContain('/api/chungNhan/cap');
  expect(paths).not.toContain('/api/chungNhan/traCuu');
});

test('with the switch off, the staff still issue and print', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'cnt-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'cnt-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'cnt-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection as never, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as unknown as { query: any }).query;
  await q
    .insertInto('eduHocVienLenCap')
    .values({
      hocVienId: ids.hocVienA,
      tuLevelKey: 'tot',
      denLevelKey: 'ma',
      ngay: '2027-04-01',
      nguoiXacNhanId: hlvA.id,
    })
    .execute();
  const pending = await dataOf(
    await post(managerA.session, '/chungNhan/choCap', {}),
  );
  const issued = await post(managerA.session, '/chungNhan/cap', {
    lenCapId: pending.danhSach[0].lenCapId,
  });
  expect(issued.status).toBe(201);
  const { id } = await dataOf(issued);
  const sheet = await dataOf(
    await post(managerA.session, '/chungNhan/xem', { id }),
  );
  expect(sheet.urlTraCuu).toMatch(
    /^https:\/\/dsc\.edu\.vn\/xac-thuc#[A-Z2-9]{5}-[A-Z2-9]{5}$/u,
  );
  const list = await dataOf(
    await post(managerA.session, '/chungNhan/danhSach', {}),
  );
  expect(list.cauHinh).toEqual({
    urlTraCuu: 'https://dsc.edu.vn/xac-thuc',
    daCauHinhUrl: false,
    trangTraCuuMo: false,
  });
});
