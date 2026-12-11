import { expect } from 'vitest';

import { isNoticeOnTime } from '../../shared/edu-bao-nghi.js';
import {
  addDays,
  todayVn,
  unexcusedAbsenceDeductsOn,
  weekdayOf,
} from '../../server/edu/so-du.js';
import {
  adminSession,
  idByMa,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

/**
 * Telling the club that a child will miss one lesson (V-09): on time the register comes filled in with leave, late it
 * stays unmarked until the coach chooses. Made-up names only.
 */
const READ = '/hocVien/baoNghi/xem';
const WRITE = '/hocVien/baoNghi/ghi';
const WITHDRAW = '/hocVien/baoNghi/rut';
const LIST = '/buoiHoc/danhSachDiemDanh';
const SAVE = '/diemDanh/luu';

type Session = Parameters<typeof post>[0];
const json = async (response: Response) => (await response.json()) as any;
const ok = async (session: Session, path: string, body: unknown) => {
  const response = await post(session, path, body);
  const result = await json(response);
  expect(`${path} ${response.status} ${result.error?.reason ?? ''}`).toMatch(
    new RegExp(`^${path} 20[01] $`, 'u'),
  );
  return result.data;
};
const refused = async (session: Session, path: string, body: unknown) => {
  const response = await post(session, path, body);
  return [response.status, (await json(response)).error?.reason];
};

test('a notice is on time up to two hours before the lesson, Vietnam time', () => {
  const at = (value: string) => new Date(value);
  expect(
    isNoticeOnTime('2027-01-05', '17:30', at('2027-01-05T15:30:00+07:00')),
  ).toBe(true);
  expect(
    isNoticeOnTime('2027-01-05', '17:30', at('2027-01-05T15:31:00+07:00')),
  ).toBe(false);
});

test('an absence without leave is deducted from 01/01/2027, not on 31/12/2026', () => {
  expect(unexcusedAbsenceDeductsOn('2026-12-31', '2027-01-01', {})).toBe(false);
  expect(unexcusedAbsenceDeductsOn('2027-01-01', '2027-01-01', {})).toBe(true);
});

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'bn-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'bn-hlv-b', 'edu_hlv');
  const keToan = await userWithRole(testApp, admin, 'bn-kt', 'edu_ke_toan');
  const managerA = await userWithRole(
    testApp,
    admin,
    'bn-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  await q
    .insertInto('eduHocVien')
    .values({
      ma: 'BN-2',
      hoTen: 'Em Thứ Hai',
      namSinh: 2016,
      levelKey: 'tot',
      levelOrder: 1,
      lopId: ids.lopA,
      coSoId: ids.coSoA,
      soBuoiConLai: 10,
    })
    .execute();
  const second = await idByMa(connection, 'eduHocVien', 'BN-2');
  const today = todayVn();
  const tomorrow = addDays(today, 1);
  // The class meets every weekday at 17:30.
  for (let thu = 1; thu <= 7; thu += 1)
    await q
      .insertInto('eduLopLich')
      .values({
        lopId: ids.lopA,
        thu: weekdayOf(addDays(today, thu - 1)),
        gioBatDau: '17:30',
        gioKetThuc: '19:00',
      })
      .execute();
  const newSession = async (ngay: string) => {
    await q
      .insertInto('eduBuoiHoc')
      .values({
        lopId: ids.lopA,
        ngay,
        gioBatDau: '17:30',
        gioKetThuc: '19:00',
      })
      .execute();
    const row = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .where('lopId', '=', ids.lopA)
      .where('ngay', '=', ngay)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  return {
    admin,
    hlvA,
    hlvB,
    keToan,
    ids,
    q,
    first: ids.hocVienA,
    second,
    today,
    tomorrow,
    newSession,
  };
}

const onList = (data: any, id: number) =>
  data.hocVien.find((row: any) => row.id === id);

test(
  'a notice written before the lesson exists shows on its register',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    const options = await ok(s.hlvA.session, READ, { hocVienId: s.first });
    expect(options.buoi).toContainEqual({
      lopId: s.ids.lopA,
      lop: expect.any(String),
      ngay: s.tomorrow,
      gioBatDau: '17:30',
    });
    await ok(s.hlvA.session, WRITE, {
      hocVienId: s.first,
      ngay: s.tomorrow,
      gioBatDau: '17:30',
    });
    const written = await ok(s.hlvA.session, READ, { hocVienId: s.first });
    expect(written.baoNghi).toMatchObject([
      { ngay: s.tomorrow, gioBatDau: '17:30', dungHan: true, rutDuoc: true },
    ]);

    const buoiHocId = await s.newSession(s.tomorrow);
    const list = await ok(s.hlvA.session, LIST, { buoiHocId });
    expect(onList(list, s.first).baoNghi).toBe('dung_han');
    expect(onList(list, s.second).baoNghi).toBeNull();
  },
);

test(
  'a late notice must be decided by the coach before the register saves',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    const lastWeek = addDays(s.today, -3);
    const buoiHocId = await s.newSession(lastWeek);
    await ok(s.hlvA.session, WRITE, {
      hocVienId: s.first,
      ngay: lastWeek,
      gioBatDau: '17:30',
    });
    expect(
      onList(await ok(s.hlvA.session, LIST, { buoiHocId }), s.first).baoNghi,
    ).toBe('muon');
    expect(
      await refused(s.hlvA.session, SAVE, {
        buoiHocId,
        danhSach: [{ hocVienId: s.second, trangThai: 'co_mat' }],
      }),
    ).toEqual([400, 'EDU_LATE_NOTICE_UNMARKED']);
    expect(await s.q.selectFrom('eduDiemDanh').select('id').execute()).toEqual(
      [],
    );
    // The child came after all.
    await ok(s.hlvA.session, SAVE, {
      buoiHocId,
      danhSach: [
        { hocVienId: s.first, trangThai: 'co_mat' },
        { hocVienId: s.second, trangThai: 'co_mat' },
      ],
    });
  },
);

test(
  'the time the family told counts, and a notice is withdrawn until the register is taken',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    const lastWeek = addDays(s.today, -3);
    const buoiHocId = await s.newSession(lastWeek);
    const written = await ok(s.hlvA.session, WRITE, {
      hocVienId: s.first,
      ngay: lastWeek,
      gioBatDau: '17:30',
      baoLuc: `${lastWeek}T09:00:00+07:00`,
    });
    expect(written.dungHan).toBe(true);
    await ok(s.hlvA.session, WITHDRAW, { id: written.id });
    expect(
      onList(await ok(s.hlvA.session, LIST, { buoiHocId }), s.first).baoNghi,
    ).toBeNull();

    const again = await ok(s.hlvA.session, WRITE, {
      hocVienId: s.first,
      ngay: lastWeek,
      gioBatDau: '17:30',
      baoLuc: `${lastWeek}T09:00:00+07:00`,
    });
    await ok(s.hlvA.session, SAVE, {
      buoiHocId,
      danhSach: [{ hocVienId: s.first, trangThai: 'vang_co_phep' }],
    });
    expect(await refused(s.hlvA.session, WITHDRAW, { id: again.id })).toEqual([
      400,
      'EDU_ALREADY_MARKED',
    ]);
    expect(
      await refused(s.hlvA.session, WRITE, {
        hocVienId: s.second,
        ngay: lastWeek,
        gioBatDau: '17:30',
      }),
    ).toEqual([400, 'EDU_ALREADY_MARKED']);
  },
);

test(
  'a notice needs a real lesson of the class, a time not in the future, and the right person',
  { timeout: 180_000 },
  async ({ testApp, connection, request }) => {
    const s = await setup(testApp, connection);
    const body = {
      hocVienId: s.first,
      ngay: s.tomorrow,
      gioBatDau: '17:30',
    };
    expect(
      await refused(s.hlvA.session, WRITE, { ...body, gioBatDau: '08:00' }),
    ).toEqual([400, 'EDU_NO_LESSON']);
    expect(
      await refused(s.hlvA.session, WRITE, {
        ...body,
        baoLuc: new Date(Date.now() + 3_600_000).toISOString(),
      }),
    ).toEqual([400, 'EDU_NOTICE_IN_FUTURE']);
    for (const path of [READ, WRITE, WITHDRAW]) {
      const anonymous = await request(path, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify(body),
      });
      expect(`${path} ${anonymous.status}`).toBe(`${path} 401`);
    }
    // The coach of another class does not see this student.
    expect(await refused(s.hlvB.session, WRITE, body)).toEqual([
      404,
      'EDU_STUDENT_NOT_FOUND',
    ]);
    expect((await post(s.keToan.session, WRITE, body)).status).toBe(403);
    const written = await ok(s.hlvA.session, WRITE, body);
    expect(await refused(s.hlvB.session, WITHDRAW, { id: written.id })).toEqual(
      [404, 'EDU_STUDENT_NOT_FOUND'],
    );
  },
);
