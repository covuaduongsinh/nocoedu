import { expect } from 'vitest';

import { adminSession, post, test } from '../helpers/edu.js';

// D3-06 is off by default: with `EDU_BTVN_PUBLIC_PAGE` unset when the application starts, the homework routes are not
// registered at all. Every path answers exactly what a path that never existed answers, and the API document does not
// name them. `edu-btvn.test.ts` covers the switch on (and off again while running).
delete process.env.EDU_BTVN_PUBLIC_PAGE;

const send = (
  request: (path: string, init?: RequestInit) => Promise<Response>,
  path: string,
  body: object,
) =>
  request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost' },
    body: JSON.stringify(body),
  });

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

test('with the switch off, the public and the coach paths do not exist', async ({
  testApp,
  request,
}) => {
  const token = 'A'.repeat(43);
  for (const [path, body] of [
    ['/btvnCongKhai/mo', { token }],
    ['/btvnCongKhai/nuoc', { token, bai: 0, buoc: 0, nuoc: 'e2e4' }],
    ['/btvnCongKhai/xemLoiGiai', { token, bai: 0 }],
    ['/btvnCongKhaiKhongCo', {}],
  ] as const)
    expect(await answerOf(await send(request, path, body))).toEqual(
      notFound(path),
    );

  // A signed-in administrator, who holds `edu.btvn`, finds nothing either.
  const admin = await adminSession(testApp);
  for (const path of [
    '/btvn/danhSach',
    '/btvn/chiTiet',
    '/btvn/tao',
    '/btvn/taoLink',
    '/btvn/thuHoi',
    '/btvn/dong',
  ])
    expect(await answerOf(await post(admin, path, { id: 1 }))).toEqual(
      notFound(path),
    );
});

test('with the switch off, the API document does not name the homework routes', async ({
  testApp,
}) => {
  const admin = await adminSession(testApp);
  const document = await admin.fetch('/swagger');
  expect(document.status).toBe(200);
  const paths = Object.keys(
    ((await document.json()) as { paths: Record<string, unknown> }).paths,
  );
  // The document itself is served (the library's routes are in it); only the homework routes are missing.
  expect(paths).toContain('/api/baiTapCo/danhSach');
  expect(paths.filter((path) => /btvn/iu.test(path))).toEqual([]);
});
