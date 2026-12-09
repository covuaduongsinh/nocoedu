import { describe, expect, it } from 'vitest';

import {
  nextTermAmount,
  runOutDay,
  upcomingSessionDays,
  weekStart,
  weeklyBuckets,
} from '../../server/edu/du-bao-thu.js';

// D1-07: the run-out day and the weekly buckets, as pure rules. 2026-12-07 is a Monday.

const MONDAY_SLOT = { thu: 2, gioBatDau: '18:00' } as const;

describe('the sessions a class has to come', () => {
  it('follows the weekly timetable from tomorrow on, a class without timetable has none', () => {
    expect(
      upcomingSessionDays([MONDAY_SLOT], [], [], '2026-12-07', '2026-12-28'),
    ).toEqual(['2026-12-14', '2026-12-21', '2026-12-28']);
    expect(upcomingSessionDays([], [], [], '2026-12-07', '2026-12-28')).toEqual(
      [],
    );
  });

  it('counts a class that meets twice a week twice, in date order', () => {
    expect(
      upcomingSessionDays(
        [MONDAY_SLOT, { thu: 4, gioBatDau: '18:00' }],
        [],
        [],
        '2026-12-07',
        '2026-12-14',
      ),
    ).toEqual(['2026-12-09', '2026-12-14']);
  });

  it('skips a holiday and a postponed or cancelled session, and counts an existing session once', () => {
    const days = upcomingSessionDays(
      [MONDAY_SLOT],
      [
        // The same slot already created: counted once, not twice.
        { ngay: '2026-12-14', gioBatDau: '18:00', trangThai: 'du_kien' },
        // Postponed: its timetable slot is gone as well.
        { ngay: '2026-12-21', gioBatDau: '18:00', trangThai: 'hoan' },
        // A make-up session at another time stays.
        { ngay: '2026-12-23', gioBatDau: '17:00', trangThai: 'du_kien' },
      ],
      [{ tuNgay: '2026-12-28', denNgay: '2027-01-03' }],
      '2026-12-07',
      '2027-01-11',
    );
    expect(days).toEqual([
      '2026-12-14',
      '2026-12-23',
      '2027-01-04',
      '2027-01-11',
    ]);
  });

  it('counts a session of today only when it exists and has not been marked', () => {
    expect(
      upcomingSessionDays(
        [MONDAY_SLOT],
        [{ ngay: '2026-12-07', gioBatDau: '18:00', trangThai: 'du_kien' }],
        [],
        '2026-12-07',
        '2026-12-14',
      ),
    ).toEqual(['2026-12-07', '2026-12-14']);
    expect(
      upcomingSessionDays(
        [MONDAY_SLOT],
        [{ ngay: '2026-12-07', gioBatDau: '18:00', trangThai: 'da_diem_danh' }],
        [],
        '2026-12-07',
        '2026-12-14',
      ),
    ).toEqual(['2026-12-14']);
    // The timetable alone never adds today's slot: it may already have been taught.
    expect(
      upcomingSessionDays([MONDAY_SLOT], [], [], '2026-12-07', '2026-12-07'),
    ).toEqual([]);
  });
});

describe('the run-out day', () => {
  const days = ['2026-12-14', '2026-12-21', '2026-12-28'];

  it('is the day of the last session the student still has', () => {
    expect(runOutDay(1, days)).toEqual({
      trangThai: 'co_ngay',
      ngay: '2026-12-14',
    });
    expect(runOutDay(3, days)).toEqual({
      trangThai: 'co_ngay',
      ngay: '2026-12-28',
    });
  });

  it('is overdue at zero or below, null without a timetable, far when it is past the horizon', () => {
    expect(runOutDay(0, days).trangThai).toBe('qua_han');
    expect(runOutDay(-2, days).trangThai).toBe('qua_han');
    expect(runOutDay(5, []).trangThai).toBe('khong_lich');
    expect(runOutDay(4, days).trangThai).toBe('xa');
    expect(runOutDay(4, days).ngay).toBeNull();
  });
});

describe('the weeks', () => {
  it('start on Monday, a Sunday belongs to the week before', () => {
    expect(weekStart('2026-12-07')).toBe('2026-12-07');
    expect(weekStart('2026-12-10')).toBe('2026-12-07');
    expect(weekStart('2026-12-13')).toBe('2026-12-07');
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
  });

  it('count students and money per week, and a week without a known price is told apart', () => {
    const buckets = weeklyBuckets(
      [
        { ngay: '2026-12-08', soTien: 3_000_000 },
        { ngay: '2026-12-13', soTien: 2_500_000 },
        { ngay: '2026-12-15', soTien: null },
        // Past the five weeks asked for.
        { ngay: '2027-02-01', soTien: 1 },
      ],
      '2026-12-10',
      5,
    );
    expect(buckets).toHaveLength(5);
    expect(buckets[0]).toEqual({
      tuan: '2026-12-07',
      soHocVien: 2,
      duKienThu: 5_500_000,
      chuaCoGia: 0,
    });
    expect(buckets[1]).toEqual({
      tuan: '2026-12-14',
      soHocVien: 1,
      duKienThu: 0,
      chuaCoGia: 1,
    });
    expect(buckets.reduce((sum, week) => sum + week.soHocVien, 0)).toBe(3);
  });

  it('a month of five weeks has five buckets', () => {
    // 2026-12 has Mondays on the 7th, 14th, 21st, 28th.
    expect(weeklyBuckets([], '2026-12-01', 5).map((week) => week.tuan)).toEqual(
      ['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'],
    );
  });
});

describe('the money of the next term', () => {
  it('is what the latest instalment package still owes while it is not paid in full', () => {
    expect(
      nextTermAmount(
        { thanhTien: 5_500_000, tienSach: 0, chiaDot: true, daThu: 3_000_000 },
        { thanhTien: 5_500_000 },
      ),
    ).toBe(2_500_000);
  });

  it('is the price of the latest package that has one once it is paid, and nothing for a Lark package of price 0', () => {
    expect(
      nextTermAmount(
        { thanhTien: 5_500_000, tienSach: 0, chiaDot: true, daThu: 5_500_000 },
        { thanhTien: 5_500_000 },
      ),
    ).toBe(5_500_000);
    expect(
      nextTermAmount(
        { thanhTien: 0, tienSach: 0, chiaDot: false, daThu: 0 },
        null,
      ),
    ).toBeNull();
    expect(nextTermAmount(null, null)).toBeNull();
  });
});
