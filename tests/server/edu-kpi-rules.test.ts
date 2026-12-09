import { describe, expect, it } from 'vitest';

import {
  COUNTED_STATUSES,
  computeKpi,
  monthsFrom,
  type MonthlyPresence,
} from '../../server/edu/kpi.js';

const row = (
  hocVienId: number,
  thang: string,
  dau: string,
  cuoi = dau,
): MonthlyPresence => ({ hocVienId, thang, dau, cuoi });

const byMonth = (rows: readonly MonthlyPresence[], today: string) =>
  Object.fromEntries(computeKpi(rows, today).map((m) => [m.thang, m]));

describe('retention figures of a month', () => {
  it('counts only sessions that count toward a term: a trial or a gifted session is not one', () => {
    expect(COUNTED_STATUSES).toEqual(['co_mat', 'hoc_bu']);
  });

  it('gives the first month with data no "new" and no retention, so nobody looks new by accident', () => {
    const months = byMonth(
      [row(1, '2026-01', '2026-01-10'), row(2, '2026-01', '2026-01-12')],
      '2026-03-15',
    );
    expect(months['2026-01']).toMatchObject({
      dangHoc: 2,
      moi: null,
      giuChan: null,
    });
  });

  it('counts a student new in the month of their first session, and retention over the month before', () => {
    const months = byMonth(
      [
        row(1, '2026-01', '2026-01-10'),
        row(2, '2026-01', '2026-01-12'),
        row(1, '2026-02', '2026-02-07'),
        row(3, '2026-02', '2026-02-09'),
      ],
      '2026-02-28',
    );
    expect(months['2026-02']).toMatchObject({
      dangHoc: 2,
      moi: 1,
      giuChan: 50,
    });
  });

  it('counts a student as left only when more than 30 days passed without a session after the last one', () => {
    const rows = [
      row(1, '2026-01', '2026-01-05', '2026-01-28'),
      row(1, '2026-03', '2026-03-10'),
    ];
    // 01-28 to 03-10 is 41 days: left in January, back in March but not new.
    const months = byMonth(rows, '2026-06-30');
    expect(months['2026-01']).toMatchObject({ roi: 1, chuaChot: 0 });
    expect(months['2026-03']).toMatchObject({ moi: 0, roi: 1 });
    // 01-28 to 02-27 is exactly 30 days: the student came back inside the window, so did not leave.
    const kept = byMonth(
      [
        row(1, '2026-01', '2026-01-05', '2026-01-28'),
        row(1, '2026-02', '2026-02-27'),
      ],
      '2026-02-28',
    );
    expect(kept['2026-01']).toMatchObject({ roi: 0 });
  });

  it('keeps a student who may still come back as "not settled" until 30 days passed', () => {
    const rows = [
      row(1, '2026-01', '2026-01-05'),
      row(1, '2026-02', '2026-02-20'),
    ];
    expect(byMonth(rows, '2026-03-10')['2026-02']).toMatchObject({
      roi: 0,
      chuaChot: 1,
    });
    // 02-20 plus 30 days is 03-22.
    expect(byMonth(rows, '2026-03-22')['2026-02']).toMatchObject({
      roi: 1,
      chuaChot: 0,
    });
  });

  it('rolls over a year boundary and lists the months without any session', () => {
    expect(monthsFrom('2025-11', '2026-02')).toEqual([
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
    ]);
    const months = byMonth([row(1, '2025-12', '2025-12-30')], '2026-02-10');
    expect(months['2026-01']).toMatchObject({ dangHoc: 0, giuChan: 0 });
  });

  it('answers nothing for a register with no session', () => {
    expect(computeKpi([], '2026-02-10')).toEqual([]);
  });
});
