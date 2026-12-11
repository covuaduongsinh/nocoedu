import { expect } from 'vitest';

import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';
import { readRenewalCycles } from '../../server/edu/chu-ky-tai-tuc.js';

// The care log (D2-01). Every name and phone is made up.

const base = {
  kenh: 'goi',
  chieu: 'di',
  ketQua: 'lien_lac_duoc',
  loai: 'cham_soc',
};

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'tt-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'tt-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'tt-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  return { admin, hlvA, managerA, ids };
}

const newContact = async (
  admin: Awaited<ReturnType<typeof adminSession>>,
  coSoId: number,
): Promise<number> => {
  const response = await post(admin, '/lienHe/createOne', {
    values: {
      hoTen: 'Phụ huynh Mẫu',
      soDienThoai: '0900000001',
      coSoId,
      trangThai: 'moi',
      ngayTao: '2026-05-01',
    },
  });
  const body = (await response.json()) as {
    data: { record?: { id: number }; id?: number };
  };
  return Number(body.data.record?.id ?? body.data.id);
};

test('a manager records and reads the care log of their own branch only', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, managerA, ids } = await setup(testApp, connection);
  const contactA = await newContact(admin, ids.coSoA);
  const contactB = await newContact(admin, ids.coSoB);

  // A coach has no care log; nobody signed out reaches it.
  expect(
    (await post(hlvA.session, '/tuongTac/ghi', { lienHeId: contactA, ...base }))
      .status,
  ).toBe(403);
  expect(
    (await post(hlvA.session, '/tuongTac/danhSach', { lienHeId: contactA }))
      .status,
  ).toBe(403);

  // The manager of A: a prospect of B does not exist for them.
  expect(
    (
      await post(managerA.session, '/tuongTac/ghi', {
        lienHeId: contactB,
        ...base,
      })
    ).status,
  ).toBe(404);
  const ok = await post(managerA.session, '/tuongTac/ghi', {
    lienHeId: contactA,
    ...base,
    // The author and the branch are the server's: what a client sends for them is ignored.
    nguoiGhiId: 'someone-else',
    coSoId: ids.coSoB,
    noiDung: 'Hỏi lịch học thử.',
  });
  expect(ok.status).toBe(201);
  const rows = await connection.query
    .selectFrom('eduTuongTac')
    .select(['coSoId', 'nguoiGhiId', 'lienHeId'])
    .execute();
  expect(rows).toHaveLength(1);
  expect(rows[0]?.coSoId).toBe(ids.coSoA);
  expect(rows[0]?.nguoiGhiId).toBe(managerA.id);

  const list = (await (
    await post(managerA.session, '/tuongTac/danhSach', { lienHeId: contactA })
  ).json()) as { data: { rows: { noiDung: string }[]; total: number } };
  expect(list.data.total).toBe(1);
  expect(list.data.rows[0]?.noiDung).toBe('Hỏi lịch học thử.');
  // A manager reads nothing of another branch even by asking for its contact.
  const other = (await (
    await post(managerA.session, '/tuongTac/danhSach', { lienHeId: contactB })
  ).json()) as { data: { total: number } };
  expect(other.data.total).toBe(0);
});

test('an outgoing talk starts the care and the call-back day becomes the reminder', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const contact = await newContact(admin, ids.coSoA);

  // An incoming talk changes nothing.
  expect(
    (
      await post(admin, '/tuongTac/ghi', {
        lienHeId: contact,
        ...base,
        chieu: 'den',
      })
    ).status,
  ).toBe(201);
  const first = await connection.query
    .selectFrom('eduLienHe')
    .select(['trangThai', 'ngayNhac'])
    .where('id', '=', contact)
    .executeTakeFirstOrThrow();
  expect(first.trangThai).toBe('moi');

  expect(
    (
      await post(admin, '/tuongTac/ghi', {
        lienHeId: contact,
        ...base,
        ngay: '2026-12-10',
        henLai: '2026-12-15',
      })
    ).status,
  ).toBe(201);
  const second = await connection.query
    .selectFrom('eduLienHe')
    .select(['trangThai', 'ngayNhac'])
    .where('id', '=', contact)
    .executeTakeFirstOrThrow();
  expect(second.trangThai).toBe('dang_cham_soc');
  expect(second.ngayNhac).toBe('2026-12-15');
});

test('the interaction is checked: a subject, a survey score, a call-back day and a known vocabulary', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const contact = await newContact(admin, ids.coSoA);
  const refused = async (extra: object) =>
    (
      await post(admin, '/tuongTac/ghi', {
        lienHeId: contact,
        ...base,
        ...extra,
      })
    ).status;

  expect((await post(admin, '/tuongTac/ghi', base)).status).toBe(400);
  expect(await refused({ diemHaiLong: 5 })).toBe(400);
  expect(await refused({ loai: 'khao_sat', diemHaiLong: 6 })).toBe(400);
  expect(await refused({ ngay: '2026-12-10', henLai: '2026-12-01' })).toBe(400);
  expect(await refused({ kenh: 'bo_cau' })).toBe(400);
  expect(await refused({ noiDung: 'x'.repeat(1001) })).toBe(400);
  expect(await refused({ loai: 'khao_sat', diemHaiLong: 4 })).toBe(201);
});

test('a parent is logged through the branch of their student, and the log goes with the parent or the contact', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, ids } = await setup(testApp, connection);
  const created = await post(admin, '/phuHuynh/taoMoi', {
    hocVienId: ids.hocVienA,
    hoTen: 'Phụ huynh Mẫu A',
    soDienThoai: '0900000002',
    quanHe: 'me',
  });
  expect([200, 201]).toContain(created.status);
  const parentId = Number(
    (
      await connection.query
        .selectFrom('eduPhuHuynh')
        .select('id')
        .where('hoTen', '=', 'Phụ huynh Mẫu A')
        .executeTakeFirstOrThrow()
    ).id,
  );
  const logged = await post(managerA.session, '/tuongTac/ghi', {
    phuHuynhId: parentId,
    hocVienId: ids.hocVienA,
    ...base,
    loai: 'nhac_phi',
  });
  expect(logged.status).toBe(201);
  // A student that is not the parent's child is refused.
  expect(
    (
      await post(admin, '/tuongTac/ghi', {
        phuHuynhId: parentId,
        hocVienId: ids.hocVienB,
        ...base,
      })
    ).status,
  ).toBe(400);
  // A parent with no branch to choose: the branch comes from the student alone.
  const row = await connection.query
    .selectFrom('eduTuongTac')
    .select('coSoId')
    .where('phuHuynhId', '=', parentId)
    .executeTakeFirstOrThrow();
  expect(row.coSoId).toBe(ids.coSoA);

  // Deleting the parent removes the log with it.
  await connection.query
    .deleteFrom('eduHocVienPhuHuynh')
    .where('phuHuynhId', '=', parentId)
    .execute();
  expect((await post(admin, '/phuHuynh/xoa', { id: parentId })).status).toBe(
    200,
  );
  expect(
    await connection.query.selectFrom('eduTuongTac').select('id').execute(),
  ).toHaveLength(0);

  // Deleting a contact, and the retention purge, remove its log too.
  const contact = await newContact(admin, ids.coSoA);
  await post(admin, '/tuongTac/ghi', { lienHeId: contact, ...base });
  expect((await post(admin, '/lienHe/xoa', { id: contact })).status).toBe(200);
  const old = await newContact(admin, ids.coSoA);
  await connection.query
    .updateTable('eduLienHe')
    .set({ ngayTao: '2020-01-01' })
    .where('id', '=', old)
    .execute();
  await post(admin, '/tuongTac/ghi', { lienHeId: old, ...base });
  expect((await post(admin, '/lienHe/donQuaHan', {})).status).toBe(200);
  expect(
    await connection.query.selectFrom('eduTuongTac').select('id').execute(),
  ).toHaveLength(0);
  expect(
    await connection.query.selectFrom('eduLienHe').select('id').execute(),
  ).toHaveLength(0);
});

test('a prospect who refuses is closed with the reason, which must be given (V-10)', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const contact = await newContact(admin, ids.coSoA);
  const refusal = { lienHeId: contact, ...base, ketQua: 'tu_choi' };

  const without = await post(admin, '/tuongTac/ghi', refusal);
  expect(without.status).toBe(400);
  expect(JSON.stringify(await without.json())).toContain(
    'EDU_INTERACTION_LOST_REASON_REQUIRED',
  );
  expect(
    (
      await post(admin, '/tuongTac/ghi', {
        ...refusal,
        lyDoKhongChot: 'hoc_phi',
      })
    ).status,
  ).toBe(201);
  expect(
    await connection.query
      .selectFrom('eduLienHe')
      .select(['trangThai', 'lyDoKhongChot'])
      .where('id', '=', contact)
      .executeTakeFirstOrThrow(),
  ).toMatchObject({ trangThai: 'khong_chot', lyDoKhongChot: 'hoc_phi' });
});

test('what a family says about going on is kept with the package it was about (V-12)', async ({
  testApp,
  connection,
}) => {
  const { admin, ids } = await setup(testApp, connection);
  const q = (connection as any).query;
  await q
    .insertInto('eduGoiHoc')
    .values({
      hocVienId: ids.hocVienA,
      soBuoi: 40,
      donGia: 150_000,
      thanhTien: 6_000_000,
      ngayMua: '2026-10-01',
      trangThai: 'hieu_luc',
      nguoiTaoId: 'x',
      chiaDot: true,
    })
    .execute();
  const goi = await q
    .selectFrom('eduGoiHoc')
    .select('id')
    .where('hocVienId', '=', ids.hocVienA)
    .orderBy('id', 'desc')
    .executeTakeFirstOrThrow();
  const cycle = async () =>
    (await readRenewalCycles(connection as any, [ids.hocVienA])).get(
      ids.hocVienA,
    );
  expect(await cycle()).toMatchObject({
    goiHocId: Number(goi.id),
    dotChuaThu: true,
  });

  await post(admin, '/phuHuynh/taoMoi', {
    hocVienId: ids.hocVienA,
    hoTen: 'Phụ huynh Mẫu B',
    soDienThoai: '0900000003',
    quanHe: 'me',
  });
  const parent = await q
    .selectFrom('eduPhuHuynh')
    .select('id')
    .where('hoTen', '=', 'Phụ huynh Mẫu B')
    .executeTakeFirstOrThrow();
  const body = {
    ...base,
    phuHuynhId: Number(parent.id),
    hocVienId: ids.hocVienA,
  };
  const noReason = await post(admin, '/tuongTac/ghi', {
    ...body,
    yDinh: 'khong_hoc_tiep',
  });
  expect(noReason.status).toBe(400);
  expect(
    (
      await post(admin, '/tuongTac/ghi', {
        ...body,
        yDinh: 'khong_hoc_tiep',
        lyDoNghi: 'lich_hoc',
      })
    ).status,
  ).toBe(201);
  expect(
    await q
      .selectFrom('eduTuongTac')
      .select(['yDinh', 'lyDoNghi', 'goiHocId'])
      .orderBy('id', 'desc')
      .executeTakeFirstOrThrow(),
  ).toMatchObject({
    yDinh: 'khong_hoc_tiep',
    lyDoNghi: 'lich_hoc',
    goiHocId: Number(goi.id),
  });
});
