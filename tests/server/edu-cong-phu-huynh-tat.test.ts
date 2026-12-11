import { expect } from 'vitest';

import { adminSession, post, test } from '../helpers/edu.js';

// D4-01a is off by default: with `EDU_PARENT_PORTAL` unset when the application starts, the portal routes are not
// registered at all. Every path answers exactly what a path that never existed answers, and the API document does not
// name them. `edu-cong-phu-huynh.test.ts` covers the switch on (and off again while running).
delete process.env.EDU_PARENT_PORTAL;

const answerOf = async (response: Response) => {
  const { requestId: _id, ...error } = (
    (await response.json()) as { error: Record<string, unknown> }
  ).error;
  return { status: response.status, error };
};

const notFound = (path: string) => ({
  status: 404,
  error: {
    code: 404,
    status: 'NOT_FOUND',
    reason: 'ROUTE_NOT_FOUND',
    domain: 'app',
    message: `No API route matches POST /api${path}.`,
  },
});

test('with the switch off, the parent and the staff paths do not exist', async ({
  testApp,
  request,
}) => {
  for (const [path, body] of [
    ['/congPhuHuynh/moLink', { token: 'A'.repeat(43) }],
    ['/congPhuHuynh/tongQuan', {}],
    ['/congPhuHuynh/hocVien', { hocVienId: 1 }],
    [
      '/congPhuHuynh/baoNghi',
      { hocVienId: 1, ngay: '2027-01-05', gioBatDau: '18:00' },
    ],
    ['/congPhuHuynh/dongY', { hocVienId: 1 }],
    ['/congPhuHuynh/dongY/ghiNhan', { hocVienId: 1 }],
    ['/congPhuHuynh/dongY/rutLai', { hocVienId: 1 }],
    ['/congPhuHuynh/giaHan', { hocVienId: 1 }],
    ['/congPhuHuynh/giaHan/xem', { hocVienId: 1 }],
    ['/congPhuHuynh/dangXuat', {}],
    ['/congPhuHuynhKhongCo', {}],
  ] as const) {
    const response = await request(path, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
      },
      body: JSON.stringify(body),
    });
    expect(response.headers.getSetCookie().join()).not.toContain('edu_ph_');
    expect(await answerOf(response)).toEqual(notFound(path));
  }

  // A signed-in administrator, who holds `edu.congPhuHuynh`, finds nothing either.
  const admin = await adminSession(testApp);
  for (const path of [
    '/congPhuHuynh/taoLink',
    '/congPhuHuynh/thuHoi',
    '/congPhuHuynh/danhSach',
    '/giaHan/danhSach',
    '/giaHan/xuLy',
  ])
    expect(await answerOf(await post(admin, path, { phuHuynhId: 1 }))).toEqual(
      notFound(path),
    );
});

test('with the switch off, the API document does not name the portal routes', async ({
  testApp,
}) => {
  const admin = await adminSession(testApp);
  const document = await admin.fetch('/swagger');
  expect(document.status).toBe(200);
  const paths = Object.keys(
    ((await document.json()) as { paths: Record<string, unknown> }).paths,
  );
  // The document itself is served; only the portal routes are missing.
  expect(paths).toContain('/api/gopTrung/danhSach');
  expect(paths.filter((path) => /congPhuHuynh|giaHan/iu.test(path))).toEqual(
    [],
  );
});
