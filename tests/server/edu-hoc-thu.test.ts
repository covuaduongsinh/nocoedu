import { describe, expect, it } from 'vitest';

import { anonymiseBefore, arrivalOf } from '../../server/edu/hoc-thu.js';
import { todayVn } from '../../server/edu/so-du.js';
import { HOC_THU_TEN_DA_AN } from '../../shared/edu-hoc-thu.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// D2-02a: from an admissions contact to a child on the register of the day he comes to try.

describe('whether the child came', () => {
  it('reads it from the register of that day', () => {
    expect(arrivalOf([])).toBe('chua_diem_danh');
    expect(arrivalOf(['hoc_thu'])).toBe('da_den');
    expect(arrivalOf(['vang_co_phep'])).toBe('vang');
    expect(arrivalOf(['vang_khong_phep', 'co_mat'])).toBe('da_den');
  });

  it('keeps a name for a year', () => {
    expect(anonymiseBefore('2027-03-10')).toBe('2026-03-10');
  });
});

async function arrange(
  testApp: Parameters<typeof adminSession>[0],
  connection: unknown,
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'ht-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'ht-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'ht-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection as never, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as { query: any }).query;
  const contact = async (
    hoTen: string,
    soDienThoai: string,
    coSoId = ids.coSoA,
  ): Promise<number> => {
    await q
      .insertInto('eduLienHe')
      .values({
        hoTen,
        soDienThoai,
        coSoId,
        trangThai: 'moi',
        ngayTao: todayVn(),
      })
      .execute();
    const row = await q
      .selectFrom('eduLienHe')
      .select('id')
      .where('soDienThoai', '=', soDienThoai)
      .orderBy('id', 'desc')
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  const session = async (lopId: number): Promise<number> => {
    await q
      .insertInto('eduBuoiHoc')
      .values({
        lopId,
        ngay: todayVn(),
        gioBatDau: '00:00',
        gioKetThuc: '00:30',
      })
      .execute();
    const row = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .where('lopId', '=', lopId)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  const count = async (table: string): Promise<number> =>
    (await q.selectFrom(table).select('id').execute()).length;
  return { admin, hlvA, hlvB, managerA, ids, q, contact, session, count };
}

const dataOf = async (response: Response): Promise<any> =>
  ((await response.json()) as { data: unknown }).data;

test('booking turns a contact into one student and one parent, once', async ({
  testApp,
  connection,
}) => {
  const { managerA, ids, q, contact, count } = await arrange(
    testApp,
    connection,
  );
  const lienHeId = await contact('Phụ huynh Mẫu', '0901000001');
  const parentsBefore = await count('eduPhuHuynh');
  const studentsBefore = await count('eduHocVien');
  const body = {
    lienHeId,
    tenCon: 'Bé Mẫu',
    namSinh: 2018,
    lopId: ids.lopA,
    ngay: todayVn(),
    dongY: true,
  };

  const first = await post(managerA.session, '/lienHe/henHocThu', body);
  expect(first.status).toBe(201);
  const booked = await dataOf(first);
  expect(booked.daCo).toBe(false);
  expect(booked.hocVienMa).toMatch(/^HS/u);
  const second = await post(managerA.session, '/lienHe/henHocThu', body);
  expect(second.status).toBe(201);
  expect(await dataOf(second)).toMatchObject({
    daCo: true,
    hocVienId: booked.hocVienId,
    hocThuId: booked.hocThuId,
  });

  expect(await count('eduHocVien')).toBe(studentsBefore + 1);
  expect(await count('eduPhuHuynh')).toBe(parentsBefore + 1);
  expect(await count('eduHocThu')).toBe(1);
  expect(await count('eduTuongTac')).toBe(1);
  const student = await q
    .selectFrom('eduHocVien')
    .selectAll()
    .where('id', '=', booked.hocVienId)
    .executeTakeFirstOrThrow();
  expect(student.trangThai).toBe('hoc_thu');
  expect(Number(student.soBuoiConLai)).toBe(0);
  const consent = await q
    .selectFrom('eduDongY')
    .selectAll()
    .where('hocVienId', '=', booked.hocVienId)
    .execute();
  expect(consent).toHaveLength(1);
  expect(consent[0].mucDich).toBe('hoc_tap');
  const row = await q
    .selectFrom('eduLienHe')
    .selectAll()
    .where('id', '=', lienHeId)
    .executeTakeFirstOrThrow();
  expect(row.trangThai).toBe('hen_hoc_thu');
  expect(Number(row.hocVienId)).toBe(booked.hocVienId);

  // A second child of the same family: the parent of this branch is reused.
  const sibling = await contact('Phụ huynh Mẫu', '0901000001');
  const third = await post(managerA.session, '/lienHe/henHocThu', {
    ...body,
    lienHeId: sibling,
    tenCon: 'Em Mẫu',
  });
  expect(third.status).toBe(201);
  expect(await count('eduPhuHuynh')).toBe(parentsBefore + 1);
});

test('a booking stays inside the branch and the permissions of the caller', async ({
  testApp,
  connection,
}) => {
  const { hlvA, managerA, ids, contact } = await arrange(testApp, connection);
  const lienHeId = await contact('Phụ huynh Mẫu', '0901000002');
  const body = {
    lienHeId,
    tenCon: 'Bé Mẫu',
    namSinh: 2018,
    lopId: ids.lopA,
    ngay: todayVn(),
    dongY: true,
  };

  expect(
    (
      await post(managerA.session, '/lienHe/henHocThu', {
        ...body,
        lopId: ids.lopB,
      })
    ).status,
  ).toBe(404);
  const other = await contact('Phụ huynh Khác', '0901000003', ids.coSoB);
  expect(
    (
      await post(managerA.session, '/lienHe/henHocThu', {
        ...body,
        lienHeId: other,
      })
    ).status,
  ).toBe(404);
  expect(
    (
      await post(managerA.session, '/lienHe/henHocThu', {
        ...body,
        ngay: '2020-01-01',
      })
    ).status,
  ).toBe(400);
  expect(
    (
      await post(managerA.session, '/lienHe/henHocThu', {
        ...body,
        dongY: false,
      })
    ).status,
  ).toBe(400);
  expect((await post(hlvA.session, '/lienHe/henHocThu', body)).status).toBe(
    403,
  );
  expect(
    (await post(hlvA.session, '/hocThu/cuaLienHe', { lienHeId })).status,
  ).toBe(403);
});

test('the trial child is on the register of the day, takes no lesson off, and can enrol', async ({
  testApp,
  connection,
}) => {
  const { hlvA, hlvB, managerA, ids, q, contact, session } = await arrange(
    testApp,
    connection,
  );
  const lienHeId = await contact('Phụ huynh Mẫu', '0901000004');
  const booked = await dataOf(
    await post(managerA.session, '/lienHe/henHocThu', {
      lienHeId,
      tenCon: 'Bé Mẫu',
      namSinh: 2018,
      lopId: ids.lopA,
      ngay: todayVn(),
      dongY: true,
    }),
  );
  const buoiHocId = await session(ids.lopA);

  const listed = await post(hlvA.session, '/hocThu/theoBuoi', { buoiHocId });
  expect(listed.status).toBe(200);
  const roster = (await dataOf(listed)).hocVien;
  expect(roster).toHaveLength(1);
  expect(roster[0]).toMatchObject({
    id: booked.hocVienId,
    trangThai: 'hoc_thu',
    hocThuId: booked.hocThuId,
  });
  // No phone and no contact on the register.
  expect(JSON.stringify(roster)).not.toContain('0901000004');
  expect(
    (await post(hlvB.session, '/hocThu/theoBuoi', { buoiHocId })).status,
  ).toBe(404);

  const saved = await post(hlvA.session, '/diemDanh/luu', {
    buoiHocId,
    danhSach: [{ hocVienId: booked.hocVienId, trangThai: 'hoc_thu' }],
  });
  expect(saved.status).toBe(200);
  const trials = await dataOf(
    await post(managerA.session, '/hocThu/cuaLienHe', { lienHeId }),
  );
  expect(trials.hocThu[0].den).toBe('da_den');
  // The register is taken: the lesson cannot be cancelled any more.
  expect(
    (await post(managerA.session, '/hocThu/huy', { id: booked.hocThuId }))
      .status,
  ).toBe(400);

  expect(
    (await post(hlvA.session, '/hocVien/batDauHoc', { id: booked.hocVienId }))
      .status,
  ).toBe(403);
  const enrolled = await post(managerA.session, '/hocVien/batDauHoc', {
    id: booked.hocVienId,
  });
  expect(enrolled.status).toBe(200);
  const student = await q
    .selectFrom('eduHocVien')
    .selectAll()
    .where('id', '=', booked.hocVienId)
    .executeTakeFirstOrThrow();
  expect(student.trangThai).toBe('dang_hoc');
  expect(Number(student.soBuoiConLai)).toBe(0);
  const row = await q
    .selectFrom('eduLienHe')
    .selectAll()
    .where('id', '=', lienHeId)
    .executeTakeFirstOrThrow();
  expect(row.trangThai).toBe('da_chot');
});

test('an absent trial child owes nothing, and a lesson can be cancelled before the register', async ({
  testApp,
  connection,
}) => {
  const { hlvA, managerA, ids, q, contact, session } = await arrange(
    testApp,
    connection,
  );
  const lienHeId = await contact('Phụ huynh Mẫu', '0901000005');
  const booking = {
    lienHeId,
    tenCon: 'Bé Mẫu',
    namSinh: 2018,
    lopId: ids.lopA,
    ngay: todayVn(),
    dongY: true,
  };
  const booked = await dataOf(
    await post(managerA.session, '/lienHe/henHocThu', booking),
  );
  const cancelled = await post(managerA.session, '/hocThu/huy', {
    id: booked.hocThuId,
  });
  expect(cancelled.status).toBe(200);
  const afterCancel = await q
    .selectFrom('eduLienHe')
    .selectAll()
    .where('id', '=', lienHeId)
    .executeTakeFirstOrThrow();
  expect(afterCancel.trangThai).toBe('dang_cham_soc');

  // Booking the same day again revives the lesson.
  expect(
    await dataOf(await post(managerA.session, '/lienHe/henHocThu', booking)),
  ).toMatchObject({ hocThuId: booked.hocThuId, daCo: false });
  const buoiHocId = await session(ids.lopA);
  const saved = await post(hlvA.session, '/diemDanh/luu', {
    buoiHocId,
    danhSach: [{ hocVienId: booked.hocVienId, trangThai: 'vang_khong_phep' }],
  });
  expect(saved.status).toBe(200);
  const student = await q
    .selectFrom('eduHocVien')
    .selectAll()
    .where('id', '=', booked.hocVienId)
    .executeTakeFirstOrThrow();
  expect(Number(student.soBuoiConLai)).toBe(0);
});

test('a name is hidden after a year only for a child who never enrolled, and a deleted contact lets go of its lesson', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, ids, q, contact } = await arrange(
    testApp,
    connection,
  );
  const lienHeId = await contact('Phụ huynh Mẫu', '0901000006');
  const booked = await dataOf(
    await post(managerA.session, '/lienHe/henHocThu', {
      lienHeId,
      tenCon: 'Bé Mẫu',
      namSinh: 2018,
      lopId: ids.lopA,
      ngay: todayVn(),
      dongY: true,
    }),
  );

  expect(await dataOf(await post(admin, '/hocThu/anTen', {}))).toEqual({
    daAn: 0,
  });
  await q
    .updateTable('eduHocThu')
    .set({ ngay: '2020-01-01' })
    .where('id', '=', booked.hocThuId)
    .execute();
  expect(await dataOf(await post(admin, '/hocThu/anTen', {}))).toEqual({
    daAn: 1,
  });
  const student = await q
    .selectFrom('eduHocVien')
    .selectAll()
    .where('id', '=', booked.hocVienId)
    .executeTakeFirstOrThrow();
  expect(student.hoTen).toBe(HOC_THU_TEN_DA_AN);
  expect(student.trangThai).toBe('da_nghi');
  // Running it again hides nobody twice.
  expect(await dataOf(await post(admin, '/hocThu/anTen', {}))).toEqual({
    daAn: 0,
  });

  const removed = await post(admin, '/lienHe/xoa', { id: lienHeId });
  expect(removed.status).toBe(200);
  const trial = await q
    .selectFrom('eduHocThu')
    .selectAll()
    .where('id', '=', booked.hocThuId)
    .executeTakeFirstOrThrow();
  expect(trial.lienHeId).toBeNull();
});
