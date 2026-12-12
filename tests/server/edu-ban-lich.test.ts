import { describe, expect, it } from 'vitest';

import {
  firstClash,
  firstWeeklyClash,
  overlaps,
} from '../../server/edu/ban-lich.js';
import { addDays, todayVn, weekdayOf } from '../../server/edu/so-du.js';
import {
  adminSession,
  idByMa,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// E-02: a coach or a student is never put on two lessons at once. Every name is made up.

describe('the clash rule', () => {
  it('two lessons clash when one starts before the other ends; touching ends do not', () => {
    const a = { gioBatDau: '17:30', gioKetThuc: '19:00' };
    expect(overlaps(a, { gioBatDau: '18:00', gioKetThuc: '18:30' })).toBe(true);
    expect(overlaps(a, { gioBatDau: '16:00', gioKetThuc: '17:31' })).toBe(true);
    expect(overlaps(a, { gioBatDau: '19:00', gioKetThuc: '20:30' })).toBe(
      false,
    );
    expect(overlaps(a, { gioBatDau: '16:00', gioKetThuc: '17:30' })).toBe(
      false,
    );
  });

  it('the lesson being arranged never clashes with itself', () => {
    const lesson = {
      lopId: 1,
      ngay: '2027-03-01',
      gioBatDau: '17:30',
      gioKetThuc: '19:00',
      buoiHocId: 7,
    };
    expect(firstClash([lesson], { ...lesson, buoiHocId: 7 })).toBeUndefined();
    expect(
      firstClash([{ ...lesson, buoiHocId: null }], {
        ...lesson,
        buoiHocId: undefined,
        lopId: 1,
      }),
    ).toBeUndefined();
    const other = { ...lesson, lopId: 2, buoiHocId: 8 };
    expect(firstClash([lesson], other)).toEqual(lesson);
    expect(
      firstClash([lesson], { ...other, ngay: '2027-03-02' }),
    ).toBeUndefined();
  });

  it('a weekly lesson clashes only on the same weekday', () => {
    const own = {
      id: 1,
      lopId: 1,
      thu: 3,
      gioBatDau: '17:30',
      gioKetThuc: '19:00',
    };
    const target = { ...own, id: 2, lopId: 2, gioBatDau: '18:00' };
    expect(firstWeeklyClash([own], target)).toEqual(own);
    expect(firstWeeklyClash([own], { ...target, thu: 4 })).toBeUndefined();
    expect(
      firstWeeklyClash([own], { ...target, gioBatDau: '19:00' }),
    ).toBeUndefined();
  });
});

async function setup(
  testApp: Parameters<typeof adminSession>[0],
  connection: Parameters<typeof seedSchool>[0],
) {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'bl-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'bl-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'bl-ql-a',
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
    })
    .execute();
  const lopA2 = await idByMa(connection, 'eduLop', 'LOP-A2');
  const today = todayVn();
  const session = async (
    lopId: number,
    ngay: string,
    gioBatDau: string,
    gioKetThuc: string,
  ) => {
    await q
      .insertInto('eduBuoiHoc')
      .values({ lopId, ngay, gioBatDau, gioKetThuc })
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
  return { admin, hlvA, hlvB, managerA, ids, q, lopA2, today, session };
}

const reasonOf = async (response: Response) =>
  ((await response.json()) as { error?: { reason?: string } }).error?.reason;

test('a coach is not given a lesson at the time of another one, even in another branch, and the refusal names no class', async ({
  testApp,
  connection,
}) => {
  const { admin, managerA, hlvB, ids, q, lopA2, today, session } = await setup(
    testApp,
    connection,
  );
  // Coach B teaches class B (branch B) today from 17:30 to 19:00.
  const lessonB = await session(ids.lopB, today, '17:30', '19:00');
  const lessonA = await session(ids.lopA, today, '17:30', '19:00');
  const nextA = await session(lopA2, today, '19:00', '20:30');

  const refused = await post(managerA.session, '/buoiHoc/doiGiaoVien', {
    buoiHocId: lessonA,
    hlvId: hlvB.id,
  });
  expect(refused.status).toBe(400);
  const body = await refused.text();
  expect(JSON.parse(body).error).toMatchObject({
    reason: 'EDU_COACH_BUSY',
    metadata: { ngay: today, gioBatDau: '17:30', gioKetThuc: '19:00' },
  });
  // The manager of branch A does not learn which class of branch B it is.
  expect(body).not.toContain('Lớp Mẫu B1');
  expect(body).not.toContain('L-B1');
  expect(body).not.toContain('Cơ sở Mẫu B');

  // The same for an assistant.
  expect(
    await reasonOf(
      await post(admin, '/buoiHoc/troGiang/dat', {
        buoiHocId: lessonA,
        userId: hlvB.id,
        vaiTro: 'tro_giang',
      }),
    ),
  ).toBe('EDU_COACH_BUSY');

  // A lesson starting when the other ends is fine.
  expect(
    (
      await post(managerA.session, '/buoiHoc/doiGiaoVien', {
        buoiHocId: nextA,
        hlvId: hlvB.id,
      })
    ).status,
  ).toBe(200);

  // A cancelled lesson keeps nobody busy.
  await q
    .updateTable('eduBuoiHoc')
    .set({ trangThai: 'huy' })
    .where('id', '=', lessonB)
    .execute();
  expect(
    (
      await post(managerA.session, '/buoiHoc/doiGiaoVien', {
        buoiHocId: lessonA,
        hlvId: hlvB.id,
      })
    ).status,
  ).toBe(200);
});

test('the weekly timetable keeps a coach busy on a day that has no session yet', async ({
  testApp,
  connection,
}) => {
  const { managerA, hlvB, ids, q, today, session } = await setup(
    testApp,
    connection,
  );
  const tomorrow = addDays(today, 1);
  await q
    .insertInto('eduLopLich')
    .values({
      lopId: ids.lopB,
      thu: weekdayOf(tomorrow),
      gioBatDau: '08:00',
      gioKetThuc: '09:30',
    })
    .execute();
  const lessonA = await session(ids.lopA, tomorrow, '09:00', '10:30');
  expect(
    await reasonOf(
      await post(managerA.session, '/buoiHoc/doiGiaoVien', {
        buoiHocId: lessonA,
        hlvId: hlvB.id,
      }),
    ),
  ).toBe('EDU_COACH_BUSY');

  // A holiday of branch B: no lesson there that day.
  await q
    .insertInto('eduNgayNghi')
    .values({
      tuNgay: tomorrow,
      denNgay: tomorrow,
      coSoId: ids.coSoB,
      lyDo: 'Nghỉ lễ',
      trangThai: 'hieu_luc',
      nguoiTaoId: 'u1',
      taoLuc: new Date().toISOString(),
    })
    .execute();
  expect(
    (
      await post(managerA.session, '/buoiHoc/doiGiaoVien', {
        buoiHocId: lessonA,
        hlvId: hlvB.id,
      })
    ).status,
  ).toBe(200);
});

test('a student is not booked to make up a lesson at the time of their own class', async ({
  testApp,
  connection,
}) => {
  const { admin, ids, lopA2, today, session } = await setup(
    testApp,
    connection,
  );
  // Student A belongs to class A, which meets today from 17:30 to 19:00.
  await session(ids.lopA, today, '17:30', '19:00');
  const sameTime = await session(lopA2, today, '18:00', '19:30');
  const after = await session(lopA2, today, '19:00', '20:30');

  const refused = await post(admin, '/buoiHoc/themHocVienBu', {
    buoiHocId: sameTime,
    hocVienId: ids.hocVienA,
  });
  expect(refused.status).toBe(400);
  expect((await refused.json()).error).toMatchObject({
    reason: 'EDU_STUDENT_BUSY',
    metadata: { gioBatDau: '17:30', gioKetThuc: '19:00' },
  });
  expect(
    (
      await post(admin, '/buoiHoc/themHocVienBu', {
        buoiHocId: after,
        hocVienId: ids.hocVienA,
      })
    ).status,
  ).toBe(200);
  // Now booked from 19:00 to 20:30, the student is busy then too.
  const third = await session(lopA2, today, '20:00', '21:00');
  expect(
    await reasonOf(
      await post(admin, '/buoiHoc/themHocVienBu', {
        buoiHocId: third,
        hocVienId: ids.hocVienA,
      }),
    ),
  ).toBe('EDU_STUDENT_BUSY');
});

test('the make-up of a postponed lesson keeps the coach and the students out of their other lessons', async ({
  testApp,
  connection,
}) => {
  const { admin, hlvA, ids, q, lopA2, today, session } = await setup(
    testApp,
    connection,
  );
  const lessonA = await session(ids.lopA, today, '17:30', '19:00');
  await q
    .updateTable('eduBuoiHoc')
    .set({ hlvId: hlvA.id })
    .where('id', '=', lessonA)
    .execute();
  const day = addDays(today, 2);
  // Coach A also teaches class A2 that day at 09:00.
  const other = await session(lopA2, day, '09:00', '10:30');
  await q
    .updateTable('eduBuoiHoc')
    .set({ hlvId: hlvA.id })
    .where('id', '=', other)
    .execute();
  const postpone = (gioBatDau: string, gioKetThuc: string) =>
    post(admin, '/buoiHoc/hoanHuy', {
      buoiHocId: lessonA,
      loai: 'hoan',
      lyDo: 'Sửa chữa trung tâm',
      buoiBu: { ngay: day, gioBatDau, gioKetThuc },
    });
  expect(await reasonOf(await postpone('10:00', '11:30'))).toBe(
    'EDU_COACH_BUSY',
  );
  // Refused as a whole: the lesson is still planned.
  const row = await q
    .selectFrom('eduBuoiHoc')
    .select('trangThai')
    .where('id', '=', lessonA)
    .executeTakeFirstOrThrow();
  expect(row.trangThai).toBe('du_kien');

  // The student of class A is booked to make up a lesson of A2 that day at 14:00.
  const afternoon = await session(lopA2, day, '14:00', '15:30');
  expect(
    (
      await post(admin, '/buoiHoc/themHocVienBu', {
        buoiHocId: afternoon,
        hocVienId: ids.hocVienA,
      })
    ).status,
  ).toBe(200);
  await q
    .updateTable('eduBuoiHoc')
    .set({ hlvId: null })
    .where('id', '=', afternoon)
    .execute();
  expect(await reasonOf(await postpone('15:00', '16:30'))).toBe(
    'EDU_STUDENT_BUSY',
  );
  expect((await postpone('10:30', '12:00')).status).toBe(200);
});

test('a weekly extra lesson is refused at the time of the class of the student', async ({
  testApp,
  connection,
}) => {
  const { managerA, ids, q, lopA2, today } = await setup(testApp, connection);
  const thu = weekdayOf(today);
  await q
    .insertInto('eduLopLich')
    .values({ lopId: ids.lopA, thu, gioBatDau: '17:30', gioKetThuc: '19:00' })
    .execute();
  const slot = async (gioBatDau: string, gioKetThuc: string) => {
    await q
      .insertInto('eduLopLich')
      .values({ lopId: lopA2, thu, gioBatDau, gioKetThuc })
      .execute();
    return Number(
      (
        await q
          .selectFrom('eduLopLich')
          .select('id')
          .where('lopId', '=', lopA2)
          .where('gioBatDau', '=', gioBatDau)
          .executeTakeFirstOrThrow()
      ).id,
    );
  };
  const clashing = await slot('18:30', '20:00');
  const after = await slot('19:00', '20:30');
  const add = (lopLichId: number) =>
    post(managerA.session, '/hocVien/caThem/them', {
      hocVienId: ids.hocVienA,
      lopLichId,
      tuNgay: today,
    });
  expect(await reasonOf(await add(clashing))).toBe('EDU_STUDENT_BUSY');
  expect((await add(after)).status).toBe(200);
  // The extra lesson now counts too.
  expect(await reasonOf(await add(clashing))).toBe('EDU_STUDENT_BUSY');
});
