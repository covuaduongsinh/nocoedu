import { describe, expect, it } from 'vitest';

import {
  compareEvents,
  mergeTimeline,
  momentOf,
  type TimelineEvent,
} from '../../server/edu/dong-thoi-gian.js';

const event = (patch: Partial<TimelineEvent>): TimelineEvent => ({
  khoa: 'cham_soc:1',
  loai: 'cham_soc',
  ngay: '2026-12-01',
  gio: null,
  thuTu: 0,
  chiTiet: {},
  ...patch,
});

describe('the timeline of a contact', () => {
  it('puts the newest day first, then the latest moment, then the larger key', () => {
    const a = event({ khoa: 'cham_soc:1', ngay: '2026-12-01', thuTu: 5 });
    const b = event({ khoa: 'viec:2', loai: 'viec', ngay: '2026-12-03' });
    const c = event({ khoa: 'cham_soc:3', ngay: '2026-12-01', thuTu: 9 });
    const d = event({
      khoa: 'trang_thai:4',
      loai: 'trang_thai',
      ngay: '2026-12-01',
      thuTu: 9,
    });
    expect([a, b, c, d].sort(compareEvents).map((e) => e.khoa)).toEqual([
      'viec:2',
      'trang_thai:4',
      'cham_soc:3',
      'cham_soc:1',
    ]);
  });

  it('counts every kind and filters by one without changing the counts', () => {
    const sources = [
      [event({ khoa: 'tao:1', loai: 'tao' })],
      [event({ khoa: 'cham_soc:1' }), event({ khoa: 'cham_soc:2' })],
      [],
    ];
    const all = mergeTimeline(sources);
    expect(all.events).toHaveLength(3);
    expect(all.counts).toEqual({
      tao: 1,
      cham_soc: 2,
      hoc_thu: 0,
      viec: 0,
      trang_thai: 0,
    });
    const care = mergeTimeline(sources, 'cham_soc');
    expect(care.events).toHaveLength(2);
    expect(care.counts).toEqual(all.counts);
  });

  it('reads a stored moment from a date or an ISO text and gives 0 for anything else', () => {
    expect(momentOf(new Date('2026-12-01T00:00:00Z'))).toBe(
      Date.parse('2026-12-01T00:00:00Z'),
    );
    expect(momentOf('2026-12-01T00:00:00Z')).toBe(
      Date.parse('2026-12-01T00:00:00Z'),
    );
    expect(momentOf('khong phai ngay')).toBe(0);
    expect(momentOf(null)).toBe(0);
  });
});
