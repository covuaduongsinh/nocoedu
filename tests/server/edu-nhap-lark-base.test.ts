import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

const PREVIEW = '/diemDanh/nhapLarkBase/xemTruoc';
const CONFIRM = '/diemDanh/nhapLarkBase/xacNhan';

async function setup(testApp: any, connection: any) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'hlv-lb-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'hlv-lb-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'ql-lb-a',
    'edu_quan_ly_co_so',
  );
  const accountant = await userWithRole(testApp, admin, 'kt-lb', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });

  // Attach Lark externalIds to seeded classes and students + give students initial balance = 5.
  await connection.query
    .updateTable('eduLop')
    .set({ externalId: 'recLopA' })
    .where('id', '=', ids.lopA)
    .execute();
  await connection.query
    .updateTable('eduLop')
    .set({ externalId: 'recLopB' })
    .where('id', '=', ids.lopB)
    .execute();
  await connection.query
    .updateTable('eduHocVien')
    .set({ externalId: 'recHvA', externalCode: 'HV001', soBuoiConLai: 5 })
    .where('id', '=', ids.hocVienA)
    .execute();
  await connection.query
    .updateTable('eduHocVien')
    .set({ externalId: 'recHvB', externalCode: 'HV002', soBuoiConLai: 3 })
    .where('id', '=', ids.hocVienB)
    .execute();

  return { admin, hlvA, managerA, accountant, ids };
}

const body = async (res: Response) =>
  (await res.json()) as { data?: any; error?: any };

function sampleRow(overrides: Record<string, unknown> = {}) {
  return {
    recordId: 'recAtt01',
    ngay: '2026-12-10',
    lopRecId: 'recLopA',
    lopTen: 'Lop A',
    hocVienRecId: 'recHvA',
    hocVienMa: 'HV001',
    hocVienTen: 'Học viên Mẫu A',
    coMatRaw: 1,
    lamBtvnRaw: 1,
    yThucRaw: 9,
    nhanXet: 'Tập trung tốt',
    keHoachDay: 'Khai cuộc',
    kienThucMoi: 'Đòn ghim',
    giaoBtvn: 'Bài 1-5',
    keHoachBuoiSau: 'Đòn xiên',
    ...overrides,
  };
}

test('returns 401 without session and 403 for coach and accountant', async ({
  testApp,
  connection,
  request,
}) => {
  const { hlvA, accountant } = await setup(testApp, connection);
  const payload = {
    baseTen: 'CLB Mẫu',
    bangTen: '2026 Nhận xét mỗi buổi',
    dong: [sampleRow()],
    selectedRecordIds: ['recAtt01'],
  };

  for (const path of [PREVIEW, CONFIRM]) {
    const anon = await request(path, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
      },
      body: JSON.stringify(payload),
    });
    expect(anon.status).toBe(401);

    for (const user of [hlvA, accountant]) {
      const denied = await post(user.session, path, payload);
      expect(denied.status).toBe(403);
    }
  }
});

test('scopes branch manager strictly to assigned branches without leaking other branches', async ({
  testApp,
  connection,
}) => {
  const { managerA } = await setup(testApp, connection);

  const res = await post(managerA.session, PREVIEW, {
    baseTen: 'CLB Mẫu',
    bangTen: '2026 Nhận xét mỗi buổi',
    dong: [
      sampleRow({
        recordId: 'recA',
        lopRecId: 'recLopA',
        hocVienRecId: 'recHvA',
      }),
      sampleRow({
        recordId: 'recB',
        lopRecId: 'recLopB',
        lopTen: 'Lop B',
        hocVienRecId: 'recHvB',
        hocVienMa: 'HV002',
        hocVienTen: 'Học viên Mẫu B',
      }),
    ],
  });
  expect(res.status).toBe(200);
  const { data } = await body(res);
  expect(data.tongKet).toMatchObject({
    tongDong: 2,
    moi: 1,
    loi: 1,
    buoiMoi: 1,
    soHocVienDoiSoDu: 1,
  });

  const rowA = data.cacDong.find((r: any) => r.recordId === 'recA');
  const rowB = data.cacDong.find((r: any) => r.recordId === 'recB');
  expect(rowA.phanLoai).toBe('moi');
  expect(rowB.phanLoai).toBe('loi');
  expect(rowB.maLoi).toBe('UNKNOWN_CLASS');
  expect(rowB.lopId).toBeNull();
});

test('preview writes nothing; commit writes selected rows atomically with balance, content, and PII-free log', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);

  const rows = [
    sampleRow({ recordId: 'recAtt1', ngay: '2026-12-10' }),
    sampleRow({
      recordId: 'recAtt2',
      ngay: '2026-12-12',
      lopRecId: 'recLopB',
      hocVienRecId: 'recHvB',
      coMatRaw: 1,
    }),
    // Error rows: invalid date + invalid status + duplicate in file
    sampleRow({ recordId: 'recBadDate', ngay: '31/02/2026' }),
    sampleRow({
      recordId: 'recBadStatus',
      ngay: '2026-12-14',
      coMatRaw: 'abc',
    }),
    sampleRow({ recordId: 'recDup', ngay: '2026-12-10' }),
  ];

  // 1. Preview writes nothing
  const prevRes = await post(admin, PREVIEW, {
    baseTen: 'CLB Mẫu',
    bangTen: '2026 Nhận xét mỗi buổi',
    dong: rows,
  });
  expect(prevRes.status).toBe(200);
  const prevData = (await body(prevRes)).data;
  expect(prevData.tongKet).toMatchObject({
    tongDong: 5,
    moi: 2,
    capNhat: 0,
    boQua: 0,
    loi: 3,
    buoiMoi: 2,
    soHocVienDoiSoDu: 2,
  });
  expect(prevData.tacDongSoDu).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        hocVienId: ids.hocVienA,
        soBuoiTruoc: 5,
        thayDoi: -1,
        soBuoiSau: 4,
      }),
      expect.objectContaining({
        hocVienId: ids.hocVienB,
        soBuoiTruoc: 3,
        thayDoi: -1,
        soBuoiSau: 2,
        canhBao: 'sap_het',
      }),
    ]),
  );

  // Confirm DB untouched after preview
  expect(
    await connection.query.selectFrom('eduBuoiHoc').select('id').execute(),
  ).toHaveLength(0);
  expect(
    await connection.query.selectFrom('eduDiemDanh').select('id').execute(),
  ).toHaveLength(0);

  // 2. Commit ONLY recAtt1 (deselecting recAtt2)
  const commitRes = await post(admin, CONFIRM, {
    baseTen: 'CLB Mẫu',
    bangTen: '2026 Nhận xét mỗi buổi',
    dong: rows,
    selectedRecordIds: ['recAtt1'],
  });
  expect(commitRes.status).toBe(200);
  const commitData = (await body(commitRes)).data;
  expect(commitData).toMatchObject({
    buoiDaTao: 1,
    diemDanhMoi: 1,
    diemDanhCapNhat: 0,
    hocVienDoiSoDu: 1,
    tuNgay: '2026-12-10',
    denNgay: '2026-12-10',
  });

  // Verify DB state: student A deducted to 4, student B untouched at 3
  const stuA = await connection.query
    .selectFrom('eduHocVien')
    .select(['soBuoiConLai'])
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  const stuB = await connection.query
    .selectFrom('eduHocVien')
    .select(['soBuoiConLai'])
    .where('id', '=', ids.hocVienB)
    .executeTakeFirstOrThrow();
  expect(Number(stuA.soBuoiConLai)).toBe(4);
  expect(Number(stuB.soBuoiConLai)).toBe(3);

  // Verify session content + attendance externalId + yThucDiem
  const session = await connection.query
    .selectFrom('eduBuoiHoc')
    .selectAll()
    .where('lopId', '=', ids.lopA)
    .where('ngay', '=', '2026-12-10')
    .executeTakeFirstOrThrow();
  expect(session.trangThai).toBe('da_diem_danh');
  expect(session.keHoachDay).toBe('Khai cuộc');
  expect(session.kienThucMoi).toBe('Đòn ghim');
  expect(session.giaoBtvn).toBe('Bài 1-5');
  expect(session.keHoachBuoiSau).toBe('Đòn xiên');

  const att = await connection.query
    .selectFrom('eduDiemDanh')
    .selectAll()
    .where('buoiHocId', '=', Number(session.id))
    .where('hocVienId', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(att.externalId).toBe('recAtt1');
  expect(Number(att.yThucDiem)).toBe(9);
  expect(att.nhanXet).toBe('Tập trung tốt');

  // Verify audit log contains counts only (no student names)
  const logs = await connection.query
    .selectFrom('eduNhapLarkNhatKy')
    .selectAll()
    .execute();
  expect(logs).toHaveLength(1);
  const serializedLog = JSON.stringify(logs[0]);
  expect(serializedLog).toContain('lark_base_diem_danh');
  expect(serializedLog).not.toContain('Học viên Mẫu');
});

test('protects manual coach attendance and updates Lark-imported rows only when enabled', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);

  // First import recAtt1 from Lark (co_mat -> balance 5 -> 4)
  const firstCommit = await post(admin, CONFIRM, {
    baseTen: 'CLB Mẫu',
    bangTen: '2026 Nhận xét mỗi buổi',
    dong: [sampleRow({ recordId: 'recAtt1', ngay: '2026-12-10', coMatRaw: 1 })],
    selectedRecordIds: ['recAtt1'],
  });
  expect(firstCommit.status).toBe(200);

  // Create a manual coach attendance row for student B on 2026-12-11 (externalId = null)
  await connection.query
    .insertInto('eduBuoiHoc')
    .values({
      lopId: ids.lopB,
      ngay: '2026-12-11',
      gioBatDau: '18:00',
      gioKetThuc: '19:30',
      loai: 'thuong',
      trangThai: 'da_diem_danh',
    })
    .execute();
  const insertedSession = await connection.query
    .selectFrom('eduBuoiHoc')
    .select('id')
    .where('lopId', '=', ids.lopB)
    .where('ngay', '=', '2026-12-11')
    .executeTakeFirstOrThrow();
  await connection.query
    .insertInto('eduDiemDanh')
    .values({
      buoiHocId: Number(insertedSession.id),
      hocVienId: ids.hocVienB,
      trangThai: 'co_mat',
      daLamBtvn: true,
      nhanXet: 'HLV chấm trực tiếp',
      soBuoiDaTru: 1,
      externalId: null,
    })
    .execute();

  // Modified Lark row for student A (changed to excused absence + new score/note) + row overlapping manual B
  const secondRows = [
    sampleRow({
      recordId: 'recAtt1',
      ngay: '2026-12-10',
      coMatRaw: 0, // vang_co_phep (refunds 1 session -> 4 -> 5)
      yThucRaw: 10,
      nhanXet: 'Phụ huynh xin nghỉ',
    }),
    sampleRow({
      recordId: 'recManualOverlap',
      ngay: '2026-12-11',
      lopRecId: 'recLopB',
      hocVienRecId: 'recHvB',
      coMatRaw: 0,
      nhanXet: 'Không được ghi đè',
    }),
  ];

  // Mode OFF (default): skips BOTH
  const skipPreview = await post(admin, PREVIEW, {
    baseTen: 'CLB Mẫu',
    bangTen: '2026 Nhận xét mỗi buổi',
    capNhatDongLark: false,
    dong: secondRows,
  });
  const skipData = (await body(skipPreview)).data;
  expect(skipData.tongKet).toMatchObject({ moi: 0, capNhat: 0, boQua: 2 });
  expect(
    skipData.cacDong.find((r: any) => r.recordId === 'recAtt1').lyDoBoQua,
  ).toBe('EXISTING_LARK_SKIPPED');
  expect(
    skipData.cacDong.find((r: any) => r.recordId === 'recManualOverlap')
      .lyDoBoQua,
  ).toBe('MANUAL_ATTENDANCE_PROTECTED');

  // Mode ON: updates recAtt1 with diff, STILL protects manual B!
  const updPreview = await post(admin, PREVIEW, {
    baseTen: 'CLB Mẫu',
    bangTen: '2026 Nhận xét mỗi buổi',
    capNhatDongLark: true,
    dong: secondRows,
  });
  const updData = (await body(updPreview)).data;
  expect(updData.tongKet).toMatchObject({ moi: 0, capNhat: 1, boQua: 1 });
  const diffRow = updData.cacDong.find((r: any) => r.recordId === 'recAtt1');
  expect(diffRow.phanLoai).toBe('cap_nhat');
  expect(diffRow.thayDoiSoBuoi).toBe(1); // refund 1 session
  expect(diffRow.khacBiet).toEqual(
    expect.arrayContaining([
      { truong: 'trangThai', truoc: 'co_mat', sau: 'vang_khong_phep' },
      { truong: 'yThucDiem', truoc: '9', sau: '10' },
      {
        truong: 'nhanXet',
        truoc: 'Tập trung tốt',
        sau: 'Phụ huynh xin nghỉ',
      },
    ]),
  );

  // Commit update (even if client sends both recordIds, server strictly skips manual B)
  const updCommit = await post(admin, CONFIRM, {
    baseTen: 'CLB Mẫu',
    bangTen: '2026 Nhận xét mỗi buổi',
    capNhatDongLark: true,
    dong: secondRows,
    selectedRecordIds: ['recAtt1', 'recManualOverlap'],
  });
  expect(updCommit.status).toBe(200);
  expect((await body(updCommit)).data).toMatchObject({
    diemDanhMoi: 0,
    diemDanhCapNhat: 1,
    hocVienDoiSoDu: 1,
  });

  // Student A balance refunded back to 5
  const stuA = await connection.query
    .selectFrom('eduHocVien')
    .select(['soBuoiConLai'])
    .where('id', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(Number(stuA.soBuoiConLai)).toBe(5);

  // Manual row for student B completely untouched!
  const manualAtt = await connection.query
    .selectFrom('eduDiemDanh')
    .selectAll()
    .where('buoiHocId', '=', Number(insertedSession.id))
    .where('hocVienId', '=', ids.hocVienB)
    .executeTakeFirstOrThrow();
  expect(manualAtt.trangThai).toBe('co_mat');
  expect(manualAtt.nhanXet).toBe('HLV chấm trực tiếp');
  expect(manualAtt.externalId).toBeNull();
});

test('commits cleanly when class id differs from branch id and flags holidays/future dates in preview', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);

  // Add a 3rd class inside coSoA so its lopId > max(eduCoSo.id) — catches passing lopId instead of coSoId to lockSessionRule.
  await connection.query
    .insertInto('eduLop')
    .values({
      ma: 'L-EXTRA',
      ten: 'Lop Extra',
      coSoId: ids.coSoA,
      levelKey: 'tot',
      levelOrder: 1,
      trangThai: 'dang_hoc',
      externalId: 'recLopExtra',
    })
    .execute();

  // Add an active holiday on 2026-12-08 for coSoA
  await connection.query
    .insertInto('eduNgayNghi')
    .values({
      coSoId: ids.coSoA,
      tuNgay: '2026-12-08',
      denNgay: '2026-12-08',
      lyDo: 'Nghỉ lễ mẫu',
      trangThai: 'hieu_luc',
      nguoiTaoId: admin.user.id,
      taoLuc: '2026-12-01T00:00:00Z',
    })
    .execute();

  const rows = [
    sampleRow({
      recordId: 'recExtraOk',
      ngay: '2026-12-09',
      lopRecId: 'recLopExtra',
      lopTen: 'Lop Extra',
    }),
    sampleRow({
      recordId: 'recHoliday',
      ngay: '2026-12-08',
      lopRecId: 'recLopExtra',
      lopTen: 'Lop Extra',
    }),
    sampleRow({
      recordId: 'recFuture',
      ngay: '2099-01-01',
      lopRecId: 'recLopExtra',
      lopTen: 'Lop Extra',
    }),
  ];

  const prevRes = await post(admin, PREVIEW, {
    baseTen: 'CLB Mẫu',
    bangTen: '2026 Nhận xét mỗi buổi',
    dong: rows,
  });
  expect(prevRes.status).toBe(200);
  const prevData = (await body(prevRes)).data;
  expect(prevData.tongKet).toMatchObject({ moi: 1, loi: 2 });
  expect(
    prevData.cacDong.find((r: any) => r.recordId === 'recHoliday').maLoi,
  ).toBe('SESSION_ON_HOLIDAY');
  expect(
    prevData.cacDong.find((r: any) => r.recordId === 'recFuture').maLoi,
  ).toBe('SESSION_IN_FUTURE');

  const commitRes = await post(admin, CONFIRM, {
    baseTen: 'CLB Mẫu',
    bangTen: '2026 Nhận xét mỗi buổi',
    dong: rows,
    selectedRecordIds: ['recExtraOk'],
  });
  expect(commitRes.status).toBe(200);
  expect((await body(commitRes)).data).toMatchObject({
    buoiDaTao: 1,
    diemDanhMoi: 1,
    hocVienDoiSoDu: 1,
  });
});

test('repairs a comment that an earlier import filled from the Ghi chú column', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);

  // Earlier (buggy) import: the private note landed in the teacher's comment.
  const wrong = sampleRow({
    recordId: 'recWrongNote',
    ngay: '2026-12-10',
    nhanXet: 'ghi chú riêng của phòng đào tạo',
  });
  const first = await post(admin, CONFIRM, {
    baseTen: 'CLB Mẫu',
    bangTen: '2026 Nhận xét mỗi buổi',
    dong: [wrong],
    selectedRecordIds: ['recWrongNote'],
  });
  expect(first.status).toBe(200);

  // Fixed reader: the comment column is empty, the note travels apart.
  const fixed = sampleRow({
    recordId: 'recWrongNote',
    ngay: '2026-12-10',
    nhanXet: null,
    ghiChu: 'ghi chú riêng của phòng đào tạo',
  });
  const preview = await post(admin, PREVIEW, {
    baseTen: 'CLB Mẫu',
    bangTen: '2026 Nhận xét mỗi buổi',
    capNhatDongLark: true,
    dong: [fixed],
  });
  const row = (await body(preview)).data.cacDong[0];
  expect(row.phanLoai).toBe('cap_nhat');
  expect(row.khacBiet).toEqual([
    { truong: 'nhanXet', truoc: 'ghi chú riêng của phòng đào tạo', sau: null },
  ]);

  const commit = await post(admin, CONFIRM, {
    baseTen: 'CLB Mẫu',
    bangTen: '2026 Nhận xét mỗi buổi',
    capNhatDongLark: true,
    dong: [fixed],
    selectedRecordIds: ['recWrongNote'],
  });
  expect(commit.status).toBe(200);
  const stored = await connection.query
    .selectFrom('eduDiemDanh')
    .select(['nhanXet'])
    .where('hocVienId', '=', ids.hocVienA)
    .executeTakeFirstOrThrow();
  expect(stored.nhanXet).toBeNull();
});
