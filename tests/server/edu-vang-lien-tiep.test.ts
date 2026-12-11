import { describe, expect, it } from 'vitest';

import {
  computeCareQueue,
  type QueueInput,
  type QueueTalk,
} from '../../server/edu/cham-soc-queue.js';
import {
  recentDays,
  summarizeAttendance,
  type AttendanceMark,
} from '../../server/edu/vang-lien-tiep.js';

// V-11: who has missed the last two days of class, and who has not been seen for three weeks of teaching.

const TODAY = '2027-02-26';
const present = (ngay: string): AttendanceMark => ({
  ngay,
  trangThai: 'co_mat',
  tuLark: false,
});
const absent = (ngay: string, tuLark = false): AttendanceMark => ({
  ngay,
  trangThai: 'vang_co_phep',
  tuLark,
});

describe('the attendance of a student by day', () => {
  it('counts a day once, present winning over absent', () => {
    const marks = [
      present('2027-02-08'),
      absent('2027-02-15'),
      present('2027-02-15'),
      absent('2027-02-22'),
      absent('2027-02-22'),
    ];
    expect(recentDays(marks, 5)).toEqual([
      { ngay: '2027-02-08', loai: 'co_mat' },
      { ngay: '2027-02-15', loai: 'co_mat' },
      { ngay: '2027-02-22', loai: 'vang' },
    ]);
    expect(summarizeAttendance(marks, [], TODAY).vangLienTiep).toBe(1);
  });

  it('keeps the last five days only', () => {
    const marks = ['01', '02', '03', '04', '05', '06', '07'].map((d) =>
      present(`2027-02-${d}`),
    );
    expect(recentDays(marks, 5).map((d) => d.ngay.slice(-2))).toEqual([
      '03',
      '04',
      '05',
      '06',
      '07',
    ]);
  });

  it('shows an absence read from Lark in grey and does not count it', () => {
    const marks = [
      present('2027-02-08'),
      absent('2027-02-15', true),
      absent('2027-02-22', true),
    ];
    expect(recentDays(marks, 5).map((d) => d.loai)).toEqual([
      'co_mat',
      'khong_ro',
      'khong_ro',
    ]);
    expect(summarizeAttendance(marks, [], TODAY).vangLienTiep).toBe(0);
  });

  it('counts the absences in a row and says which day was the latest', () => {
    const summary = summarizeAttendance(
      [present('2027-02-08'), absent('2027-02-15'), absent('2027-02-22')],
      [],
      TODAY,
    );
    expect(summary).toMatchObject({
      vangLienTiep: 2,
      ngayVangCuoi: '2027-02-22',
      lauKhongDen: null,
    });
  });

  it('says a student has not been seen when the class went on without them for three weeks', () => {
    const marks = [present('2027-02-01'), absent('2027-02-08')];
    const taught = ['2027-02-01', '2027-02-08', '2027-02-15', '2027-02-22'];
    expect(summarizeAttendance(marks, taught, TODAY).lauKhongDen).toBe(
      '2027-02-22',
    );
  });

  it('does not say so over a holiday, when no class was held', () => {
    const marks = [present('2027-02-01')];
    expect(
      summarizeAttendance(marks, ['2027-02-01', '2027-02-24'], TODAY)
        .lauKhongDen,
    ).toBeNull();
  });
});

const empty: QueueInput = {
  contacts: [],
  students: [{ id: 5, coSoId: 1, trangThai: 'dang_hoc', soBuoiConLai: 9 }],
  talks: [],
  parentsOf: new Map(),
  absences: new Map(),
  firstDay: new Map(),
  leftDay: new Map(),
  told: new Map(),
  reviews: [],
};
const NOW = new Date(`${TODAY}T03:00:00Z`);
const queue = (marks: AttendanceMark[], input: Partial<QueueInput> = {}) =>
  computeCareQueue(
    {
      ...empty,
      attendance: new Map([[5, summarizeAttendance(marks, [], TODAY)]]),
      ...input,
    },
    NOW,
  ).map((item) => `${item.tinHieu}:${item.ngay}`);
const talk = (ngay: string): QueueTalk => ({
  lienHeId: null,
  phuHuynhId: null,
  hocVienId: 5,
  chieu: 'di',
  ngay,
  henLai: null,
  ketQua: 'lien_lac_duoc',
});

describe('the care queue and absences', () => {
  const two = [absent('2027-02-15'), absent('2027-02-22')];

  it('makes one card for two days missed in a row, also when the student is often absent', () => {
    expect(
      queue([absent('2027-02-08'), ...two], { absences: new Map([[5, 3]]) }),
    ).toEqual(['vang_lien_tiep:2027-02-22']);
  });

  it('makes none after one day, or once the student came again', () => {
    expect(queue([present('2027-02-15'), absent('2027-02-22')])).toEqual([]);
    expect(queue([...two, present('2027-02-24')])).toEqual([]);
  });

  it('closes with a talk and opens again at the next absence', () => {
    const talks = [talk('2027-02-23')];
    expect(queue(two, { talks })).toEqual([]);
    expect(queue([...two, absent('2027-02-25')], { talks })).toEqual([
      'vang_lien_tiep:2027-02-25',
    ]);
  });

  it('dates "often absent" from the latest absence, so an old talk does not hide a new one', () => {
    const marks = [
      absent('2027-02-01'),
      absent('2027-02-08'),
      present('2027-02-15'),
      absent('2027-02-22'),
    ];
    const absences = new Map([[5, 3]]);
    expect(queue(marks, { absences, talks: [talk('2027-02-10')] })).toEqual([
      'vang_nhieu:2027-02-22',
    ]);
    expect(queue(marks, { absences, talks: [talk('2027-02-23')] })).toEqual([]);
  });
});
