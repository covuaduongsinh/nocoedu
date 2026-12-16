import { expect } from 'vitest';

import { EDU_MCP_BLOCKED_COLLECTIONS } from '../../server/edu/mcp-blocklist.js';
import { adminSession, jsonHeaders, test } from '../helpers/edu.js';

type Session = Awaited<ReturnType<typeof adminSession>>;

/** One MCP `tools/call` as the signed-in person; the tool's own JSON answer. */
async function tool(
  session: Session,
  name: string,
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const response = await session.fetch('/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      origin: 'http://localhost',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args },
    }),
  });
  expect(response.status).toBe(200);
  const body = JSON.parse(await response.text()) as {
    result?: { content?: { text: string }[] };
  };
  return JSON.parse(body.result?.content?.[0]?.text ?? '{}') as Record<
    string,
    unknown
  >;
}

test('the generic MCP tools never reach the sensitive NocoEdu tables, even for a person allowed to read them', async ({
  testApp,
}) => {
  const admin = await adminSession(testApp);

  // The list is pinned: dropping a name is a decision, and this test says so.
  expect([...EDU_MCP_BLOCKED_COLLECTIONS]).toEqual(
    expect.arrayContaining([
      'eduXuatDuLieuNhatKy',
      'eduNhapLarkNhatKy',
      'eduTuongTac',
      'eduPhanAnh',
      'eduHocVienTrangThai',
      'eduLienHeLichSu',
      'eduGiaoDichNganHang',
      'eduGopTrung',
      'eduNhanXetThang',
      'eduLinkPhuHuynh',
      'eduPhienPhuHuynh',
      'eduYeuCauGiaHan',
      'eduChungNhan',
      'eduDangKyBuoi',
      'eduCaThem',
      'eduSoDiem',
      'eduMucDiem',
      'eduQua',
      'eduDoiQua',
      'eduViec',
      'eduThuLaoMoc',
      'eduLopMoc',
      'eduLopLich',
      'eduTaiKhoanGv',
      'eduThuLaoLop',
      'eduThuLaoBuoi',
    ]),
  );

  // Control: an ordinary NocoEdu table is still readable, so the block is specific.
  const control = await tool(admin, 'nb_query_records', {
    collection: 'eduCoSo',
  });
  expect(control.ok).toBe(true);

  for (const collection of EDU_MCP_BLOCKED_COLLECTIONS) {
    for (const name of [
      'nb_query_records',
      'nb_describe_collection',
    ] as const) {
      const answer = await tool(admin, name, { collection });
      expect(
        { collection, name, ok: answer.ok, code: answer.code },
        `${name} on ${collection}`,
      ).toEqual({ collection, name, ok: false, code: 'COLLECTION_BLOCKED' });
    }
  }

  // They are not even listed.
  const listed = await tool(admin, 'nb_list_collections', { limit: 100 });
  const names = (listed.collections as { name: string }[]).map(
    (collection) => collection.name,
  );
  expect(names).toContain('eduCoSo');
  for (const collection of EDU_MCP_BLOCKED_COLLECTIONS)
    expect(names).not.toContain(collection);

  // Writing stays blocked once an administrator opens MCP writes: a published monthly comment is frozen by
  // `/nhanXet/luu`, a check the generic record tools would skip (D4-02).
  const opened = await admin.fetch('/mcpServer/configuration', {
    method: 'PUT',
    headers: jsonHeaders(),
    body: JSON.stringify({
      readOnly: false,
      allowCreate: true,
      allowUpdate: true,
    }),
  });
  expect(opened.status).toBe(200);
  for (const [name, args] of [
    ['nb_create_record', { collection: 'eduNhanXetThang', values: {} }],
    [
      'nb_update_record',
      { collection: 'eduNhanXetThang', id: 1, values: { noiDung: 'x' } },
    ],
  ] as const)
    expect({ name, code: (await tool(admin, name, args)).code }).toEqual({
      name,
      code: 'COLLECTION_BLOCKED',
    });
  expect(
    (
      await tool(admin, 'nb_call_api', {
        method: 'POST',
        path: '/api/nhanXetThang/findMany',
        body: {},
      })
    ).code,
  ).toBe('PATH_DENIED');
});

test('nb_call_api never reaches the reports or the status history, however the path is written', async ({
  testApp,
}) => {
  const admin = await adminSession(testApp);
  const call = (path: string) =>
    tool(admin, 'nb_call_api', { method: 'GET', path });

  // Control: the tool itself works.
  expect(await call('/api/healthz')).toMatchObject({ ok: true });

  for (const path of [
    '/api/baoCao/xem',
    '/api/baoCao/xuatCsv',
    '/baocao/xem',
    '/api/hocVien/lichSuTrangThai',
    '/api/congPhuHuynh/taoLink',
    '/congphuhuynh/tongQuan',
    '/api/giaHan/danhSach',
    '/api/chungNhan/danhSach',
    '/api/viec/danhSach',
    '/api/kyLuong/maQr',
    '/api/kyLuong/maQr/danhSach',
  ])
    expect(await call(path)).toMatchObject({ ok: false, code: 'PATH_DENIED' });

  // The router would read these as the paths above, so they are refused before the denylist is asked.
  for (const path of [
    '/api/bao%43ao/xem',
    '/api/./baoCao/xem',
    '/api/bao\tCao/xem',
  ])
    expect(await call(path)).toMatchObject({ ok: false, code: 'INVALID_PATH' });
});
