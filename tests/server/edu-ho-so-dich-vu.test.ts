import { expect } from 'vitest';

import {
  buildStudentFile,
  type StudentFileTable,
} from '../../server/edu/ho-so.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

/**
 * D4-03a: the student file is built by a service shared with the future parent portal. The snapshot was written by the
 * code of the route before the service was taken out of it, so it fails when the answer of `/hocVien/hoSo360` changes
 * in any value or in the order of its keys.
 */
const HO_SO = '/hocVien/hoSo360';

type Q = Parameters<typeof seedSchool>[0];

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Q,
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'dv-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'dv-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'dv-ql-a',
    'edu_quan_ly_co_so',
  );
  const keToan = await userWithRole(testApp, admin, 'dv-kt', 'edu_ke_toan');
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  await connection.query.deleteFrom('eduSach').allowAllRows().execute();
  await fixture(connection, ids, managerA.id);
  return { admin, hlvA, managerA, keToan, ids };
}

/** One student with something in every part of the file. */
async function fixture(
  connection: Q,
  ids: Awaited<ReturnType<typeof seedSchool>>,
  markerId: string,
) {
  const q = connection.query;
  const hocVienId = ids.hocVienA;
  const lastId = async (table: string): Promise<number> => {
    const row = await q
      .selectFrom(table)
      .select('id')
      .orderBy('id', 'desc')
      .limit(1)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  const add = async (table: string, values: Record<string, unknown>) => {
    await q.insertInto(table).values(values).execute();
    return lastId(table);
  };

  const group = await add('eduLopNhom', {
    lopId: ids.lopA,
    ten: 'Nhóm Mẫu',
    thuTu: 1,
  });
  await q
    .updateTable('eduHocVien')
    .set({ nhomId: group, soBuoiConLai: -1 })
    .where('id', '=', hocVienId)
    .execute();

  // Two parents: the second one is the main contact.
  for (const [ma, hoTen, soDienThoai, quanHe, lienHeChinh] of [
    ['PH-1', 'Phụ huynh Mẫu 1', '0900000021', 'bo', false],
    ['PH-2', 'Phụ huynh Mẫu 2', '0900000022', 'me', true],
  ] as const) {
    const parent = await add('eduPhuHuynh', { ma, hoTen, soDienThoai });
    await add('eduHocVienPhuHuynh', {
      hocVienId,
      phuHuynhId: parent,
      quanHe,
      lienHeChinh,
    });
  }

  const pack = (values: Record<string, unknown>) =>
    add('eduGoiHoc', { hocVienId, nguoiTaoId: 'seed', ...values });
  // A cancelled opening package, a term of 2, a term paid in instalments and a Lark term of unknown price.
  await pack({
    soBuoi: 5,
    donGia: 0,
    thanhTien: 0,
    ngayMua: '2026-08-01',
    trangThai: 'da_huy',
    loai: 'chuyen_so_du',
  });
  const first = await pack({
    soBuoi: 2,
    donGia: 100000,
    thanhTien: 200000,
    ngayMua: '2026-09-01',
  });
  const second = await pack({
    soBuoi: 2,
    donGia: 100000,
    thanhTien: 200000,
    ngayMua: '2026-10-01',
    chiaDot: true,
    daThuTruoc: 50000,
  });
  await pack({
    soBuoi: 1,
    donGia: 0,
    thanhTien: 0,
    ngayMua: '2026-10-05',
    loai: 'mua',
    ghiChu: 'chuyen_tu_lark',
  });
  await add('eduDotThu', {
    goiHocId: second,
    thuTu: 2,
    soBuoi: 8,
    hocPhi: 800000,
    tienSach: 0,
    trangThai: 'cho_cong',
    createdAt: new Date('2026-10-01T01:00:00.000Z'),
  });

  // A payment with book money inside, one naming no package, and a voided one.
  const payment = (values: Record<string, unknown>) =>
    add('eduThanhToan', {
      hocVienId,
      coSoId: ids.coSoA,
      nguoiGhiNhanId: 'seed',
      ...values,
    });
  await payment({
    goiHocId: first,
    soTien: 230000,
    tienSach: 30000,
    hinhThuc: 'tien_mat',
    ngay: '2026-09-01',
    thang: '2026-09',
    soPhieu: 'BL-000001',
  });
  await payment({
    goiHocId: null,
    soTien: 60000,
    hinhThuc: 'khong_ro',
    ngay: '2026-10-02',
    thang: '2026-10',
  });
  await payment({
    goiHocId: second,
    soTien: 999000,
    hinhThuc: 'chuyen_khoan',
    ngay: '2026-10-03',
    thang: '2026-10',
    trangThai: 'da_huy',
  });

  // Seven registers: five deducted by the 5 sessions bought, a sixth beyond them, a make-up and an absence.
  let balance = 5;
  const marks: number[] = [];
  for (const [ngay, trangThai, soBuoiDaTru, extra] of [
    ['2026-09-04', 'co_mat', 1, { yThucDiem: 8, daLamBtvn: true }],
    ['2026-09-11', 'co_mat', 1, { nhanXet: 'Tốt' }],
    ['2026-09-18', 'co_mat', 1, {}],
    ['2026-09-25', 'vang_co_phep', 0, {}],
    ['2026-10-02', 'co_mat', 1, {}],
    ['2026-10-09', 'hoc_bu', 0, {}],
    ['2026-10-16', 'co_mat', 1, {}],
    ['2026-10-23', 'co_mat', 1, {}],
  ] as const) {
    const session = await add('eduBuoiHoc', {
      lopId: ids.lopA,
      ngay,
      gioBatDau: '18:00',
      gioKetThuc: '19:30',
      trangThai: 'da_diem_danh',
    });
    const mark = await add('eduDiemDanh', {
      buoiHocId: session,
      hocVienId,
      trangThai,
      soBuoiDaTru,
      ...extra,
    });
    marks.push(mark);
    if (soBuoiDaTru > 0) {
      balance -= soBuoiDaTru;
      await add('eduSoDuNhatKy', {
        hocVienId,
        thayDoi: -soBuoiDaTru,
        soDuSau: balance,
        lyDo: 'diem_danh',
        diemDanhId: mark,
        createdAt: `${ngay}T12:00:00.000Z`,
      });
    }
  }

  await add('eduPhieuBao', {
    hocVienId,
    goiHocId: second,
    ngay: '2026-10-10',
    soBuoiConLai: 1,
    nguoiBaoId: markerId,
    createdAt: new Date('2026-10-10T10:00:00.000Z'),
  });

  const book = await add('eduSach', {
    kyHieu: 'CT1',
    ten: 'Sách Mẫu 1',
    giaBia: 60000,
    giaBan: 50000,
    trangThai: 'dang_ban',
  });
  await add('eduPhatSach', {
    hocVienId,
    sachId: book,
    coSoId: ids.coSoA,
    ngay: '2026-09-04',
    uuDai: 10000,
    tienSach: 40000,
    createdAt: new Date('2026-09-04T10:00:00.000Z'),
  });
  await add('eduNopSach', {
    hocVienId,
    coSoId: ids.coSoA,
    ngay: '2026-09-05',
    soTien: 10000,
    createdAt: new Date('2026-09-05T10:00:00.000Z'),
  });

  const topic = await add('eduChuDe', {
    levelKey: 'tot',
    ma: 'CD-MAU',
    ten: 'Chủ đề Mẫu',
    thuTu: 1,
  });
  const skill = await add('eduKyNang', {
    chuDeId: topic,
    ma: 'KN-MAU',
    ten: 'Kỹ năng Mẫu',
    thuTu: 1,
  });
  await add('eduHocVienKyNang', {
    hocVienId,
    kyNangId: skill,
    mucDo: 'dat',
    nguon: 'cham_tay',
    capNhatLuc: new Date('2026-10-01T10:00:00.000Z'),
  });
}

/**
 * The answer with every database id replaced by the order in which it first appears, so the same data gives the same
 * text on SQLite and PostgreSQL. Two fields that named one record still carry one label.
 */
function stable(value: unknown): string {
  const seen = new Map<string, Map<unknown, number>>();
  const walk = (node: unknown, path: string): unknown => {
    if (Array.isArray(node)) return node.map((item) => walk(item, path));
    if (node === null || typeof node !== 'object') return node;
    return Object.fromEntries(
      Object.entries(node).map(([key, item]) => {
        if (typeof item === 'number' && (key === 'id' || key.endsWith('Id'))) {
          const space = key === 'id' ? `${path}.id` : key;
          const labels = seen.get(space) ?? new Map<unknown, number>();
          seen.set(space, labels);
          if (!labels.has(item)) labels.set(item, labels.size + 1);
          return [key, `${key}#${labels.get(item)}`];
        }
        return [key, walk(item, `${path}.${key}`)];
      }),
    );
  };
  return `${JSON.stringify(walk(value, ''), null, 2)}\n`;
}

test('the answer of the student file is the same as before the service, role by role', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, managerA, keToan, ids } = await setup(
    testApp,
    connection,
  );
  for (const [role, session] of [
    ['quan-tri', admin],
    ['quan-ly-co-so', managerA.session],
    ['ke-toan', keToan.session],
    ['hlv', hlvA.session],
  ] as const) {
    const response = await post(session, HO_SO, { hocVienId: ids.hocVienA });
    expect(response.status).toBe(200);
    await expect(stable(await response.json())).toMatchFileSnapshot(
      `./__snapshots__/edu-ho-so-${role}.json`,
    );
  }
});

const ALL_TABLES: readonly StudentFileTable[] = [
  'eduLop',
  'eduCoSo',
  'eduLopNhom',
  'eduHocVienPhuHuynh',
  'eduPhuHuynh',
  'eduDiemDanh',
  'eduBuoiHoc',
  'eduGoiHoc',
  'eduThanhToan',
  'eduSoDuNhatKy',
  'eduPhatSach',
  'eduSach',
];

test('the service reading a checked student gives what the route gives the administrator', async ({
  testApp,
  connection,
  database,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const { data } = (await (
    await post(admin, HO_SO, { hocVienId: ids.hocVienA })
  ).json()) as { data: Record<string, unknown> };

  const file = await buildStudentFile(
    database,
    { kind: 'checked', tables: ALL_TABLES },
    ids.hocVienA,
  );
  // The knowledge summary is read through the curriculum policies only.
  expect(file).toEqual({ ...data, kienThuc: null });
  expect(data.kienThuc).not.toBeNull();
});

test('a checked source opens only the tables it names, and an unknown student has no file', async ({
  testApp,
  connection,
  database,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const { data } = (await (
    await post(admin, HO_SO, { hocVienId: ids.hocVienA })
  ).json()) as { data: { buoiHoc: unknown } };

  // Sessions without tuition: no terms, no money, and no session is said to belong to a term.
  const file = await buildStudentFile(
    database,
    { kind: 'checked', tables: ['eduLop', 'eduDiemDanh', 'eduBuoiHoc'] },
    ids.hocVienA,
  );
  expect(file).toMatchObject({
    hocPhi: null,
    sach: null,
    kienThuc: null,
    phuHuynhChinh: null,
    hocVien: { lopTen: 'Lớp Mẫu A1', coSoTen: null, nhomTen: null },
    tongHop: {
      soBuoiConLai: -1,
      tongSoBuoiDaHoc: 6,
      soBuoiChoCong: null,
      tongTienHocPhi: null,
    },
  });
  expect(file?.buoiHoc).toHaveLength((data.buoiHoc as unknown[]).length);
  expect(file?.buoiHoc?.every((session) => session.kySo === null)).toBe(true);

  expect(
    await buildStudentFile(
      database,
      { kind: 'checked', tables: ALL_TABLES },
      999_999,
    ),
  ).toBeNull();
});
