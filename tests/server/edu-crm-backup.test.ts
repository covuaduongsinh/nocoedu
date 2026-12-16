import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const LEAD = '/edu/crm/lead-sync';
const BACKUP = '/heThong/backup/exportJson';
const RESTORE = '/heThong/backup/importJson';
const ATTENDANCE_CSV = '/diemDanh/xuatCsv';
const TUITION_CSV = '/hocPhi/xuatCsv';

const VN_TODAY = () =>
  new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'cb-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'cb-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'cb-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'cb-kt', 'edu_ke_toan');
  const quanTri = await userWithRole(testApp, admin, 'cb-qt', 'edu_quan_tri');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  await connection.query
    .deleteFrom('eduXuatDuLieuNhatKy')
    .allowAllRows()
    .execute();
  return { admin, hlvA, hlvB, managerA, keToan, quanTri, ids };
}

const text = async (response: Response) => response.text();
const lines = (csv: string) =>
  csv
    .replace(/^\uFEFF/u, '')
    .split('\r\n')
    .filter(Boolean);

/** Runs `run` with the CRM secret set (or removed), and puts the environment back. */
async function withCrmToken<T>(
  token: string | undefined,
  run: () => Promise<T>,
): Promise<T> {
  const before = process.env.EDU_CRM_WEBHOOK_TOKEN;
  if (token === undefined) delete process.env.EDU_CRM_WEBHOOK_TOKEN;
  else process.env.EDU_CRM_WEBHOOK_TOKEN = token;
  try {
    return await run();
  } finally {
    if (before === undefined) delete process.env.EDU_CRM_WEBHOOK_TOKEN;
    else process.env.EDU_CRM_WEBHOOK_TOKEN = before;
  }
}

const lead = (
  request: (path: string, init: RequestInit) => Promise<Response>,
  headers: Record<string, string> = {},
  path = LEAD,
) =>
  request(path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      ...headers,
    },
    body: JSON.stringify({
      hoTen: 'Phụ huynh Mẫu CRM',
      soDienThoai: '0900000123',
      ghiChu: 'Quan tâm lớp cờ vua',
    }),
  });

test('the CRM webhook is refused without a configured secret, and has no built-in default', async ({
  testApp,
  connection,
  request,
}) => {
  await setup(testApp, connection);
  await withCrmToken(undefined, async () => {
    // The old built-in default must not open the route.
    const response = await lead(request, {
      'x-crm-token': 'nocoedu-crm-secret',
    });
    expect(response.status).toBe(403);
    expect(
      (await response.json()) as { error: { reason?: string } },
    ).toMatchObject({});
  });
  await withCrmToken('   ', async () => {
    expect((await lead(request, { 'x-crm-token': '   ' })).status).toBe(403);
  });
  expect(
    await connection.query.selectFrom('eduLienHe').select('id').execute(),
  ).toHaveLength(0);
});

test('the CRM webhook needs the secret in the header, never in the address', async ({
  testApp,
  connection,
  request,
}) => {
  await setup(testApp, connection);
  await withCrmToken('test-crm-secret-value', async () => {
    expect((await lead(request)).status).toBe(401);
    expect(
      (await lead(request, { 'x-crm-token': 'wrong-secret' })).status,
    ).toBe(401);
    expect(
      (await lead(request, { 'x-crm-token': 'test-crm-secret-value-' })).status,
    ).toBe(401);
    // A secret in the query string is not read.
    expect(
      (await lead(request, {}, `${LEAD}?token=test-crm-secret-value`)).status,
    ).toBe(401);
    expect(
      await connection.query.selectFrom('eduLienHe').select('id').execute(),
    ).toHaveLength(0);

    const ok = await lead(request, { 'x-crm-token': 'test-crm-secret-value' });
    expect(ok.status).toBe(200);
    const rows = await connection.query
      .selectFrom('eduLienHe')
      .select(['trangThai', 'ghiChu', 'coSoId'])
      .execute();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.trangThai).toBe('moi');
    expect(rows[0]?.ghiChu).toBe('[NocoCRM] Quan tâm lớp cờ vua');
    await connection.query.deleteFrom('eduLienHe').allowAllRows().execute();
  });
});

test('the CRM webhook refuses a branch that does not exist and validates the body after the secret', async ({
  testApp,
  connection,
  request,
}) => {
  await setup(testApp, connection);
  await withCrmToken('test-crm-secret-value', async () => {
    const missing = await request(LEAD, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
        'x-crm-token': 'test-crm-secret-value',
      },
      body: JSON.stringify({
        hoTen: 'Phụ huynh Mẫu CRM',
        soDienThoai: '0900000123',
        coSoId: 999_999,
      }),
    });
    expect(missing.status).toBe(400);
    const invalid = await request(LEAD, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
        'x-crm-token': 'test-crm-secret-value',
      },
      body: JSON.stringify({ hoTen: '' }),
    });
    expect(invalid.status).toBe(400);
  });
});

test('the CRM webhook cuts a 1,000-character note to fit the 500-character column (Postgres rejects a longer one)', async ({
  testApp,
  connection,
  request,
}) => {
  await setup(testApp, connection);
  await withCrmToken('test-crm-secret-value', async () => {
    const response = await request(LEAD, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
        'x-crm-token': 'test-crm-secret-value',
      },
      body: JSON.stringify({
        hoTen: 'Phụ huynh Ghi Chú Dài',
        soDienThoai: '0900000999',
        ghiChu: 'a'.repeat(1000),
      }),
    });
    expect(response.status).toBeLessThan(300);
  });
  const rows = await connection.query
    .selectFrom('eduLienHe')
    .select('ghiChu')
    .where('soDienThoai', '=', '0900000999')
    .execute();
  expect(rows).toHaveLength(1);
  const note = String(rows[0]?.ghiChu);
  expect(note.length).toBe(500);
  expect(note.startsWith('[NocoCRM] a')).toBe(true);
  expect(note.endsWith('…')).toBe(true);
});

test('backup and restore: 401 without a session, 403 for everybody but the administrator', async ({
  testApp,
  connection,
  request,
}) => {
  const { hlvA, managerA, keToan } = await setup(testApp, connection);
  for (const path of [BACKUP, RESTORE]) {
    const anonymous = await request(path, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
      },
      body: '{}',
    });
    expect(`${path} ${anonymous.status}`).toBe(`${path} 401`);
    for (const person of [hlvA, managerA, keToan]) {
      const response = await post(
        person.session,
        path,
        path === RESTORE ? { data: {}, xacNhan: 'XAC_NHAN_KHOI_PHUC' } : {},
      );
      expect(`${path} ${response.status}`).toBe(`${path} 403`);
    }
  }
  // Nothing was logged or restored by the refused calls.
  expect(
    await connection.query
      .selectFrom('eduXuatDuLieuNhatKy')
      .select('id')
      .execute(),
  ).toHaveLength(0);
});

test('the administrator takes a snapshot of every table, and the use is logged', async ({
  testApp,
  connection,
}) => {
  const { admin, quanTri, ids } = await setup(testApp, connection);
  for (const session of [admin, quanTri.session]) {
    const response = await post(session, BACKUP, {});
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      data: {
        tongSoBang: number;
        soBanGhi: number;
        duLieu: Record<string, { id: number }[]>;
      };
    };
    expect(body.data.tongSoBang).toBe(Object.keys(body.data.duLieu).length);
    expect(body.data.duLieu.eduCoSo?.map((row) => row.id).sort()).toEqual(
      [ids.coSoA, ids.coSoB].sort(),
    );
    expect(body.data.duLieu.eduHocVien).toHaveLength(2);
  }
  const log = await connection.query
    .selectFrom('eduXuatDuLieuNhatKy')
    .select(['loai', 'soDong'])
    .execute();
  expect(log.map((row) => row.loai)).toEqual(['sao_luu_json', 'sao_luu_json']);
  expect(Number(log[0]?.soDong)).toBeGreaterThan(0);
});

test('a restore writes only the tables of a snapshot, needs the confirmation, and is logged', async ({
  testApp,
  connection,
}) => {
  const { admin } = await setup(testApp, connection);
  const sachId = 900_001;
  await connection.query.deleteFrom('eduSach').allowAllRows().execute();

  const unconfirmed = await post(admin, RESTORE, {
    data: {},
    xacNhan: 'yes',
  });
  expect(unconfirmed.status).toBe(400);

  const response = await post(admin, RESTORE, {
    xacNhan: 'XAC_NHAN_KHOI_PHUC',
    data: {
      eduSach: [
        {
          id: sachId,
          kyHieu: 'SACH-KP1',
          ten: 'Sách Mẫu Khôi phục',
          giaBia: 1000,
          giaBan: 800,
          trangThai: 'dang_ban',
        },
      ],
      // Not tables of a snapshot: ignored, never written.
      eduXuatDuLieuNhatKy: [
        { userId: 'x', loai: 'gia', soDong: 1, createdAt: new Date() },
      ],
      users: [{ id: 'x', email: 'x@example.com' }],
    },
  });
  expect(response.status).toBe(200);
  const body = (await response.json()) as {
    data: { tongKhoiPhuc: number; boQua: number };
  };
  expect(body.data.tongKhoiPhuc).toBe(1);
  expect(
    await connection.query
      .selectFrom('eduSach')
      .select('kyHieu')
      .where('kyHieu', '=', 'SACH-KP1')
      .execute(),
  ).toHaveLength(1);
  const log = await connection.query
    .selectFrom('eduXuatDuLieuNhatKy')
    .select(['loai', 'soDong'])
    .execute();
  expect(log).toEqual([{ loai: 'khoi_phuc_json', soDong: 1 }]);

  // The same snapshot again: the row is already there, so it is left as it is, not duplicated.
  const again = (await (
    await post(admin, RESTORE, {
      xacNhan: 'XAC_NHAN_KHOI_PHUC',
      data: {
        eduSach: [
          {
            id: sachId,
            kyHieu: 'SACH-KP1',
            ten: 'Sách Mẫu Khôi phục',
            giaBia: 1000,
            giaBan: 800,
            trangThai: 'dang_ban',
          },
        ],
      },
    })
  ).json()) as { data: { tongKhoiPhuc: number; boQua: number } };
  expect(again.data).toMatchObject({ tongKhoiPhuc: 0, boQua: 1 });
  await connection.query.deleteFrom('eduSach').allowAllRows().execute();
});

/** One session in each branch today, one attendance row each; the student of A has a formula for a name. */
async function attendanceFixture(
  connection: Parameters<typeof seedSchool>[0],
  ids: Awaited<ReturnType<typeof seedSchool>>,
) {
  const q = connection.query;
  await q
    .updateTable('eduHocVien')
    .set({ hoTen: '=Học viên Mẫu A' })
    .where('id', '=', ids.hocVienA)
    .execute();
  for (const [lopId, hocVienId, nhanXet] of [
    [ids.lopA, ids.hocVienA, '+gõ công thức'],
    [ids.lopB, ids.hocVienB, 'Nhận xét B'],
  ] as const) {
    await q
      .insertInto('eduBuoiHoc')
      .values({
        lopId,
        ngay: VN_TODAY(),
        gioBatDau: '17:30',
        gioKetThuc: '19:00',
        trangThai: 'da_diem_danh',
      })
      .execute();
    const session = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .where('lopId', '=', lopId)
      .executeTakeFirstOrThrow();
    await q
      .insertInto('eduDiemDanh')
      .values({
        buoiHocId: Number(session.id),
        hocVienId,
        trangThai: 'co_mat',
        daLamBtvn: true,
        nhanXet,
        soBuoiDaTru: 1,
      })
      .execute();
  }
}

test('the attendance export needs the export action and 401 without a session', async ({
  testApp,
  connection,
  request,
}) => {
  const { hlvA, hlvB, ids } = await setup(testApp, connection);
  await attendanceFixture(connection, ids);
  const anonymous = await request(ATTENDANCE_CSV, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
    },
    body: '{}',
  });
  expect(anonymous.status).toBe(401);
  // A coach sees attendance on screen but may not take the file, not even of their own class.
  for (const coach of [hlvA, hlvB]) {
    expect((await post(coach.session, ATTENDANCE_CSV, {})).status).toBe(403);
    expect(
      (await post(coach.session, ATTENDANCE_CSV, { lopId: ids.lopA })).status,
    ).toBe(403);
  }
  expect(
    await connection.query
      .selectFrom('eduXuatDuLieuNhatKy')
      .select('id')
      .execute(),
  ).toHaveLength(0);
});

test('the attendance export holds only what the caller sees, is logged, and neutralizes formulas', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, keToan, ids } = await setup(testApp, connection);
  await attendanceFixture(connection, ids);

  const manager = await post(managerA.session, ATTENDANCE_CSV, {});
  expect(manager.status).toBe(200);
  expect(manager.headers.get('content-type')).toContain('text/csv');
  const managerLines = lines(await text(manager));
  expect(managerLines).toHaveLength(2);
  expect(managerLines[1]).toContain('HS-A');
  // A formula in a name or a note is written as text, never as a formula.
  expect(managerLines[1]).toContain("'=Học viên Mẫu A");
  expect(managerLines[1]).toContain("'+gõ công thức");
  expect(managerLines.join('\n')).not.toContain('HS-B');
  expect(managerLines.join('\n')).not.toContain('Nhận xét B');

  // A class or a branch outside the scope is refused, not silently empty.
  expect(
    (await post(managerA.session, ATTENDANCE_CSV, { lopId: ids.lopB })).status,
  ).toBe(403);

  // The accountant and the administrator see both branches; one class narrows it.
  for (const session of [keToan.session, admin]) {
    expect(
      lines(await text(await post(session, ATTENDANCE_CSV, {}))),
    ).toHaveLength(3);
  }
  const oneClass = lines(
    await text(await post(admin, ATTENDANCE_CSV, { lopId: ids.lopB })),
  );
  expect(oneClass).toHaveLength(2);
  expect(oneClass[1]).toContain('HS-B');

  // Each successful export is one log row: who, which export, how many rows; never a name.
  const log = await connection.query
    .selectFrom('eduXuatDuLieuNhatKy')
    .select(['userId', 'loai', 'soDong', 'boLoc'])
    .where('loai', '=', 'diem_danh_csv')
    .execute();
  expect(log).toHaveLength(4);
  const managerLog = log.find((row) => row.userId === managerA.id);
  expect(Number(managerLog?.soDong)).toBe(1);
  expect(JSON.stringify(log)).not.toContain('Học viên');
  expect(JSON.stringify(log)).not.toContain('HS-');
});

test('the attendance export defaults to the current month and rejects a malformed month', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  await attendanceFixture(connection, ids);
  // An old session is outside the default month.
  await connection.query
    .insertInto('eduBuoiHoc')
    .values({
      lopId: ids.lopA,
      ngay: '2020-01-05',
      gioBatDau: '17:30',
      gioKetThuc: '19:00',
      trangThai: 'da_diem_danh',
    })
    .execute();
  const old = await connection.query
    .selectFrom('eduBuoiHoc')
    .select('id')
    .where('ngay', '=', '2020-01-05')
    .executeTakeFirstOrThrow();
  await connection.query
    .insertInto('eduDiemDanh')
    .values({
      buoiHocId: Number(old.id),
      hocVienId: ids.hocVienA,
      trangThai: 'vang_co_phep',
      soBuoiDaTru: 0,
    })
    .execute();
  expect(lines(await text(await post(admin, ATTENDANCE_CSV, {})))).toHaveLength(
    3,
  );
  const january = lines(
    await text(await post(admin, ATTENDANCE_CSV, { thang: '2020-01' })),
  );
  expect(january).toHaveLength(2);
  expect(january[1]).toContain('Vắng có phép');
  expect((await post(admin, ATTENDANCE_CSV, { thang: '2020-13' })).status).toBe(
    400,
  );
});

async function tuitionFixture(
  connection: Parameters<typeof seedSchool>[0],
  ids: Awaited<ReturnType<typeof seedSchool>>,
) {
  const q = connection.query;
  await q
    .updateTable('eduHocVien')
    .set({ hoTen: '@Học viên Mẫu A' })
    .where('id', '=', ids.hocVienA)
    .execute();
  for (const hocVienId of [ids.hocVienA, ids.hocVienB]) {
    await q
      .insertInto('eduGoiHoc')
      .values({
        hocVienId,
        soBuoi: 12,
        donGia: 100000,
        thanhTien: 1200000,
        ngayMua: VN_TODAY(),
        nguoiTaoId: 'x',
      })
      .execute();
  }
}

test('the tuition export: 401, 403 without the export action, scope and log', async ({
  testApp,
  connection,
  request,
}) => {
  const { admin, hlvA, managerA, keToan, ids } = await setup(
    testApp,
    connection,
  );
  await tuitionFixture(connection, ids);
  const anonymous = await request(TUITION_CSV, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
    },
    body: '{}',
  });
  expect(anonymous.status).toBe(401);
  expect((await post(hlvA.session, TUITION_CSV, {})).status).toBe(403);

  const manager = lines(
    await text(await post(managerA.session, TUITION_CSV, {})),
  );
  expect(manager).toHaveLength(2);
  expect(manager[1]).toContain('HS-A');
  expect(manager[1]).toContain("'@Học viên Mẫu A");
  expect(manager.join('\n')).not.toContain('HS-B');
  expect(
    (await post(managerA.session, TUITION_CSV, { coSoId: ids.coSoB })).status,
  ).toBe(403);

  for (const session of [keToan.session, admin]) {
    expect(
      lines(await text(await post(session, TUITION_CSV, {}))),
    ).toHaveLength(3);
  }
  const branchB = lines(
    await text(await post(admin, TUITION_CSV, { coSoId: ids.coSoB })),
  );
  expect(branchB).toHaveLength(2);
  expect(branchB[1]).toContain('HS-B');

  const log = await connection.query
    .selectFrom('eduXuatDuLieuNhatKy')
    .select(['userId', 'soDong', 'boLoc'])
    .where('loai', '=', 'hoc_phi_csv')
    .execute();
  expect(log).toHaveLength(4);
  expect(JSON.stringify(log)).not.toContain('Học viên');
});

type Snapshot = {
  data: {
    phienBan: string;
    tongSoBang: number;
    soBanGhi: number;
    duLieu: Record<string, Record<string, unknown>[]>;
  };
};

/** A row in every one of the 33 tables of a snapshot (made-up data), on top of what `seedSchool` made. */
async function everyTable(
  connection: Parameters<typeof seedSchool>[0],
  ids: Awaited<ReturnType<typeof seedSchool>>,
  hlvId: string,
) {
  const q = connection.query;
  const one = async (table: string, where: [string, string | number]) =>
    Number(
      (
        await q
          .selectFrom(table)
          .select('id')
          .where(where[0], '=', where[1])
          .executeTakeFirstOrThrow()
      ).id,
    );
  await q
    .insertInto('eduLopLich')
    .values({
      lopId: ids.lopA,
      thu: 2,
      gioBatDau: '17:30',
      gioKetThuc: '19:00',
    })
    .execute();
  await q
    .insertInto('eduHocVienLenCap')
    .values({
      hocVienId: ids.hocVienA,
      tuLevelKey: 'tot',
      denLevelKey: 'ma',
      ngay: '2026-11-01',
      nguoiXacNhanId: hlvId,
    })
    .execute();
  // A group of a class, a student placed in it and the history of that move.
  await q
    .insertInto('eduLopNhom')
    .values({ lopId: ids.lopA, ten: 'Nhóm Mẫu', thuTu: 1 })
    .execute();
  const groupId = await one('eduLopNhom', ['ten', 'Nhóm Mẫu']);
  await q
    .updateTable('eduHocVien')
    .set({ nhomId: groupId })
    .where('id', '=', ids.hocVienA)
    .execute();
  await q
    .insertInto('eduHocVienChuyenNhom')
    .values({
      hocVienId: ids.hocVienA,
      tuNhomId: null,
      denNhomId: groupId,
      ngay: '2026-11-01',
      nguoiThucHienId: hlvId,
      ghiChu: null,
    })
    .execute();
  await q
    .insertInto('eduPhuHuynh')
    .values({ ma: 'PH-X', hoTen: 'Phụ huynh Mẫu X', soDienThoai: '0900000077' })
    .execute();
  const parentId = await one('eduPhuHuynh', ['ma', 'PH-X']);
  await q
    .insertInto('eduHocVienPhuHuynh')
    .values({
      hocVienId: ids.hocVienA,
      phuHuynhId: parentId,
      quanHe: 'me',
      lienHeChinh: true,
    })
    .execute();
  await q
    .insertInto('eduDongY')
    .values({
      hocVienId: ids.hocVienA,
      phuHuynhId: parentId,
      mucDich: 'hoc_tap',
      dongY: true,
      treDongY: false,
      phienBanDieuKhoan: 'v1',
      thoiDiem: new Date('2026-11-01T03:00:00.000Z'),
      kenh: 'giay',
      nguoiGhiNhanId: hlvId,
    })
    .execute();
  await q
    .insertInto('eduBuoiHoc')
    .values({
      lopId: ids.lopA,
      ngay: '2026-11-02',
      gioBatDau: '17:30',
      gioKetThuc: '19:00',
      trangThai: 'da_diem_danh',
    })
    .execute();
  const sessionId = await one('eduBuoiHoc', ['lopId', ids.lopA]);
  await q
    .insertInto('eduDiemDanh')
    .values({
      buoiHocId: sessionId,
      hocVienId: ids.hocVienA,
      trangThai: 'co_mat',
      daLamBtvn: true,
      nhanXet: 'Ghi chú mẫu',
      soBuoiDaTru: 1,
    })
    .execute();
  const markId = await one('eduDiemDanh', ['buoiHocId', sessionId]);
  // The knowledge system (GĐ 4): a topic, a skill, the skill taught in the session, and what the student learned.
  await q
    .insertInto('eduChuDe')
    .values({ levelKey: 'tot', ma: 'CD-MAU', ten: 'Chủ đề Mẫu', thuTu: 1 })
    .execute();
  const topicId = await one('eduChuDe', ['ma', 'CD-MAU']);
  await q
    .insertInto('eduKyNang')
    .values({
      chuDeId: topicId,
      ma: 'KN-MAU',
      ten: 'Kỹ năng Mẫu',
      moTa: 'Mô tả mẫu',
      thuTu: 1,
    })
    .execute();
  const skillId = await one('eduKyNang', ['ma', 'KN-MAU']);
  await q
    .insertInto('eduBuoiHocKyNang')
    .values({
      buoiHocId: sessionId,
      lopId: ids.lopA,
      kyNangId: skillId,
      nhomId: groupId,
    })
    .execute();
  await q
    .insertInto('eduHocVienKyNang')
    .values({
      hocVienId: ids.hocVienA,
      kyNangId: skillId,
      mucDo: 'da_hoc',
      nguon: 'buoi_hoc',
      buoiHocId: sessionId,
      nguoiChamId: null,
      capNhatLuc: new Date('2026-11-02T10:00:00.000Z'),
    })
    .execute();
  // The tests of a level (GĐ 5): a test, the skill it covers and one mark.
  await q
    .insertInto('eduBaiKiemTra')
    .values({
      ten: 'Bài kiểm tra Mẫu',
      loai: 'len_cap',
      levelKey: 'tot',
      lopId: ids.lopA,
      coSoId: ids.coSoA,
      ngay: '2026-11-10',
      diemDat: 70,
      trangThai: 'nhap',
      nguoiTaoId: hlvId,
      createdAt: new Date('2026-11-10T03:00:00.000Z'),
    })
    .execute();
  const testId = await one('eduBaiKiemTra', ['ten', 'Bài kiểm tra Mẫu']);
  await q
    .insertInto('eduBaiKiemTraKyNang')
    .values({ baiKiemTraId: testId, kyNangId: skillId, diemToiDa: 10 })
    .execute();
  await q
    .insertInto('eduKetQuaKiemTra')
    .values({
      baiKiemTraId: testId,
      hocVienId: ids.hocVienA,
      kyNangId: skillId,
      diem: 8,
      nguoiNhapId: hlvId,
      capNhatLuc: new Date('2026-11-10T04:00:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduGoiHoc')
    .values({
      hocVienId: ids.hocVienA,
      soBuoi: 12,
      donGia: 100000,
      thanhTien: 1200000,
      ngayMua: '2026-11-01',
      nguoiTaoId: hlvId,
    })
    .execute();
  const packId = await one('eduGoiHoc', ['hocVienId', ids.hocVienA]);
  await q
    .insertInto('eduThanhToan')
    .values({
      goiHocId: packId,
      hocVienId: ids.hocVienA,
      coSoId: ids.coSoA,
      soTien: 600000,
      hinhThuc: 'tien_mat',
      ngay: '2026-11-01',
      thang: '2026-11',
      nguoiGhiNhanId: hlvId,
    })
    .execute();
  const paymentId = await one('eduThanhToan', ['hocVienId', ids.hocVienA]);
  await q
    .insertInto('eduThanhToanDoiNgay')
    .values({
      thanhToanId: paymentId,
      hocVienId: ids.hocVienA,
      ngayCu: '2026-11-03',
      ngayMoi: '2026-11-01',
      nguoiThucHienId: hlvId,
      luc: new Date('2026-11-04T10:00:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduSoDuNhatKy')
    .values({
      hocVienId: ids.hocVienA,
      thayDoi: -1,
      soDuSau: 11,
      lyDo: 'diem_danh',
      diemDanhId: markId,
      nguoiThucHienId: hlvId,
      createdAt: new Date('2026-11-02T10:30:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduDiemDanhNhatKy')
    .values({
      diemDanhId: markId,
      buoiHocId: 1,
      hocVienId: ids.hocVienA,
      trangThaiCu: 'co_mat',
      trangThaiMoi: 'vang_co_phep',
      daLamBtvnCu: false,
      daLamBtvnMoi: false,
      nguoiSuaId: hlvId,
      luc: '2026-11-02T10:30:00.000Z',
    })
    .execute();
  await q
    .insertInto('eduNgayNghi')
    .values({
      tuNgay: '2026-11-09',
      denNgay: '2026-11-10',
      coSoId: ids.coSoA,
      lyDo: 'Nghỉ mẫu',
      trangThai: 'hieu_luc',
      nguoiTaoId: hlvId,
      taoLuc: '2026-11-02T10:30:00.000Z',
    })
    .execute();
  await q
    .insertInto('eduNhanXetThang')
    .values({
      hocVienId: ids.hocVienA,
      lopId: ids.lopA,
      hlvId,
      thang: '2026-11',
      noiDung: 'Nhận xét mẫu',
      trangThai: 'da_phat_hanh',
      phatHanhLuc: '2026-12-01T10:30:00.000Z',
      nguoiPhatHanhId: hlvId,
    })
    .execute();
  await q
    .insertInto('eduSach')
    .values({
      kyHieu: 'CT1',
      ten: 'Sách Mẫu 1',
      giaBia: 60000,
      giaBan: 50000,
      trangThai: 'dang_ban',
    })
    .execute();
  const bookId = await one('eduSach', ['kyHieu', 'CT1']);
  await q
    .insertInto('eduPhatSach')
    .values({
      hocVienId: ids.hocVienA,
      sachId: bookId,
      coSoId: ids.coSoA,
      ngay: '2026-11-02',
      uuDai: 10000,
      tienSach: 40000,
      createdAt: new Date('2026-11-02T10:00:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduNopSach')
    .values({
      hocVienId: ids.hocVienA,
      coSoId: ids.coSoA,
      ngay: '2026-11-03',
      soTien: 40000,
      createdAt: new Date('2026-11-03T10:00:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduSachHoc')
    .values({ hocVienId: ids.hocVienA, sachId: bookId, trangThai: 'dang_hoc' })
    .execute();
  await q
    .insertInto('eduLienHe')
    .values({
      hoTen: 'Phụ huynh Mẫu Y',
      soDienThoai: '0900000088',
      coSoId: ids.coSoA,
      kenh: 'Facebook',
      trangThai: 'moi',
      ngayTao: '2026-11-04',
    })
    .execute();
  // The status history of the contact above (G2).
  const contactY = await q
    .selectFrom('eduLienHe')
    .select('id')
    .where('hoTen', '=', 'Phụ huynh Mẫu Y')
    .executeTakeFirstOrThrow();
  await q
    .insertInto('eduLienHeLichSu')
    .values({
      lienHeId: Number(contactY.id),
      coSoId: ids.coSoA,
      tuTrangThai: 'moi',
      denTrangThai: 'dang_cham_soc',
      nguon: 'cham_soc',
      nguoiThucHienId: 'u1',
      ngay: '2026-11-05',
      createdAt: new Date('2026-11-05T01:00:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduHoSoGv')
    .values({
      userId: hlvId,
      tenVietTat: 'HLV Mẫu',
      viTri: 'HLV',
      tinhTrang: 'dang_lam',
      thuLaoMotBuoi: 150000,
    })
    .execute();
  // A "the parent was told" mark of the tuition notice.
  await q
    .insertInto('eduPhieuBao')
    .values({
      hocVienId: ids.hocVienA,
      goiHocId: null,
      ngay: '2026-11-05',
      soBuoiConLai: 0,
      nguoiBaoId: hlvId,
      createdAt: new Date('2026-11-05T10:00:00.000Z'),
    })
    .execute();
  // The cash book: a fund and an entry in it.
  await q
    .insertInto('eduQuy')
    .values({
      ten: 'Quỹ tiền mặt mẫu',
      loai: 'tien_mat',
      coSoId: ids.coSoA,
      soDuDau: 1000000,
      ngayBatDau: '2027-01-01',
      trangThai: 'hoat_dong',
      nguoiTaoId: hlvId,
      createdAt: new Date('2027-01-01T01:00:00.000Z'),
    })
    .execute();
  const fundId = await one('eduQuy', ['ten', 'Quỹ tiền mặt mẫu']);
  await q
    .insertInto('eduSoQuy')
    .values({
      quyId: fundId,
      coSoId: ids.coSoA,
      loai: 'thu',
      danhMuc: 'hoc_phi',
      soTien: 600000,
      ngay: '2027-01-02',
      thang: '2027-01',
      tienTo: 'PT',
      soThuTu: 1,
      soChungTu: 'PT-000001',
      trangThai: 'da_ghi',
      nguoiTaoId: hlvId,
      createdAt: new Date('2027-01-02T01:00:00.000Z'),
    })
    .execute();
  // A closed month.
  await q
    .insertInto('eduKhoaThang')
    .values({
      thang: '2027-01',
      khoaBoiId: hlvId,
      khoaLuc: new Date('2027-02-01T01:00:00.000Z'),
    })
    .execute();
  // A price of the list (the three standard ones come from a seed; this one is made up).
  await q.deleteFrom('eduBangGia').where('soBuoi', '=', 15).execute();
  await q
    .insertInto('eduBangGia')
    .values({
      soBuoi: 15,
      hocPhi: 2_250_000,
      tienSach: 0,
      giaTriQua: 0,
      giaTriSachMien: 0,
      tuNgay: '2027-03-01',
      trangThai: 'hoat_dong',
      createdAt: new Date('2027-01-02T01:00:00.000Z'),
    })
    .execute();
  // An assistant of a session (D3-01b).
  await q
    .insertInto('eduBuoiHocGiaoVien')
    .values({
      buoiHocId: await one('eduBuoiHoc', ['lopId', ids.lopA]),
      lopId: ids.lopA,
      ngay: '2026-11-02',
      userId: hlvId,
      vaiTro: 'tro_giang',
      nguon: 'lich',
      createdAt: new Date('2026-11-02T01:00:00.000Z'),
    })
    .execute();
  // An instalment of a package.
  await q
    .insertInto('eduDotThu')
    .values({
      goiHocId: await one('eduGoiHoc', ['hocVienId', ids.hocVienA]),
      thuTu: 1,
      soBuoi: 10,
      hocPhi: 1_500_000,
      tienSach: 200_000,
      trangThai: 'da_cong',
      ngayCong: '2027-01-02',
      createdAt: new Date('2027-01-02T01:00:00.000Z'),
    })
    .execute();
  // A line of the status history of a student.
  await q
    .insertInto('eduHocVienTrangThai')
    .values({
      hocVienId: ids.hocVienA,
      coSoId: ids.coSoA,
      tuTrangThai: 'dang_hoc',
      denTrangThai: 'tam_nghi',
      lyDo: 'suc_khoe',
      ghiChu: 'Nghỉ để hồi phục.',
      ngay: '2027-01-04',
      nguon: 'giao_dien',
      nguoiThucHienId: 'u1',
      createdAt: new Date('2027-01-04T01:00:00.000Z'),
    })
    .execute();
  // A complaint of the parent (D2-07), which the care interaction below is about.
  await q
    .insertInto('eduPhanAnh')
    .values({
      ma: 'PA00001',
      coSoId: ids.coSoA,
      phuHuynhId: parentId,
      hocVienId: ids.hocVienA,
      kenh: 'goi',
      noiDung: 'Lớp học bị đổi giờ.',
      mucDo: 'trung_binh',
      trangThai: 'moi',
      ngay: '2027-01-03',
      hanXuLy: new Date('2027-01-08T01:00:00.000Z'),
      nguoiGhiId: 'u1',
      createdAt: new Date('2027-01-03T01:00:00.000Z'),
    })
    .execute();
  const complaint = await q
    .selectFrom('eduPhanAnh')
    .select('id')
    .where('ma', '=', 'PA00001')
    .executeTakeFirstOrThrow();
  // A reminder rule of the administrator (D2-08).
  await q
    .insertInto('eduLuatNhac')
    .values({
      loai: 'tuyen_sinh',
      batDat: true,
      mocNgay: '1,0',
      nguoiNhan: 'edu_quan_tri',
      capNhatBoiId: 'u1',
      capNhatLuc: new Date('2027-01-03T01:00:00.000Z'),
    })
    .execute();
  // A trial lesson booked for a child (D2-02a).
  await q
    .insertInto('eduHocThu')
    .values({
      hocVienId: ids.hocVienA,
      lopId: ids.lopA,
      coSoId: ids.coSoA,
      ngay: '2027-01-04',
      gio: '17:30',
      trangThai: 'da_hen',
      nguoiTaoId: 'u1',
      createdAt: new Date('2027-01-03T01:00:00.000Z'),
    })
    .execute();
  // A marketing campaign (D2-09).
  await q
    .insertInto('eduChienDich')
    .values({
      ten: 'Chiến dịch Mẫu',
      utmCampaign: 'he-2027',
      batDau: '2027-01-01',
      trangThai: 'dang_chay',
      nguoiTaoId: 'u1',
      createdAt: new Date('2027-01-03T01:00:00.000Z'),
    })
    .execute();
  // A chess exercise in a set (D3-05a).
  await q
    .insertInto('eduBaiTapCo')
    .values({
      ten: 'Bài Mẫu',
      fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
      loiGiai: 'a1a8',
      nguon: 'hlv',
      chiaSe: false,
      trangThai: 'hoat_dong',
      nguoiTaoId: 'u1',
      createdAt: new Date('2027-01-03T01:00:00.000Z'),
      updatedAt: new Date('2027-01-03T01:00:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduBoBaiTap')
    .values({
      ten: 'Bộ Mẫu',
      chiaSe: true,
      trangThai: 'hoat_dong',
      nguoiTaoId: 'u1',
      createdAt: new Date('2027-01-03T01:00:00.000Z'),
      updatedAt: new Date('2027-01-03T01:00:00.000Z'),
    })
    .execute();
  const exercise = await q
    .selectFrom('eduBaiTapCo')
    .select('id')
    .executeTakeFirstOrThrow();
  const exerciseSet = await q
    .selectFrom('eduBoBaiTap')
    .select('id')
    .executeTakeFirstOrThrow();
  await q
    .insertInto('eduBoBaiTapMuc')
    .values({
      boBaiTapId: exerciseSet.id,
      baiTapCoId: exercise.id,
      thuTu: 1,
    })
    .execute();
  // An event with one student registered (D2-10a).
  await q
    .insertInto('eduSuKien')
    .values({
      coSoId: ids.coSoA,
      ten: 'Khai giảng Mẫu',
      loai: 'khai_giang',
      ngay: '2027-01-05',
      sucChua: 20,
      trangThai: 'mo',
      choCongKhai: false,
      nguoiTaoId: 'u1',
      createdAt: new Date('2027-01-03T01:00:00.000Z'),
    })
    .execute();
  const event = await q
    .selectFrom('eduSuKien')
    .select('id')
    .where('ten', '=', 'Khai giảng Mẫu')
    .executeTakeFirstOrThrow();
  await q
    .insertInto('eduSuKienDangKy')
    .values({
      suKienId: Number(event.id),
      coSoId: ids.coSoA,
      hocVienId: ids.hocVienA,
      soNguoi: 1,
      trangThai: 'xac_nhan',
      congKhaiTen: false,
      khoaTrung: `hv:${ids.hocVienA}`,
      nguoiTaoId: 'u1',
      createdAt: new Date('2027-01-03T01:00:00.000Z'),
    })
    .execute();
  // A homework of class A and the work of student A on its one exercise (D3-06); its links stay out of a snapshot.
  await q
    .insertInto('eduBtvn')
    .values({
      ten: 'BTVN Mẫu',
      lopId: ids.lopA,
      coSoId: ids.coSoA,
      boBaiTapId: Number(exerciseSet.id),
      baiTap: JSON.stringify([
        {
          ten: 'Bài Mẫu',
          fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
          nuocMoDau: null,
          loiGiai: ['a1a8'],
          goiY: null,
        },
      ]),
      soBai: 1,
      choXemLoiGiai: false,
      trangThai: 'mo',
      nguoiTaoId: 'u1',
      createdAt: new Date('2027-01-03T01:00:00.000Z'),
      updatedAt: new Date('2027-01-03T01:00:00.000Z'),
    })
    .execute();
  const homework = await q
    .selectFrom('eduBtvn')
    .select('id')
    .executeTakeFirstOrThrow();
  await q
    .insertInto('eduBtvnLuotLam')
    .values({
      btvnId: Number(homework.id),
      hocVienId: ids.hocVienA,
      baiSo: 0,
      trangThai: 'dung',
      buoc: 1,
      soLanSai: 1,
      soLanThu: 2,
      fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
      nuocThu: JSON.stringify([
        [0, 'a1a7', 0],
        [0, 'a1a8', 1],
      ]),
      capNhatLuc: new Date('2027-01-04T01:00:00.000Z'),
    })
    .execute();
  // A care interaction with the parent of a student.
  await q
    .insertInto('eduTuongTac')
    .values({
      coSoId: ids.coSoA,
      phuHuynhId: parentId,
      hocVienId: ids.hocVienA,
      phanAnhId: Number(complaint.id),
      kenh: 'goi',
      chieu: 'di',
      ketQua: 'lien_lac_duoc',
      loai: 'cham_soc',
      noiDung: 'Đã gọi hỏi thăm.',
      ngay: '2027-01-03',
      nguoiGhiId: 'u1',
      createdAt: new Date('2027-01-03T01:00:00.000Z'),
    })
    .execute();
  // A manual row of the work record of a coach (L5-1).
  await q
    .insertInto('eduChamCong')
    .values({
      thang: '2027-01',
      userId: hlvId,
      soBuoi: 2,
      vaiTro: 'chinh',
      donGia: 150_000,
      nguon: 'chinh_tay',
      lyDo: 'quen_cham',
      nguoiGhiId: 'u1',
      createdAt: new Date('2027-01-31T01:00:00.000Z'),
    })
    .execute();
  // A demand to pay (D1-09a).
  await q
    .insertInto('eduDeNghiThu')
    .values({
      ma: 'DN-2027-00001',
      hocVienId: ids.hocVienA,
      coSoId: ids.coSoA,
      dotThu: 1,
      tenGoi: 'Gói 20 buổi',
      soBuoiGoi: 20,
      soBuoi: 20,
      donGia: 150_000,
      giamGia: 0,
      soTien: 3_000_000,
      tienSach: 0,
      noiDungCk: 'HP HS-A DN-2027-00001',
      trangThai: 'mo',
      nguoiTaoId: 'u1',
      createdAt: new Date('2027-01-31T02:00:00.000Z'),
    })
    .execute();
  // A freeze of the sessions of a student (L4-1).
  await q
    .insertInto('eduBaoLuu')
    .values({
      hocVienId: ids.hocVienA,
      coSoId: ids.coSoA,
      ngayBatDau: '2027-02-01',
      hanCuoi: '2027-04-01',
      soBuoiDongBang: 10,
      soBuoiCho: 0,
      trangThai: 'dang_bao_luu',
      lyDo: 'suc_khoe',
      nguoiTaoId: 'u1',
      createdAt: new Date('2027-02-01T01:00:00.000Z'),
    })
    .execute();
  // A student on the waiting list (L4-3).
  await q
    .insertInto('eduChoXepLop')
    .values({
      hocVienId: ids.hocVienA,
      coSoId: ids.coSoA,
      nguon: 'nhap_tay',
      ngayVaoCho: '2027-02-02',
      trangThai: 'cho',
      nguoiTaoId: 'u1',
      createdAt: new Date('2027-02-02T01:00:00.000Z'),
    })
    .execute();
  // A level-up certificate (D4-06).
  await q
    .insertInto('eduChungNhan')
    .values({
      ma: 'ABCDEFGH23',
      lenCapId: 1,
      hocVienId: ids.hocVienA,
      coSoId: ids.coSoA,
      tuLevelKey: 'tot',
      denLevelKey: 'ma',
      ngayLenCap: '2027-02-01',
      ngayCap: '2027-02-02',
      nguoiCapId: hlvId,
      trangThai: 'hieu_luc',
      createdAt: new Date('2027-02-02T01:00:00.000Z'),
    })
    .execute();
  // A renewal request of a parent (D4-05).
  await q
    .insertInto('eduYeuCauGiaHan')
    .values({
      coSoId: ids.coSoA,
      hocVienId: ids.hocVienA,
      phuHuynhId: parentId,
      trangThai: 'moi',
      khoaMo: `hv:${ids.hocVienA}`,
      createdAt: new Date('2027-02-02T01:00:00.000Z'),
    })
    .execute();
  // A make-up student booked into a lesson (V-05).
  await q
    .insertInto('eduDangKyBuoi')
    .values({
      hocVienId: ids.hocVienA,
      lopId: ids.lopA,
      ngay: '2027-02-05',
      gioBatDau: '17:30',
      loai: 'hoc_bu',
      nguoiTaoId: 'u1',
      createdAt: new Date('2027-02-02T01:00:00.000Z'),
    })
    .execute();
  // A second weekly lesson (V-06).
  await q
    .insertInto('eduCaThem')
    .values({
      hocVienId: ids.hocVienA,
      lopId: ids.lopA,
      lopLichId: 1,
      tuNgay: '2027-02-05',
      nguoiGhiId: 'u1',
      createdAt: new Date('2027-02-02T01:00:00.000Z'),
    })
    .execute();
  // Reward points (V-26).
  await q
    .insertInto('eduSoDiem')
    .values({
      hocVienId: ids.hocVienA,
      coSoId: ids.coSoA,
      diem: 1,
      loai: 'co_mat',
      nguoiTaoId: 'u1',
      createdAt: new Date('2027-02-02T01:00:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduMucDiem')
    .values({
      loai: 'su_kien',
      diem: 5,
      nguoiSuaId: 'u1',
      updatedAt: new Date('2027-02-02T01:00:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduQua')
    .values({
      coSoId: ids.coSoA,
      ten: 'Bút mẫu',
      diem: 5,
      soCon: 1,
      dangDung: true,
      nguoiSuaId: 'u1',
      updatedAt: new Date('2027-02-02T01:00:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduDoiQua')
    .values({
      hocVienId: ids.hocVienA,
      coSoId: ids.coSoA,
      quaId: 1,
      tenQua: 'Bút mẫu',
      diem: 5,
      soDiemId: 1,
      nguoiTaoId: 'u1',
      createdAt: new Date('2027-02-02T01:00:00.000Z'),
    })
    .execute();
  // A closed pay period, the bonus table and a payout (L5-2).
  await q
    .insertInto('eduKyLuong')
    .values({
      thang: '2027-01',
      tongTien: 300_000,
      khoaBoiId: 'u1',
      khoaLuc: new Date('2027-02-01T01:00:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduBacThuong')
    .values({
      tuThang: '2027-01',
      tuHocVien: 6,
      tienMotBuoi: 20_000,
      nguoiGhiId: 'u1',
      createdAt: new Date('2027-01-01T01:00:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduKhoanLuong')
    .values({
      thang: '2027-01',
      userId: hlvId,
      loai: 'trong_tai',
      soTien: 100_000,
      nguoiGhiId: 'u1',
      createdAt: new Date('2027-01-20T01:00:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduUngLuong')
    .values({
      userId: hlvId,
      soTien: 100_000,
      quyId: 1,
      soQuyId: 1,
      ngay: '2027-01-15',
      nguoiChiId: 'u1',
      createdAt: new Date('2027-01-15T01:00:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduTruUng')
    .values({
      ungLuongId: 1,
      chiLuongId: 1,
      soTien: 100_000,
      createdAt: new Date('2027-02-02T01:00:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduTonSach')
    .values({
      sachId: 1,
      coSoId: ids.coSoA,
      loai: 'nhap',
      soLuong: 5,
      ngay: '2027-01-10',
      nguoiGhiId: 'u1',
      createdAt: new Date('2027-01-10T01:00:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduDemQuy')
    .values({
      quyId: 1,
      ngay: '2027-01-18',
      soDem: 450_000,
      soSo: 500_000,
      lech: -50_000,
      lyDo: 'Thối nhầm',
      nguoiDemId: 'u1',
      createdAt: new Date('2027-01-18T01:00:00.000Z'),
    })
    .execute();
  await q
    .insertInto('eduChiLuong')
    .values({
      kyLuongId: 1,
      userId: hlvId,
      soTien: 300_000,
      quyId: 1,
      soQuyId: 1,
      ngay: '2027-02-02',
      nguoiChiId: 'u1',
      createdAt: new Date('2027-02-02T01:00:00.000Z'),
    })
    .execute();
  // A merged parent (D2-05): the tombstone points at the parent kept through a plain column, and the ledger row.
  await q
    .insertInto('eduPhuHuynh')
    .values({
      ma: 'PH-GOP',
      hoTen: 'Phụ huynh Mẫu X',
      soDienThoai: '0900000077',
      gopVaoId: parentId,
      gopLuc: new Date('2027-02-03T01:00:00.000Z'),
    })
    .execute();
  const tombstoneId = await one('eduPhuHuynh', ['ma', 'PH-GOP']);
  await q
    .insertInto('eduGopTrung')
    .values({
      loai: 'gop',
      phuHuynhGiuId: parentId,
      phuHuynhBoId: tombstoneId,
      khoa: `gop:${tombstoneId}`,
      anhChup: '{}',
      nguoiThucHienId: 'u1',
      createdAt: new Date('2027-02-03T01:00:00.000Z'),
    })
    .execute();
  // A task of the to-do list (E-01).
  await q
    .insertInto('eduViec')
    .values({
      noiDung: 'Nhắc gửi bảng thù lao',
      coSoId: ids.coSoA,
      nguoiTaoId: 'u1',
      nguoiDuocGiaoId: hlvId,
      trangThai: 'mo',
      ngayTao: '2027-02-03',
      createdAt: new Date('2027-02-03T01:00:00.000Z'),
    })
    .execute();
  // Pay rates from a day (E-05): the first one built from the profile (no writer) and a later one.
  await q
    .insertInto('eduThuLaoMoc')
    .values([
      {
        userId: hlvId,
        vaiTro: 'chinh',
        ngayApDung: '2027-01-01',
        soTien: 150_000,
        nguoiGhiId: null,
        ghiLuc: new Date('2027-01-01T01:00:00.000Z'),
      },
      {
        userId: hlvId,
        vaiTro: 'chinh',
        ngayApDung: '2027-02-16',
        soTien: 180_000,
        nguoiGhiId: 'u1',
        ghiLuc: new Date('2027-02-03T01:00:00.000Z'),
      },
    ])
    .execute();
  // A dated change of a class's main coach (E-07).
  await q
    .insertInto('eduLopMoc')
    .values({
      lopId: ids.lopA,
      loai: 'hlv',
      ngayApDung: '2027-02-10',
      hlvTruoc: hlvId,
      hlvSau: null,
      trangThai: 'hieu_luc',
      nguoiTaoId: 'u1',
      createdAt: new Date('2027-02-03T01:00:00.000Z'),
    })
    .execute();
  // The bank account a coach is paid into (E-09): made-up numbers.
  await q
    .insertInto('eduTaiKhoanGv')
    .values({
      userId: hlvId,
      maNganHang: '970436',
      soTaiKhoan: '0001112223',
      tenChuTaiKhoan: 'HLV MAU',
      nguoiGhiId: 'u1',
      ghiLuc: new Date('2027-02-03T01:00:00.000Z'),
    })
    .execute();
  // The rate of a class and of a session (E-06): a class rate and its end, and one session paid apart.
  await q
    .insertInto('eduThuLaoLop')
    .values([
      {
        userId: hlvId,
        lopId: ids.lopA,
        vaiTro: 'chinh',
        ngayApDung: '2027-02-01',
        soTien: 250_000,
        nguoiGhiId: 'u1',
        ghiLuc: new Date('2027-02-03T01:00:00.000Z'),
      },
      {
        userId: hlvId,
        lopId: ids.lopA,
        vaiTro: 'chinh',
        ngayApDung: '2027-03-01',
        soTien: null,
        nguoiGhiId: 'u1',
        ghiLuc: new Date('2027-02-03T01:00:00.000Z'),
      },
    ])
    .execute();
  await q
    .insertInto('eduThuLaoBuoi')
    .values({
      userId: hlvId,
      buoiHocId: await one('eduBuoiHoc', ['lopId', ids.lopA]),
      vaiTro: 'chinh',
      soTien: 0,
      lyDo: 'Buổi dạy thử miễn phí',
      nguoiGhiId: 'u1',
      ghiLuc: new Date('2027-02-03T01:00:00.000Z'),
    })
    .execute();
}

test('a snapshot holds all 81 tables and restoring it brings every one of them back', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, ids } = await setup(testApp, connection);
  await everyTable(connection, ids, hlvA.id);

  const before = (await (await post(admin, BACKUP, {})).json()) as Snapshot;
  expect(before.data.phienBan).toBe('2.49');
  expect(before.data.tongSoBang).toBe(81);
  for (const table of Object.keys(before.data.duLieu)) {
    expect(
      before.data.duLieu[table]?.length,
      `${table} has a row in the snapshot`,
    ).toBeGreaterThan(0);
  }

  // Empty the database table by table, children first.
  for (const table of [...Object.keys(before.data.duLieu)].reverse()) {
    await connection.query.deleteFrom(table).allowAllRows().execute();
  }

  const check = (await (
    await post(admin, RESTORE, {
      xacNhan: 'XAC_NHAN_KHOI_PHUC',
      phienBan: before.data.phienBan,
      data: before.data.duLieu,
      chiKiemTra: true,
    })
  ).json()) as { data: { moi: number; trung: number; chiKiemTra: boolean } };
  // A check writes nothing.
  expect(check.data).toMatchObject({
    chiKiemTra: true,
    moi: before.data.soBanGhi,
    trung: 0,
  });
  expect(
    await connection.query.selectFrom('eduHocVien').select('id').execute(),
  ).toHaveLength(0);

  const restored = (await (
    await post(admin, RESTORE, {
      xacNhan: 'XAC_NHAN_KHOI_PHUC',
      phienBan: before.data.phienBan,
      data: before.data.duLieu,
    })
  ).json()) as {
    data: { tongKhoiPhuc: number; boQua: number; dayTuTangDaDat: boolean };
  };
  expect(restored.data).toMatchObject({
    tongKhoiPhuc: before.data.soBanGhi,
    boQua: 0,
    dayTuTangDaDat: true,
  });
  const after = (await (await post(admin, BACKUP, {})).json()) as Snapshot;
  expect(after.data.duLieu).toEqual(before.data.duLieu);

  // A second restore of the same file adds nothing.
  const twice = (await (
    await post(admin, RESTORE, {
      xacNhan: 'XAC_NHAN_KHOI_PHUC',
      data: before.data.duLieu,
    })
  ).json()) as { data: { tongKhoiPhuc: number; boQua: number } };
  expect(twice.data).toMatchObject({
    tongKhoiPhuc: 0,
    boQua: before.data.soBanGhi,
  });

  // The ids of new rows go on after the restored ones (on PostgreSQL the sequences were moved).
  const maxBefore = Math.max(
    ...before.data.duLieu.eduPhuHuynh.map((row) => Number(row.id)),
  );
  await connection.query
    .insertInto('eduPhuHuynh')
    .values({
      ma: 'PH-MOI',
      hoTen: 'Phụ huynh Mẫu Mới',
      soDienThoai: '0900000099',
    })
    .execute();
  const created = await connection.query
    .selectFrom('eduPhuHuynh')
    .select('id')
    .where('ma', '=', 'PH-MOI')
    .executeTakeFirstOrThrow();
  expect(Number(created.id)).toBeGreaterThan(maxBefore);
  expect(
    await connection.query
      .selectFrom('eduXuatDuLieuNhatKy')
      .select('loai')
      .where('loai', '=', 'khoi_phuc_json')
      .execute(),
  ).toHaveLength(2);
});

test('a snapshot that is not valid is refused before anything is written', async ({
  testApp,
  connection,
}) => {
  const { admin } = await setup(testApp, connection);
  await connection.query.deleteFrom('eduSach').allowAllRows().execute();
  const book = {
    id: 910_001,
    kyHieu: 'SACH-LOI',
    ten: 'Sách Mẫu Lỗi',
    giaBia: 1,
    giaBan: 1,
    trangThai: 'dang_ban',
  };
  const send = (data: unknown, extra: Record<string, unknown> = {}) =>
    post(admin, RESTORE, { xacNhan: 'XAC_NHAN_KHOI_PHUC', data, ...extra });
  const count = async () =>
    (await connection.query.selectFrom('eduSach').select('id').execute())
      .length;

  // An unknown column, a missing id, an id twice, and a file from a version this application cannot read.
  expect((await send({ eduSach: [{ ...book, cotLa: 1 }] })).status).toBe(400);
  expect(
    (
      await send({
        eduSach: [
          {
            kyHieu: 'X',
            ten: 'X',
            giaBia: 1,
            giaBan: 1,
            trangThai: 'dang_ban',
          },
        ],
      })
    ).status,
  ).toBe(400);
  expect(
    (await send({ eduSach: [book, { ...book, kyHieu: 'SACH-LOI-2' }] })).status,
  ).toBe(400);
  expect((await send({ eduSach: [book] }, { phienBan: '9.9' })).status).toBe(
    400,
  );
  expect(await count()).toBe(0);
});

test('a restore that cannot be completed writes nothing at all', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  await connection.query.deleteFrom('eduSach').allowAllRows().execute();
  // A valid book first, then a class that points at a branch that does not exist: the whole restore is refused.
  const response = await post(admin, RESTORE, {
    xacNhan: 'XAC_NHAN_KHOI_PHUC',
    data: {
      eduLop: [
        {
          id: 920_001,
          ma: 'L-MA-COI',
          ten: 'Lớp Mẫu Mồ Côi',
          coSoId: 999_999,
          levelKey: 'tot',
          levelOrder: 1,
          trangThai: 'dang_mo',
        },
      ],
      eduSach: [
        {
          id: 920_002,
          kyHieu: 'SACH-KO',
          ten: 'Sách Mẫu',
          giaBia: 1,
          giaBan: 1,
          trangThai: 'dang_ban',
        },
      ],
    },
  });
  expect(response.status).toBe(400);
  expect(await response.text()).toContain('EDU_BACKUP_RESTORE_FAILED');
  expect(
    await connection.query.selectFrom('eduSach').select('id').execute(),
  ).toHaveLength(0);
  expect(
    await connection.query
      .selectFrom('eduLop')
      .select('id')
      .where('ma', '=', 'L-MA-COI')
      .execute(),
  ).toHaveLength(0);
  expect(ids.coSoA).toBeGreaterThan(0);
});

test('after a restore with high ids, the next row gets a higher id (the sequences move on PostgreSQL)', async ({
  testApp,
  connection,
}) => {
  const { admin } = await setup(testApp, connection);
  await connection.query.deleteFrom('eduSach').allowAllRows().execute();
  const response = await post(admin, RESTORE, {
    xacNhan: 'XAC_NHAN_KHOI_PHUC',
    data: {
      eduSach: [
        {
          id: 5000,
          kyHieu: 'SACH-ID-CAO',
          ten: 'Sách Mẫu Id Cao',
          giaBia: 1,
          giaBan: 1,
          trangThai: 'dang_ban',
        },
      ],
    },
  });
  expect(response.status).toBe(200);
  expect(
    ((await response.json()) as { data: { dayTuTangDaDat: boolean } }).data
      .dayTuTangDaDat,
  ).toBe(true);
  await connection.query
    .insertInto('eduSach')
    .values({
      kyHieu: 'SACH-MOI',
      ten: 'Sách Mẫu Mới',
      giaBia: 1,
      giaBan: 1,
      trangThai: 'dang_ban',
    })
    .execute();
  const created = await connection.query
    .selectFrom('eduSach')
    .select('id')
    .where('kyHieu', '=', 'SACH-MOI')
    .executeTakeFirstOrThrow();
  expect(Number(created.id)).toBeGreaterThan(5000);
  await connection.query.deleteFrom('eduSach').allowAllRows().execute();
});
