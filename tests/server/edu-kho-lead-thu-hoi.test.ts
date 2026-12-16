import { describe, expect, it } from 'vitest';

import { leadsToRecall } from '../../server/edu/kho-lead.js';

// The automatic recall of idle leads (G5): the pure rule. Every value is made up.

const lead = (id: number, patch: object = {}) => ({
  id,
  trangThai: 'dang_cham_soc',
  nguoiPhuTrachId: 'u1',
  // Noon in Vietnam on 1 December.
  phuTrachLuc: new Date('2026-12-01T05:00:00Z'),
  ...patch,
});

describe('which leads the recall puts back', () => {
  const today = '2026-12-31';

  it('puts back a lead idle for MORE than the days, never one exactly at the limit', () => {
    // Taken 1 December: on 31 December it has been 30 days.
    expect(leadsToRecall([lead(1)], new Map(), today, 30)).toEqual([]);
    expect(leadsToRecall([lead(1)], new Map(), today, 29)).toEqual([1]);
  });

  it('counts the idle days from the later of the taking and the last logged talk', () => {
    const talks = new Map([[1, '2026-12-20']]);
    expect(leadsToRecall([lead(1)], talks, today, 10)).toEqual([1]);
    expect(leadsToRecall([lead(1)], talks, today, 11)).toEqual([]);
    // A talk before the taking does not make it fresher than the taking.
    expect(
      leadsToRecall([lead(1)], new Map([[1, '2026-11-01']]), today, 29),
    ).toEqual([1]);
  });

  it('uses the Vietnam day of the taking at midnight', () => {
    // 17:30 UTC on 30 November is 00:30 on 1 December in Vietnam: the same day as noon on 1 December.
    const early = lead(2, { phuTrachLuc: new Date('2026-11-30T17:30:00Z') });
    expect(leadsToRecall([early], new Map(), today, 29)).toEqual([2]);
    expect(leadsToRecall([early], new Map(), today, 30)).toEqual([]);
  });

  it('leaves alone a lead with a trial booked, a closed one, one nobody has and one that cannot be dated', () => {
    const rows = [
      lead(1, { trangThai: 'hen_hoc_thu' }),
      lead(2, { trangThai: 'da_chot' }),
      lead(3, { trangThai: 'khong_chot' }),
      lead(4, { nguoiPhuTrachId: null }),
      lead(5, { phuTrachLuc: null }),
      lead(6, { phuTrachLuc: 'khong-phai-ngay' }),
      lead(7, { trangThai: 'moi' }),
    ];
    expect(leadsToRecall(rows, new Map(), today, 5)).toEqual([7]);
  });

  it('does nothing without a usable number of days', () => {
    for (const days of [0, -3, 1.5, Number.NaN])
      expect(leadsToRecall([lead(1)], new Map(), today, days)).toEqual([]);
  });

  it('puts back at most the limit, the longest idle first, whatever the input order', () => {
    const rows = [
      lead(9, { phuTrachLuc: new Date('2026-12-10T05:00:00Z') }),
      lead(8, { phuTrachLuc: new Date('2026-12-02T05:00:00Z') }),
      lead(7, { phuTrachLuc: new Date('2026-12-02T05:00:00Z') }),
      lead(6, { phuTrachLuc: new Date('2026-12-05T05:00:00Z') }),
    ];
    expect(leadsToRecall(rows, new Map(), today, 5, 3)).toEqual([7, 8, 6]);
    expect(leadsToRecall(rows, new Map(), today, 5, 0)).toEqual([]);
    expect(leadsToRecall([...rows].reverse(), new Map(), today, 5, 3)).toEqual([
      7, 8, 6,
    ]);
  });
});
