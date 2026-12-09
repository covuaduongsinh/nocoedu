import { describe, expect, it } from 'vitest';

import {
  renewalCounts,
  usedUpPackages,
  type PackageFact,
} from '../../server/edu/tai-tuc.js';

// D1-03b: the definitions of the renewal rate, as pure rules.

let nextId = 1;
const pack = (extra: Partial<PackageFact>): PackageFact => ({
  goiHocId: nextId,
  hocVienId: 1,
  ngayMua: '2026-09-01',
  thuTu: nextId++,
  loai: 'mua',
  hieuLuc: true,
  conLai: 0,
  ngayHet: '2026-10-10',
  coSoId: 1,
  ...extra,
});

const TODAY = '2026-12-09';
const outcomes = (facts: PackageFact[], today = TODAY) =>
  usedUpPackages(facts, today).map((row) => `${row.thang}:${row.ketQua}`);

describe('the renewal rate', () => {
  it('counts a next package bought at most 30 days after the last session, the boundary day included', () => {
    const base = pack({ ngayHet: '2026-10-01' });
    expect(
      outcomes([
        base,
        pack({ ngayMua: '2026-10-31', conLai: 5, ngayHet: null }),
      ]),
    ).toEqual(['2026-10:tai_tuc']);
    expect(
      outcomes([
        base,
        pack({ ngayMua: '2026-11-01', conLai: 5, ngayHet: null }),
      ]),
    ).toEqual(['2026-10:roi']);
  });

  it('counts a package bought before the last one ran out: the parent was in time', () => {
    expect(
      outcomes([
        pack({ ngayMua: '2026-09-01', ngayHet: '2026-10-20' }),
        pack({ ngayMua: '2026-10-01', conLai: 8, ngayHet: null }),
      ]),
    ).toEqual(['2026-10:tai_tuc']);
  });

  it('keeps a package that is not used up out of the count', () => {
    expect(outcomes([pack({ conLai: 3, ngayHet: '2026-10-10' })])).toEqual([]);
    expect(outcomes([pack({ conLai: 0, ngayHet: null })])).toEqual([]);
  });

  it('ignores a package carried over from Lark, a manual adjustment and a cancelled package', () => {
    const carried = pack({ loai: 'chuyen_so_du' });
    const adjustment = pack({ loai: 'dieu_chinh' });
    const cancelled = pack({ hieuLuc: false });
    expect(outcomes([carried, adjustment, cancelled])).toEqual([]);
    // They are no "next package" either: the used-up package is lost, not renewed by a carried-over balance.
    expect(
      outcomes([
        pack({ ngayHet: '2026-10-01' }),
        pack({ loai: 'chuyen_so_du', ngayMua: '2026-10-05', conLai: 4 }),
        pack({ hieuLuc: false, ngayMua: '2026-10-06', conLai: 4 }),
      ]),
    ).toEqual(['2026-10:roi']);
  });

  it('puts a package that is not renewed yet apart while the 30 days are not over', () => {
    // Last session 2026-12-01: the window runs to 2026-12-31, today is 2026-12-09.
    expect(outcomes([pack({ ngayHet: '2026-12-01' })])).toEqual([
      '2026-12:chua_chot',
    ]);
    // On the last day of the window it is still open, the day after it is lost.
    expect(outcomes([pack({ ngayHet: '2026-11-09' })], '2026-12-09')).toEqual([
      '2026-11:chua_chot',
    ]);
    expect(outcomes([pack({ ngayHet: '2026-11-09' })], '2026-12-10')).toEqual([
      '2026-11:roi',
    ]);
    // Already renewed inside the window: renewed, not "not settled".
    expect(
      outcomes([
        pack({ ngayHet: '2026-12-01' }),
        pack({ ngayMua: '2026-12-05', conLai: 9, ngayHet: null }),
      ]),
    ).toEqual(['2026-12:tai_tuc']);
  });

  it('follows each student on their own and the packages in the order they were bought', () => {
    const facts = [
      pack({ hocVienId: 1, ngayMua: '2026-09-01', ngayHet: '2026-10-05' }),
      pack({ hocVienId: 1, ngayMua: '2026-10-20', ngayHet: '2026-11-20' }),
      pack({ hocVienId: 1, ngayMua: '2026-11-25', conLai: 7, ngayHet: null }),
      // Another student's package never renews this one.
      pack({ hocVienId: 2, ngayMua: '2026-09-01', ngayHet: '2026-10-05' }),
    ];
    expect(outcomes(facts).sort()).toEqual([
      '2026-10:roi',
      '2026-10:tai_tuc',
      '2026-11:tai_tuc',
    ]);
  });

  it('works the rate out of the settled packages only, with one decimal, and gives none when nothing is settled', () => {
    const rows = [
      { thang: '2026-10', coSoId: 1, ketQua: 'tai_tuc' as const },
      { thang: '2026-10', coSoId: 1, ketQua: 'tai_tuc' as const },
      { thang: '2026-10', coSoId: 1, ketQua: 'roi' as const },
      { thang: '2026-10', coSoId: 1, ketQua: 'chua_chot' as const },
    ];
    expect(renewalCounts(rows)).toEqual({
      dungHet: 4,
      taiTuc: 2,
      chuaChot: 1,
      tiLe: 66.7,
    });
    expect(renewalCounts([])).toEqual({
      dungHet: 0,
      taiTuc: 0,
      chuaChot: 0,
      tiLe: null,
    });
    expect(
      renewalCounts([{ thang: '2026-12', coSoId: 1, ketQua: 'chua_chot' }])
        .tiLe,
    ).toBeNull();
  });

  it('counts an instalment package once: its instalments are no next package', () => {
    // One package row (a 40 paid in two instalments) used up, followed by nothing: lost, not "renewed" by itself.
    expect(outcomes([pack({})])).toEqual(['2026-10:roi']);
  });
});
