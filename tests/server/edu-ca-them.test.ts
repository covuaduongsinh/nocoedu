import { expect } from 'vitest';

import { readForecast } from '../../server/edu/du-bao-thu-doc.js';
import { addDays, todayVn, weekdayOf } from '../../server/edu/so-du.js';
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
 * A student with a second fixed lesson in the week (V-06): on both registers, one balance, one deduction per lesson.
 * Made-up names only.
 */
const READ = '/hocVien/caThem/xem';
const ADD = '/hocVien/caThem/them';
const END = '/hocVien/caThem/ngung';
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

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'ct-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'ct-hlv-b', 'edu_hlv');
  const hlvA2 = await userWithRole(testApp, admin, 'ct-hlv-a2', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'ct-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const q = (connection as any).query;
  await q
    .insertInto('eduLop')
    .values({
      ma: 'LOP-A2',
      ten: 'Lớp Mẫu A2',
      coSoId: ids.coSoA,
      levelKey: 'tot',
      levelOrder: 1,
      hlvId: hlvA2.id,
    })
    .execute();
  const lopA2 = await idByMa(connection, 'eduLop', 'LOP-A2');
  const today = todayVn();
  const slot = async (
    lopId: number,
    gioBatDau: string,
    gioKetThuc = '21:00',
  ) => {
    await q
      .insertInto('eduLopLich')
      .values({
        lopId,
        thu: weekdayOf(today),
        gioBatDau,
        gioKetThuc,
      })
      .execute();
    const row = await q
      .selectFrom('eduLopLich')
      .select('id')
      .where('lopId', '=', lopId)
      .where('gioBatDau', '=', gioBatDau)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  const slotA2 = await slot(lopA2, '19:00');
  const slotB = await slot(ids.lopB, '19:00');
  const newSession = async (lopId: number, ngay: string, gioBatDau: string) => {
    await q
      .insertInto('eduBuoiHoc')
      .values({ lopId, ngay, gioBatDau, gioKetThuc: '21:00' })
      .execute();
    const row = await q
      .selectFrom('eduBuoiHoc')
      .select('id')
      .where('lopId', '=', lopId)
      .where('ngay', '=', ngay)
      .where('gioBatDau', '=', gioBatDau)
      .executeTakeFirstOrThrow();
    return Number(row.id);
  };
  const student = ids.hocVienA;
  await q
    .updateTable('eduHocVien')
    .set({ soBuoiConLai: 10 })
    .where('id', '=', student)
    .execute();
  const balance = async () =>
    Number(
      (
        await q
          .selectFrom('eduHocVien')
          .select('soBuoiConLai')
          .where('id', '=', student)
          .executeTakeFirstOrThrow()
      ).soBuoiConLai,
    );
  return {
    admin,
    hlvA,
    hlvA2,
    hlvB,
    managerA,
    ids,
    q,
    lopA2,
    slot,
    slotA2,
    slotB,
    student,
    today,
    newSession,
    balance,
  };
}

const onList = (data: any, id: number) =>
  data.hocVien.find((row: any) => row.id === id);

test(
  'a student with two fixed lessons is on both registers and pays each lesson once',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    const own = await s.newSession(s.ids.lopA, s.today, '17:30');
    const extra = await s.newSession(s.lopA2, s.today, '19:00');
    const yesterday = await s.newSession(
      s.lopA2,
      addDays(s.today, -7),
      '19:00',
    );
    // Before: only the coach of the class sees the student.
    expect(
      onList(await ok(s.hlvA2.session, LIST, { buoiHocId: extra }), s.student),
    ).toBeUndefined();

    const options = await ok(s.managerA.session, READ, {
      hocVienId: s.student,
    });
    // Only lessons of the same branch, outside the main class.
    expect(options.chon.map((row: any) => row.lopLichId)).toEqual([s.slotA2]);
    await ok(s.managerA.session, ADD, {
      hocVienId: s.student,
      lopLichId: s.slotA2,
      tuNgay: s.today,
      ghiChu: 'Mẹ báo qua Zalo',
    });

    const list = await ok(s.hlvA2.session, LIST, { buoiHocId: extra });
    expect(onList(list, s.student)).toMatchObject({
      soBuoiConLai: 10,
      hocBu: false,
    });
    // A lesson before the start date is not theirs.
    expect(
      onList(
        await ok(s.hlvA2.session, LIST, { buoiHocId: yesterday }),
        s.student,
      ),
    ).toBeUndefined();

    await ok(s.hlvA.session, SAVE, {
      buoiHocId: own,
      danhSach: [{ hocVienId: s.student, trangThai: 'co_mat' }],
    });
    await ok(s.hlvA2.session, SAVE, {
      buoiHocId: extra,
      danhSach: [{ hocVienId: s.student, trangThai: 'co_mat' }],
    });
    await ok(s.hlvA2.session, SAVE, {
      buoiHocId: extra,
      danhSach: [{ hocVienId: s.student, trangThai: 'co_mat' }],
    });
    expect(await s.balance()).toBe(8);
  },
);

test(
  'a second lesson is ended from a date, never deleted',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    const added = await ok(s.managerA.session, ADD, {
      hocVienId: s.student,
      lopLichId: s.slotA2,
      tuNgay: s.today,
    });
    expect(
      await refused(s.managerA.session, ADD, {
        hocVienId: s.student,
        lopLichId: s.slotA2,
        tuNgay: s.today,
      }),
    ).toEqual([409, 'EDU_EXTRA_LESSON_EXISTS']);
    const nextWeek = addDays(s.today, 7);
    await ok(s.managerA.session, END, { id: added.id, tuNgay: nextWeek });
    const thisWeek = await s.newSession(s.lopA2, s.today, '19:00');
    const later = await s.newSession(s.lopA2, nextWeek, '19:00');
    expect(
      onList(
        await ok(s.hlvA2.session, LIST, { buoiHocId: thisWeek }),
        s.student,
      ),
    ).toBeTruthy();
    expect(
      onList(await ok(s.hlvA2.session, LIST, { buoiHocId: later }), s.student),
    ).toBeUndefined();
    const rows = await s.q.selectFrom('eduCaThem').select('denNgay').execute();
    expect(rows).toHaveLength(1);
  },
);

test(
  'only a person who edits the student, in their branch and from today on',
  { timeout: 180_000 },
  async ({ testApp, connection, request }) => {
    const s = await setup(testApp, connection);
    const body = {
      hocVienId: s.student,
      lopLichId: s.slotA2,
      tuNgay: s.today,
    };
    expect(
      await refused(s.managerA.session, ADD, { ...body, lopLichId: s.slotB }),
    ).toEqual([400, 'EDU_STUDENT_OTHER_BRANCH']);
    expect(
      await refused(s.managerA.session, ADD, {
        ...body,
        tuNgay: addDays(s.today, -1),
      }),
    ).toEqual([400, 'EDU_DATE_IN_PAST']);
    for (const path of [READ, ADD, END]) {
      const anonymous = await request(path, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify(body),
      });
      expect(`${path} ${anonymous.status}`).toBe(`${path} 401`);
    }
    // A coach does not edit student records.
    expect((await post(s.hlvA.session, ADD, body)).status).toBe(403);
  },
);

test(
  'the run-out day counts both lessons of the week',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    // The lesson of the class ends when the extra one starts (E-02: they may not overlap).
    await s.slot(s.ids.lopA, '17:30', '19:00');
    const runOut = async () =>
      (
        await readForecast(
          s.q,
          [
            {
              id: s.student,
              lopId: s.ids.lopA,
              coSoId: s.ids.coSoA,
              soBuoiConLai: 4,
            },
          ],
          s.today,
          { withMoney: false },
        )
      ).nhanDinh.get(s.student)?.hetBuoi.ngay;
    expect(await runOut()).toBe(addDays(s.today, 28));
    await ok(s.managerA.session, ADD, {
      hocVienId: s.student,
      lopLichId: s.slotA2,
      tuNgay: s.today,
    });
    expect(await runOut()).toBe(addDays(s.today, 14));
  },
);

test(
  'the head count of a lesson includes who comes to it besides their class',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    const extra = await s.newSession(s.lopA2, s.today, '19:00');
    const mine = async () =>
      (await ok(s.hlvA2.session, '/homNay/cuaToi', {})).buoi[0].siSo;
    const home = async () =>
      (await ok(s.admin, '/trangChu/homNay', {})).lich.find(
        (row: any) => row.id === extra,
      ).siSo;
    expect([await mine(), await home()]).toEqual([0, 0]);
    await ok(s.managerA.session, ADD, {
      hocVienId: s.student,
      lopLichId: s.slotA2,
      tuNgay: s.today,
    });
    expect([await mine(), await home()]).toEqual([1, 1]);
  },
);

test(
  'a family can say the child will miss the second lesson',
  { timeout: 180_000 },
  async ({ testApp, connection }) => {
    const s = await setup(testApp, connection);
    const extra = await s.newSession(s.lopA2, s.today, '19:00');
    await ok(s.managerA.session, ADD, {
      hocVienId: s.student,
      lopLichId: s.slotA2,
      tuNgay: s.today,
    });
    const read = () =>
      ok(s.managerA.session, '/hocVien/baoNghi/xem', {
        hocVienId: s.student,
      });
    const offered = (await read()).buoi.filter(
      (row: any) => row.lopId === s.lopA2,
    );
    // From the first day of the second lesson, not before.
    expect(offered[0]).toEqual({
      lopId: s.lopA2,
      lop: 'Lớp Mẫu A2',
      ngay: s.today,
      gioBatDau: '19:00',
    });
    const notice = {
      hocVienId: s.student,
      lopId: s.lopA2,
      ngay: s.today,
      gioBatDau: '19:00',
    };
    await ok(s.managerA.session, '/hocVien/baoNghi/ghi', notice);
    const list = await ok(s.hlvA2.session, LIST, { buoiHocId: extra });
    expect(onList(list, s.student).baoNghi).toBeTruthy();
    const after = await read();
    expect(after.baoNghi).toMatchObject([{ lop: 'Lớp Mẫu A2' }]);
    expect(
      after.buoi.some(
        (row: any) => row.lopId === s.lopA2 && row.ngay === s.today,
      ),
    ).toBe(false);
    // A class the student does not go to.
    expect(
      await refused(s.managerA.session, '/hocVien/baoNghi/ghi', {
        ...notice,
        lopId: s.ids.lopB,
      }),
    ).toEqual([400, 'EDU_NO_LESSON']);
  },
);
