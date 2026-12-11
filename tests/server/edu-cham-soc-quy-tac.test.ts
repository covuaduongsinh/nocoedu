import { describe, expect, it } from 'vitest';

import {
  computeCareQueue,
  type CareSignal,
  type QueueInput,
} from '../../server/edu/cham-soc-queue.js';
import {
  nextContactStatus,
  TuongTacGhiInput,
  checkTuongTac,
} from '../../server/edu/tuong-tac.js';
import { INTAKE_ACTOR } from '../../server/edu/tiep-nhan.js';
import { addDays } from '../../server/edu/so-du.js';

// V-10: what each result of a talk does to each piece of care work. Every id is made up.

const DAY = '2026-03-10';
const at = (day: string) => new Date(`${day}T03:00:00Z`);

const empty: QueueInput = {
  contacts: [],
  students: [],
  talks: [],
  parentsOf: new Map(),
  absences: new Map(),
  firstDay: new Map(),
  leftDay: new Map(),
  told: new Map(),
  reviews: [],
};
const student = (id: number, over: Record<string, unknown> = {}) => ({
  id,
  coSoId: 1,
  trangThai: 'dang_hoc',
  soBuoiConLai: 10,
  ...over,
});
type Talk = QueueInput['talks'][number];
const talk = (over: Partial<Talk> = {}): Talk => ({
  id: 1,
  lienHeId: null,
  phuHuynhId: null,
  hocVienId: null,
  chieu: 'di',
  ketQua: 'lien_lac_duoc',
  loai: 'cham_soc',
  ngay: DAY,
  henLai: null,
  ...over,
});

/** For each signal: an input that raises it on `DAY` and for some weeks after, and the subject of a talk. */
const SIGNALS: Partial<
  Record<CareSignal, { input: QueueInput; about: Partial<Talk> }>
> = {
  lead_moi: {
    input: {
      ...empty,
      contacts: [
        { id: 1, coSoId: 1, trangThai: 'moi', ngayTao: DAY, ngayNhac: null },
      ],
    },
    about: { lienHeId: 1 },
  },
  lead_den_hen: {
    input: {
      ...empty,
      contacts: [
        {
          id: 1,
          coSoId: 1,
          trangThai: 'dang_cham_soc',
          ngayTao: '2026-02-01',
          ngayNhac: DAY,
        },
      ],
    },
    about: { lienHeId: 1 },
  },
  vang_nhieu: {
    input: {
      ...empty,
      students: [student(1)],
      absences: new Map([[1, 3]]),
    },
    about: { hocVienId: 1 },
  },
  hv_moi: {
    input: {
      ...empty,
      students: [student(1)],
      firstDay: new Map([[1, DAY]]),
    },
    about: { hocVienId: 1 },
  },
  goi_sau_nhan_xet: {
    // The call is due 14 days after 28 February.
    input: {
      ...empty,
      students: [student(1)],
      reviews: [{ hocVienId: 1, thang: '2026-02' }],
    },
    about: { hocVienId: 1, ngay: '2026-03-14' },
  },
  win_back: {
    input: {
      ...empty,
      students: [student(1, { trangThai: 'da_nghi' })],
      leftDay: new Map([[1, DAY]]),
    },
    about: { hocVienId: 1 },
  },
  sap_het_buoi: {
    input: { ...empty, students: [student(1, { soBuoiConLai: 1 })] },
    about: { hocVienId: 1 },
  },
};

const shows = (signal: CareSignal, talks: Talk[], day: string) =>
  computeCareQueue({ ...SIGNALS[signal]!.input, talks }, at(day)).some(
    (item) => item.tinHieu === signal,
  );

const GENERAL: CareSignal[] = [
  'lead_moi',
  'lead_den_hen',
  'vang_nhieu',
  'hv_moi',
  'goi_sau_nhan_xet',
  'win_back',
];

/** result → how many days after the talk the work is back; `null` = it does not come back. */
const GENERAL_TABLE: [string, number | null][] = [
  ['lien_lac_duoc', null],
  ['tu_choi', null],
  ['khong_nghe', 1],
  ['da_nhan', 3],
  ['hen_lai', 5],
];
const RENEWAL_TABLE: [string, number][] = [
  ['lien_lac_duoc', 7],
  ['tu_choi', 30],
  ['khong_nghe', 1],
  ['da_nhan', 7],
  ['hen_lai', 5],
];

describe('what a talk does to the care work', () => {
  const cases = [
    ...GENERAL.flatMap((signal) =>
      GENERAL_TABLE.map(([ketQua, back]) => [signal, ketQua, back] as const),
    ),
    ...RENEWAL_TABLE.map(
      ([ketQua, back]) => ['sap_het_buoi', ketQua, back] as const,
    ),
  ];

  it.each(cases)('%s after %s', (signal, ketQua, back) => {
    const day = SIGNALS[signal]!.about.ngay ?? DAY;
    const logged = talk({
      ...SIGNALS[signal]!.about,
      ngay: day,
      ketQua,
      henLai: ketQua === 'hen_lai' ? addDays(day, 5) : null,
    });
    // Without the talk the work is there.
    expect(shows(signal, [], day)).toBe(true);
    expect(shows(signal, [logged], day)).toBe(false);
    if (back === null) {
      expect(shows(signal, [logged], addDays(day, 6))).toBe(false);
      return;
    }
    expect(shows(signal, [logged], addDays(day, back - 1))).toBe(false);
    // A renewal hidden for 30 days is still running out when it comes back.
    expect(shows(signal, [logged], addDays(day, back))).toBe(true);
  });

  it('counts the calls nobody answered', () => {
    const [item] = computeCareQueue(
      {
        ...SIGNALS.hv_moi!.input,
        talks: [
          talk({ id: 1, hocVienId: 1, ketQua: 'khong_nghe' }),
          talk({
            id: 2,
            hocVienId: 1,
            ketQua: 'khong_nghe',
            ngay: addDays(DAY, 1),
          }),
        ],
      },
      at(addDays(DAY, 2)),
    );
    expect(item).toMatchObject({ tinHieu: 'hv_moi', soLanGoi: 2 });
  });

  it('stays closed after a later missed call, and opens again when the family asks to be called', () => {
    const reached = talk({ id: 1, hocVienId: 1 });
    const missed = talk({ id: 2, hocVienId: 1, ketQua: 'khong_nghe' });
    expect(shows('hv_moi', [reached, missed], addDays(DAY, 2))).toBe(false);
    const later = talk({
      id: 3,
      hocVienId: 1,
      ketQua: 'hen_lai',
      henLai: addDays(DAY, 4),
    });
    expect(shows('hv_moi', [reached, later], addDays(DAY, 3))).toBe(false);
    expect(shows('hv_moi', [reached, later], addDays(DAY, 4))).toBe(true);
  });

  it('keeps the work of a sister when the talk names the other child', () => {
    const input: QueueInput = {
      ...empty,
      students: [student(1), student(2)],
      parentsOf: new Map([
        [1, [77]],
        [2, [77]],
      ]),
      firstDay: new Map([
        [1, DAY],
        [2, DAY],
      ]),
    };
    const left = (talks: Talk[]) =>
      computeCareQueue({ ...input, talks }, at(DAY)).map((item) => item.id);
    expect(left([talk({ phuHuynhId: 77, hocVienId: 1 })])).toEqual([2]);
    // A talk that names nobody, as the old rows do, is about the whole family.
    expect(left([talk({ phuHuynhId: 77 })])).toEqual([]);
  });

  it('does not count a row the system wrote, or a satisfaction survey', () => {
    expect(
      shows('hv_moi', [talk({ hocVienId: 1, nguoiGhiId: INTAKE_ACTOR })], DAY),
    ).toBe(true);
    expect(
      shows('hv_moi', [talk({ hocVienId: 1, loai: 'khao_sat' })], DAY),
    ).toBe(true);
  });

  it('keeps a prospect new until somebody is reached, and asks for the day of a call-back', () => {
    expect(nextContactStatus('moi', 'di', 'khong_nghe')).toBeNull();
    expect(nextContactStatus('moi', 'di', 'da_nhan')).toBeNull();
    expect(nextContactStatus('moi', 'di', 'lien_lac_duoc')).toBe(
      'dang_cham_soc',
    );
    const input = TuongTacGhiInput.parse({
      lienHeId: 1,
      kenh: 'goi',
      ketQua: 'hen_lai',
    });
    expect(checkTuongTac(input, DAY)?.reason).toBe(
      'EDU_INTERACTION_CALLBACK_REQUIRED',
    );
  });
});

describe('the renewal of a student who is running out (V-12)', () => {
  const running: QueueInput = {
    ...empty,
    students: [student(1, { soBuoiConLai: 1 })],
  };
  const cycle = (goiHocId: number, over: Record<string, unknown> = {}) =>
    new Map([
      [1, { goiHocId, dotChuaThu: false, yeuCauGiaHan: false, ...over }],
    ]);
  const due = (input: Partial<QueueInput>, day: string) =>
    computeCareQueue({ ...running, ...input }, at(day)).find(
      (item) => item.tinHieu === 'sap_het_buoi',
    );

  it('comes back 7 days after the notice when nothing was paid', () => {
    const told = new Map([[1, DAY]]);
    expect(due({ told }, addDays(DAY, 6))).toBeUndefined();
    expect(due({ told }, addDays(DAY, 7))).toBeDefined();
  });

  it('waits through the promised day and comes back the day after', () => {
    const talks = [
      talk({ hocVienId: 1, yDinh: 'se_dong', henLai: addDays(DAY, 3) }),
    ];
    expect(due({ talks }, addDays(DAY, 3))).toBeUndefined();
    expect(due({ talks }, addDays(DAY, 4))).toBeDefined();
  });

  it('comes back on the day agreed while the family is still thinking', () => {
    const talks = [
      talk({ hocVienId: 1, yDinh: 'can_nhac', henLai: addDays(DAY, 3) }),
    ];
    expect(due({ talks }, addDays(DAY, 2))).toBeUndefined();
    expect(due({ talks }, addDays(DAY, 3))).toBeDefined();
  });

  it('stays closed for the term the family said no to, and asks again on a new package', () => {
    const talks = [
      talk({ hocVienId: 1, yDinh: 'khong_hoc_tiep', goiHocId: 5 }),
    ];
    expect(due({ talks, cycles: cycle(5) }, addDays(DAY, 60))).toBeUndefined();
    expect(due({ talks, cycles: cycle(6) }, addDays(DAY, 60))).toBeDefined();
  });

  it('says when what is due is the next instalment, or the parent has asked to renew', () => {
    expect(
      due({ cycles: cycle(5, { dotChuaThu: true, yeuCauGiaHan: true }) }, DAY),
    ).toMatchObject({ dotChuaThu: true, yeuCauGiaHan: true });
  });
});
