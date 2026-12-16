import { describe, expect, it } from 'vitest';

import {
  bucketOf,
  computeBacklog,
  computeConversion,
  computeWorkload,
  daysBetween,
  stageOf,
  vnDayOf,
} from '../../server/edu/tuyen-sinh-sau.js';

// The pure rules of the deeper admissions reports (G4). Every value is made up.

describe('days and Vietnam days', () => {
  it('counts whole days and refuses a backwards or unreadable pair', () => {
    expect(daysBetween('2026-12-01', '2026-12-01')).toBe(0);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2026-02-28', '2026-03-01')).toBe(1);
    expect(daysBetween('2026-12-02', '2026-12-01')).toBeNull();
    expect(daysBetween('', '2026-12-01')).toBeNull();
    expect(daysBetween('2026-12-01', 'khong-phai-ngay')).toBeNull();
  });

  it('moves an instant to the Vietnam calendar day around midnight', () => {
    // 16:59 UTC is 23:59 in Vietnam; 17:00 UTC is already the next day.
    expect(vnDayOf(new Date('2026-12-15T16:59:59Z'))).toBe('2026-12-15');
    expect(vnDayOf(new Date('2026-12-15T17:00:00Z'))).toBe('2026-12-16');
    expect(vnDayOf('2026-12-31T20:00:00Z')).toBe('2027-01-01');
    expect(vnDayOf(null)).toBeNull();
    expect(vnDayOf('')).toBeNull();
    expect(vnDayOf('rac')).toBeNull();
  });
});

describe('time from contact to student', () => {
  const contact = (patch: object) => ({
    thang: '2026-12',
    coSoId: 1,
    ngayTao: '2026-12-01',
    trangThai: 'da_chot',
    chuyenDoiLuc: null,
    ...patch,
  });

  it('averages the known days and counts an enrolled contact without a day as unknown', () => {
    const rows = computeConversion([
      contact({ chuyenDoiLuc: new Date('2026-12-03T05:00:00Z') }), // 2 days
      contact({ chuyenDoiLuc: new Date('2026-12-06T05:00:00Z') }), // 5 days
      contact({ trangThai: 'da_chot' }), // enrolled, imported earlier: unknown
      contact({ trangThai: 'moi' }), // still open: not unknown
    ]);
    expect(rows).toEqual([
      {
        thang: '2026-12',
        coSoId: 1,
        lienHe: 4,
        daChuyenDoi: 2,
        trungBinhNgay: 3.5,
        khongRo: 1,
      },
    ]);
  });

  it('leaves the average empty when nobody has a day, and never guesses', () => {
    const [row] = computeConversion([contact({}), contact({})]);
    expect(row).toMatchObject({
      daChuyenDoi: 0,
      trungBinhNgay: null,
      khongRo: 2,
    });
  });

  it('counts a conversion before the arrival day as unknown, and uses the Vietnam day at midnight', () => {
    const rows = computeConversion([
      contact({ chuyenDoiLuc: new Date('2026-11-30T05:00:00Z') }), // before arrival
      // 17:30 UTC on 1 December is 00:30 on 2 December in Vietnam: one day after arrival.
      contact({ chuyenDoiLuc: new Date('2026-12-01T17:30:00Z') }),
    ]);
    expect(rows[0]).toMatchObject({
      daChuyenDoi: 2,
      trungBinhNgay: 1,
      khongRo: 1,
    });
  });

  it('keeps months and branches apart', () => {
    const rows = computeConversion([
      contact({}),
      contact({ coSoId: 2 }),
      contact({ thang: '2026-11', ngayTao: '2026-11-30' }),
    ]);
    expect(rows).toHaveLength(3);
  });
});

describe('backlog by stage and age', () => {
  const open = (patch: object) => ({
    coSoId: 1,
    ngayTao: '2026-12-10',
    trangThai: 'moi',
    daGoi: false,
    daHen: false,
    daDen: false,
    ...patch,
  });

  it('derives the furthest stage reached', () => {
    expect(stageOf(open({}))).toBe('moi');
    expect(stageOf(open({ daGoi: true }))).toBe('daGoi');
    expect(stageOf(open({ trangThai: 'dang_cham_soc' }))).toBe('daGoi');
    expect(stageOf(open({ trangThai: 'hen_hoc_thu' }))).toBe('daHen');
    expect(stageOf(open({ daHen: true, daGoi: true }))).toBe('daHen');
    expect(stageOf(open({ daDen: true, daHen: true }))).toBe('daDen');
  });

  it('puts the edges of the age buckets on the right side', () => {
    const today = '2026-12-31';
    expect(bucketOf('2026-12-31', today)).toBe('d0_7');
    expect(bucketOf('2026-12-24', today)).toBe('d0_7'); // 7 days
    expect(bucketOf('2026-12-23', today)).toBe('d8_30'); // 8 days
    expect(bucketOf('2026-12-01', today)).toBe('d8_30'); // 30 days
    expect(bucketOf('2026-11-30', today)).toBe('d31_90'); // 31 days
    expect(bucketOf('2026-10-02', today)).toBe('d31_90'); // 90 days
    expect(bucketOf('2026-10-01', today)).toBe('d91'); // 91 days
    // A day in the future counts as new; an unreadable day is in no bucket.
    expect(bucketOf('2027-01-05', today)).toBe('d0_7');
    expect(bucketOf('', today)).toBeNull();
  });

  it('counts only open contacts, by branch and stage, and ignores one with an unreadable day', () => {
    const rows = computeBacklog(
      [
        open({}),
        open({ ngayTao: '2026-09-01' }),
        open({ daGoi: true, coSoId: 2 }),
        open({ trangThai: 'da_chot' }),
        open({ trangThai: 'khong_chot' }),
        open({ ngayTao: '' }),
      ],
      '2026-12-16',
    );
    expect(rows).toEqual([
      {
        coSoId: 1,
        giaiDoan: 'moi',
        d0_7: 1,
        d8_30: 0,
        d31_90: 0,
        d91: 1,
        tong: 2,
      },
      {
        coSoId: 2,
        giaiDoan: 'daGoi',
        d0_7: 1,
        d8_30: 0,
        d31_90: 0,
        d91: 0,
        tong: 1,
      },
    ]);
  });
});

describe('workload by person', () => {
  it('counts open contacts, open tasks and late tasks, and shows work nobody owns', () => {
    const rows = computeWorkload(
      [
        { nguoiPhuTrachId: 'a', trangThai: 'moi' },
        { nguoiPhuTrachId: 'a', trangThai: 'hen_hoc_thu' },
        { nguoiPhuTrachId: 'a', trangThai: 'da_chot' },
        { nguoiPhuTrachId: null, trangThai: 'dang_cham_soc' },
      ],
      [
        { nguoiDuocGiaoId: 'a', trangThai: 'mo', hanXuLy: '2026-12-15' }, // late
        { nguoiDuocGiaoId: 'a', trangThai: 'mo', hanXuLy: '2026-12-16' }, // the deadline day is not late
        { nguoiDuocGiaoId: 'a', trangThai: 'xong', hanXuLy: '2026-12-01' },
        { nguoiDuocGiaoId: 'b', trangThai: 'mo', hanXuLy: null },
      ],
      '2026-12-16',
    );
    expect(rows).toEqual([
      { nguoiId: 'a', lienHeDangPhuTrach: 2, viecMo: 2, viecQuaHan: 1 },
      { nguoiId: 'b', lienHeDangPhuTrach: 0, viecMo: 1, viecQuaHan: 0 },
      { nguoiId: null, lienHeDangPhuTrach: 1, viecMo: 0, viecQuaHan: 0 },
    ]);
  });
});
