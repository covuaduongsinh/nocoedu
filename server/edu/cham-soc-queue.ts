import { LIEN_HE_OPEN_STATUSES } from '../../shared/edu-lien-he-status.js';

import {
  freezeCallDue,
  returnCallDue,
  type FreezeTalk,
} from './bao-luu-goi.js';
import { needsCollection } from './can-thu.js';
import {
  isHandled,
  missedCalls,
  renewalHandled,
  talksSince,
} from './cham-soc-quy-tac.js';
import { addDays } from './so-du.js';
import type { RenewalCycle } from './chu-ky-tai-tuc.js';
import { MISSED_IN_A_ROW, type AttendanceSummary } from './vang-lien-tiep.js';

/**
 * The care queue "Hôm nay" (D2-04a): who the branch manager should call first, and how long each has been waiting. A
 * pure rule: the route reads the rows through the caller's own policies and hands them over; nothing here touches the
 * database, so every signal, exclusion and deadline is tested alone. All days are Vietnam days (`YYYY-MM-DD`).
 *
 * The signals:
 * - `lead_moi`: a new prospect nobody has called (SLA 24 hours from the end of the day it came in);
 * - `lead_den_hen`: an open prospect whose call-back day has come;
 * - `lead_bo_quen` (V-15): an open prospect nobody has reached for 7 days, with no day ahead;
 * - `hoc_thu_ngay_mai` (V-15): a trial lesson tomorrow, to be confirmed today. The talk the booking wrote itself does
 *   not count;
 * - `goi_sau_nhan_xet`: 14 days after the end of the month of a monthly comment, a call to the family (SLA 72 hours);
 * - `sap_het_buoi`: a studying student who needs to pay for the next term. A notice sent hides it for a few days, like
 *   a message; so does a talk, or what the family said about going on (V-12). Sessions already paid for and waiting to
 *   be credited ("chờ cộng", U1) remove it. A package with an instalment still to pay is marked as that, not a renewal;
 * - `lau_khong_den`, `vang_lien_tiep` (V-11): not seen for three weeks of lessons, or missed the last two days of class
 *   (`vang-lien-tiep.ts`);
 * - `vang_nhieu`: absent often (the same threshold as the "often absent" box of the home page). One student gets one
 *   card about absences: the first of these three that no talk has dealt with. Each is dated from what happened last,
 *   so a new absence brings it back;
 * - `win_back`: left in the last 60 days and the family has not been reached since;
 * - `hv_moi`: in the first 14 days of a new student.
 * - `phan_anh_qua_han` (D2-07): a complaint still open past its deadline; it stays until the complaint is resolved,
 *   whatever else is said to the family.
 * - `hoc_thu_chua_ket_qua` (D2-02): a child on trial whose latest appointment day has passed with no outcome written,
 *   for 30 days (SLA 24 hours from the end of that day).
 * - `bao_luu_sap_het`, `bao_luu_qua_han`, `bao_luu_hen_ve` (V-13): a freeze ending within 14 days, one past its deadline
 *   that nobody has processed, and a student who did not come back on the day the family said. Their own rules are in
 *   `bao-luu-goi.ts`; an overdue freeze stays until it is closed, whatever was said.
 *
 * Whether a talk closes an item or only hides it for a while is one table, `cham-soc-quy-tac.ts` (V-10). A talk that
 * names a child is about that child; a talk with a parent that names none is about the whole family.
 */

export const CARE_SIGNALS = [
  'lead_moi',
  'lead_den_hen',
  'goi_sau_nhan_xet',
  'sap_het_buoi',
  'vang_nhieu',
  'win_back',
  'hv_moi',
  'phan_anh_qua_han',
  'hoc_thu_chua_ket_qua',
  'bao_luu_sap_het',
  'bao_luu_qua_han',
  'bao_luu_hen_ve',
  'lead_bo_quen',
  'hoc_thu_ngay_mai',
  'lau_khong_den',
  'vang_lien_tiep',
] as const;
export type CareSignal = (typeof CARE_SIGNALS)[number];

/** "Often absent": this many absences within this many days (shared with the home page). */
export const OFTEN_ABSENT_COUNT = 3;
export const OFTEN_ABSENT_DAYS = 30;
export const LEAD_SLA_HOURS = 24;
export const REVIEW_CALL_AFTER_DAYS = 14;
export const REVIEW_SLA_HOURS = 72;
/** A review call that is still undone this long after its signal day is dropped: the moment has passed. */
export const REVIEW_CALL_WINDOW_DAYS = 30;
export const NEW_STUDENT_DAYS = 14;
export const WIN_BACK_DAYS = 60;
/** A trial with no outcome is dropped after this long: the family has made up its mind by then. */
export const TRIAL_CALL_WINDOW_DAYS = 30;
/** A prospect nobody has reached for this long, with nothing arranged, is shown again. */
export const FORGOTTEN_LEAD_DAYS = 7;
/** The results of a talk that mean somebody on the other side was reached. */
const REACHED: readonly string[] = ['lien_lac_duoc', 'hen_lai', 'tu_choi'];

/** Weight of each signal; the hours past the deadline add up to `OVERDUE_BONUS` more. */
export const SIGNAL_WEIGHT: Readonly<Record<CareSignal, number>> = {
  lead_moi: 90,
  lead_den_hen: 80,
  sap_het_buoi: 70,
  vang_nhieu: 65,
  goi_sau_nhan_xet: 60,
  win_back: 40,
  hv_moi: 30,
  // A family that already complained and was not answered in time comes before every other call.
  phan_anh_qua_han: 95,
  // A family that just tried a lesson is deciding now.
  hoc_thu_chua_ket_qua: 85,
  // Sessions already paid for are about to be lost (or just were not processed): these are called first.
  bao_luu_qua_han: 100,
  bao_luu_sap_het: 88,
  bao_luu_hen_ve: 55,
  // A place is kept for this child tomorrow.
  hoc_thu_ngay_mai: 75,
  lead_bo_quen: 50,
  lau_khong_den: 68,
  vang_lien_tiep: 67,
};
export const OVERDUE_BONUS = 10;
const OVERDUE_BONUS_HOURS = 72;

export interface QueueContact {
  readonly id: number;
  readonly coSoId: number;
  readonly trangThai: string;
  readonly ngayTao: string;
  readonly ngayNhac: string | null;
}

export interface QueueStudent {
  readonly id: number;
  readonly coSoId: number;
  readonly trangThai: string;
  readonly soBuoiConLai: number;
}

export interface QueueTalk {
  readonly lienHeId: number | null;
  readonly phuHuynhId: number | null;
  readonly hocVienId: number | null;
  readonly chieu: string;
  readonly ngay: string;
  readonly henLai: string | null;
  /** What came of it; the rules of a freeze read it. */
  readonly id?: number;
  readonly ketQua?: string;
  readonly loai?: string;
  readonly nguoiGhiId?: string;
  readonly yDinh?: string | null;
  readonly goiHocId?: number | null;
}

/** A running freeze of a student in `students`. */
export interface QueueFreeze {
  readonly hocVienId: number;
  readonly hanCuoi: string;
  readonly ngayHenQuayLai: string | null;
}

export interface QueueComplaint {
  readonly id: number;
  readonly coSoId: number;
  readonly trangThai: string;
  /** The deadline, an instant. */
  readonly hanXuLy: Date;
}

export interface QueueTrial {
  readonly hocVienId: number;
  readonly ngay: string;
  readonly trangThai: string;
  readonly ketQua: string | null;
}

export interface QueueInput {
  readonly contacts: readonly QueueContact[];
  readonly students: readonly QueueStudent[];
  readonly talks: readonly QueueTalk[];
  /** The parents of each student, to find the talks that were about the family rather than the child. */
  readonly parentsOf: ReadonlyMap<number, readonly number[]>;
  /** Absences of each student inside `OFTEN_ABSENT_DAYS`. */
  readonly absences: ReadonlyMap<number, number>;
  /** The attendance of the studying students by day (V-11). */
  readonly attendance?: ReadonlyMap<number, AttendanceSummary>;
  /** The day a student's first status row was written. */
  readonly firstDay: ReadonlyMap<number, string>;
  /** The day a student who left last moved to `da_nghi`. */
  readonly leftDay: ReadonlyMap<number, string>;
  /** The day the tuition notice for the current package was sent, by student. */
  readonly told: ReadonlyMap<number, string>;
  /** The renewal cycle of the students who are running out (V-12). */
  readonly cycles?: ReadonlyMap<number, RenewalCycle>;
  /** Monthly comments that were sent on (not drafts): the student and the month `YYYY-MM`. */
  readonly reviews: readonly { hocVienId: number; thang: string }[];
  /** Complaints the caller may read (D2-07); left out when the caller has no right to them. */
  readonly complaints?: readonly QueueComplaint[];
  /** Trial appointments (D2-02) the caller may read; left out when the caller has no right to them. */
  readonly trials?: readonly QueueTrial[];
  /** Students who have paid-for sessions still waiting to be credited: they are not running out. */
  readonly waiting?: ReadonlySet<number>;
  /** Running freezes (V-13); left out when the caller has no right to them. */
  readonly freezes?: readonly QueueFreeze[];
}

export interface CareItem {
  readonly khoa: string;
  readonly tinHieu: CareSignal;
  readonly loai: 'lienHe' | 'hocVien' | 'phanAnh';
  readonly id: number;
  readonly coSoId: number;
  /** The day the signal began. */
  readonly ngay: string;
  /** The deadline, as a Vietnam wall-clock time `YYYY-MM-DDTHH:mm`, or null when the signal has none. */
  readonly hanChot: string | null;
  readonly quaHanGio: number;
  readonly diem: number;
  /** Calls since the signal began that found nobody; left out when there were none. */
  readonly soLanGoi?: number;
  /** On `sap_het_buoi`: what is due is the next instalment, not a new package. */
  readonly dotChuaThu?: boolean;
  /** On `sap_het_buoi`: the parent asked to go on and waits for an answer. */
  readonly yeuCauGiaHan?: boolean;
}

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** The Vietnam wall clock of `now` as a UTC-shaped date (so day arithmetic needs no time zone). */
const wallClock = (now: Date): number => now.getTime() + 7 * HOUR_MS;
const dayStart = (day: string): number => Date.parse(`${day}T00:00:00Z`);
const wallText = (ms: number): string =>
  new Date(ms).toISOString().slice(0, 16);

export function lastDayOfMonth(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

const dayOf = (now: Date): string =>
  new Date(wallClock(now)).toISOString().slice(0, 10);

/** Talks about a prospect or about a student, found by the id of the subject (a student also by their parents). */
class Talks {
  private readonly byContact = new Map<number, QueueTalk[]>();
  private readonly byStudent = new Map<number, QueueTalk[]>();
  private readonly byParent = new Map<number, QueueTalk[]>();

  constructor(talks: readonly QueueTalk[]) {
    const push = (
      map: Map<number, QueueTalk[]>,
      key: number | null,
      t: QueueTalk,
    ) => {
      if (key == null) return;
      const list = map.get(key);
      if (list) list.push(t);
      else map.set(key, [t]);
    };
    for (const talk of talks) {
      push(this.byContact, talk.lienHeId, talk);
      push(this.byStudent, talk.hocVienId, talk);
      push(this.byParent, talk.phuHuynhId, talk);
    }
  }

  contact(id: number): readonly QueueTalk[] {
    return this.byContact.get(id) ?? [];
  }

  student(id: number, parents: readonly number[]): readonly QueueTalk[] {
    return [
      ...(this.byStudent.get(id) ?? []),
      // A talk with a parent that names a child is about that child only.
      ...parents
        .flatMap((p) => this.byParent.get(p) ?? [])
        .filter((t) => t.hocVienId === null),
    ];
  }
}

export function computeCareQueue(
  input: QueueInput,
  now: Date = new Date(),
): CareItem[] {
  const today = dayOf(now);
  const nowMs = wallClock(now);
  const talks = new Talks(input.talks);
  const items: CareItem[] = [];

  const add = (
    tinHieu: CareSignal,
    loai: 'lienHe' | 'hocVien' | 'phanAnh',
    id: number,
    coSoId: number,
    ngay: string,
    due: number | null,
    soLanGoi = 0,
    extra: Pick<CareItem, 'dotChuaThu' | 'yeuCauGiaHan'> = {},
  ): void => {
    const overdue =
      due === null
        ? Math.max(0, Math.floor((nowMs - dayStart(ngay)) / HOUR_MS))
        : Math.max(0, Math.floor((nowMs - due) / HOUR_MS));
    const bonus = Math.min(overdue, OVERDUE_BONUS_HOURS) / OVERDUE_BONUS_HOURS;
    items.push({
      khoa: `${tinHieu}:${loai}:${id}`,
      tinHieu,
      loai,
      id,
      coSoId,
      ngay,
      hanChot: due === null ? null : wallText(due),
      quaHanGio: due === null ? 0 : overdue,
      diem:
        Math.round((SIGNAL_WEIGHT[tinHieu] + OVERDUE_BONUS * bonus) * 10) / 10,
      ...(soLanGoi > 0 ? { soLanGoi } : {}),
      ...extra,
    });
  };
  /** Adds an item of the general rules unless a talk has closed it or put it off; says whether it was added. */
  const addUnlessHandled = (
    list: readonly QueueTalk[],
    tinHieu: CareSignal,
    loai: 'lienHe' | 'hocVien',
    id: number,
    coSoId: number,
    ngay: string,
    due: number | null,
  ): boolean => {
    if (isHandled('general', list, ngay, today)) return false;
    add(tinHieu, loai, id, coSoId, ngay, due, missedCalls(list, ngay));
    return true;
  };

  const open = LIEN_HE_OPEN_STATUSES as readonly string[];
  for (const c of input.contacts) {
    if (!open.includes(c.trangThai)) continue;
    const list = talks.contact(c.id);
    if (c.ngayNhac && c.ngayNhac <= today) {
      if (
        addUnlessHandled(
          list,
          'lead_den_hen',
          'lienHe',
          c.id,
          c.coSoId,
          c.ngayNhac,
          null,
        )
      )
        continue;
    } else if (c.trangThai === 'moi') {
      addUnlessHandled(
        list,
        'lead_moi',
        'lienHe',
        c.id,
        c.coSoId,
        c.ngayTao,
        dayStart(c.ngayTao) + DAY_MS + LEAD_SLA_HOURS * HOUR_MS,
      );
    }
    // Left alone: nothing arranged ahead and nobody reached for a week.
    if (c.trangThai === 'moi' || (c.ngayNhac && c.ngayNhac > today)) continue;
    const all = talksSince(list, '');
    if (all.some((t) => t.henLai && t.henLai > today)) continue;
    const reached = all.filter((t) => REACHED.includes(t.ketQua ?? '')).at(-1);
    const last = [c.ngayTao, c.ngayNhac ?? '', reached?.ngay ?? '']
      .sort()
      .at(-1) as string;
    const signalDay = addDays(last, FORGOTTEN_LEAD_DAYS);
    if (signalDay <= today)
      addUnlessHandled(
        list,
        'lead_bo_quen',
        'lienHe',
        c.id,
        c.coSoId,
        signalDay,
        null,
      );
  }

  for (const complaint of input.complaints ?? []) {
    if (complaint.trangThai !== 'moi' && complaint.trangThai !== 'dang_xu_ly')
      continue;
    const due = complaint.hanXuLy.getTime() + 7 * HOUR_MS;
    if (due > nowMs) continue;
    add(
      'phan_anh_qua_han',
      'phanAnh',
      complaint.id,
      complaint.coSoId,
      wallText(due).slice(0, 10),
      due,
    );
  }

  const reviewsOf = new Map<number, string[]>();
  for (const r of input.reviews) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/u.test(r.thang)) continue;
    const list = reviewsOf.get(r.hocVienId);
    if (list) list.push(r.thang);
    else reviewsOf.set(r.hocVienId, [r.thang]);
  }

  /** The latest appointment of each student that was not called off. */
  const lastTrial = new Map<number, QueueTrial>();
  for (const trial of input.trials ?? []) {
    if (trial.trangThai !== 'da_hen') continue;
    const seen = lastTrial.get(trial.hocVienId);
    if (!seen || trial.ngay > seen.ngay) lastTrial.set(trial.hocVienId, trial);
  }

  const studentById = new Map(input.students.map((s) => [s.id, s]));
  for (const freeze of input.freezes ?? []) {
    const s = studentById.get(freeze.hocVienId);
    if (!s) continue;
    const end = dayStart(freeze.hanCuoi) + DAY_MS;
    if (freeze.hanCuoi < today) {
      add('bao_luu_qua_han', 'hocVien', s.id, s.coSoId, freeze.hanCuoi, end);
      continue;
    }
    const about: FreezeTalk[] = talks
      .student(s.id, input.parentsOf.get(s.id) ?? [])
      .map((t) => ({
        id: t.id ?? 0,
        ngay: t.ngay,
        ketQua: t.ketQua ?? '',
        loai: t.loai ?? '',
        henLai: t.henLai,
        nguoiGhiId: t.nguoiGhiId,
      }));
    if (freezeCallDue(freeze.hanCuoi, about, today))
      add('bao_luu_sap_het', 'hocVien', s.id, s.coSoId, freeze.hanCuoi, end);
    else if (
      freeze.ngayHenQuayLai &&
      returnCallDue(freeze.ngayHenQuayLai, about, today)
    )
      add(
        'bao_luu_hen_ve',
        'hocVien',
        s.id,
        s.coSoId,
        freeze.ngayHenQuayLai,
        null,
      );
  }

  for (const s of input.students) {
    const parents = input.parentsOf.get(s.id) ?? [];
    const list = talks.student(s.id, parents);

    if (s.trangThai === 'hoc_thu') {
      const tomorrow = addDays(today, 1);
      const trial = lastTrial.get(s.id);
      if (trial && trial.ngay === tomorrow && !trial.ketQua) {
        const since = list.filter(
          (t) =>
            t.ngay >= today &&
            !(t.ketQua === 'hen_lai' && t.henLai === tomorrow),
        );
        if (!isHandled('trialReminder', since, today, today))
          add(
            'hoc_thu_ngay_mai',
            'hocVien',
            s.id,
            s.coSoId,
            today,
            null,
            missedCalls(since, today),
          );
      }
      if (
        trial &&
        !trial.ketQua &&
        trial.ngay < today &&
        trial.ngay >= addDays(today, -TRIAL_CALL_WINDOW_DAYS)
      )
        addUnlessHandled(
          list,
          'hoc_thu_chua_ket_qua',
          'hocVien',
          s.id,
          s.coSoId,
          trial.ngay,
          dayStart(trial.ngay) + DAY_MS + LEAD_SLA_HOURS * HOUR_MS,
        );
    }

    if (s.trangThai === 'dang_hoc') {
      if (needsCollection(s) && !input.waiting?.has(s.id)) {
        const cycle = input.cycles?.get(s.id);
        const told = input.told.get(s.id);
        // A notice sent counts like a message waiting for an answer; a talk of the same day says more.
        const heard = told
          ? [...list, { id: 0, ngay: told, ketQua: 'da_nhan', henLai: null }]
          : list;
        if (!renewalHandled(heard, cycle?.goiHocId ?? null, today))
          add(
            'sap_het_buoi',
            'hocVien',
            s.id,
            s.coSoId,
            today,
            null,
            missedCalls(list, addDays(today, -7)),
            {
              ...(cycle?.dotChuaThu ? { dotChuaThu: true } : {}),
              ...(cycle?.yeuCauGiaHan ? { yeuCauGiaHan: true } : {}),
            },
          );
      }
      const seen = input.attendance?.get(s.id);
      const missing = (tinHieu: CareSignal, since: string): boolean =>
        addUnlessHandled(list, tinHieu, 'hocVien', s.id, s.coSoId, since, null);
      // One card about absences: the most serious one still waiting.
      let carded = false;
      if (seen?.lauKhongDen)
        carded = missing('lau_khong_den', seen.lauKhongDen);
      if (!carded && seen?.ngayVangCuoi && seen.vangLienTiep >= MISSED_IN_A_ROW)
        carded = missing('vang_lien_tiep', seen.ngayVangCuoi);
      if (!carded && (input.absences.get(s.id) ?? 0) >= OFTEN_ABSENT_COUNT)
        missing(
          'vang_nhieu',
          seen?.ngayVangCuoi ?? addDays(today, -(OFTEN_ABSENT_DAYS - 1)),
        );
      const first = input.firstDay.get(s.id);
      if (first && first >= addDays(today, -(NEW_STUDENT_DAYS - 1)))
        addUnlessHandled(
          list,
          'hv_moi',
          'hocVien',
          s.id,
          s.coSoId,
          first,
          null,
        );
      for (const month of reviewsOf.get(s.id) ?? []) {
        const signalDay = addDays(
          lastDayOfMonth(month),
          REVIEW_CALL_AFTER_DAYS,
        );
        if (
          signalDay > today ||
          signalDay < addDays(today, -REVIEW_CALL_WINDOW_DAYS)
        )
          continue;
        addUnlessHandled(
          list,
          'goi_sau_nhan_xet',
          'hocVien',
          s.id,
          s.coSoId,
          signalDay,
          dayStart(signalDay) + REVIEW_SLA_HOURS * HOUR_MS,
        );
      }
    }

    if (s.trangThai === 'da_nghi') {
      const left = input.leftDay.get(s.id);
      if (left && left >= addDays(today, -WIN_BACK_DAYS))
        addUnlessHandled(
          list,
          'win_back',
          'hocVien',
          s.id,
          s.coSoId,
          left,
          null,
        );
    }
  }

  return items.sort(
    (a, b) => b.diem - a.diem || a.ngay.localeCompare(b.ngay) || a.id - b.id,
  );
}

/** Counts of a queue: all, past their deadline, and by signal. */
export function countQueue(items: readonly CareItem[]): {
  tong: number;
  quaHan: number;
  theoTinHieu: Record<CareSignal, number>;
} {
  const theoTinHieu = Object.fromEntries(
    CARE_SIGNALS.map((s) => [s, 0]),
  ) as Record<CareSignal, number>;
  let quaHan = 0;
  for (const item of items) {
    theoTinHieu[item.tinHieu] += 1;
    if (item.quaHanGio > 0) quaHan += 1;
  }
  return { tong: items.length, quaHan, theoTinHieu };
}

/**
 * The share of prospects of the last 7 days that were called within the SLA (the first outgoing talk on or before the
 * day after they came in). It is the number D2-13 and the monthly comparison read.
 */
export function leadSlaWeek(
  contacts: readonly QueueContact[],
  talks: readonly QueueTalk[],
  now: Date = new Date(),
): { tong: number; dungHan: number } {
  const today = dayOf(now);
  const since = addDays(today, -6);
  const firstCall = new Map<number, string>();
  for (const t of talks) {
    if (t.chieu !== 'di' || t.lienHeId == null) continue;
    const seen = firstCall.get(t.lienHeId);
    if (!seen || t.ngay < seen) firstCall.set(t.lienHeId, t.ngay);
  }
  let tong = 0;
  let dungHan = 0;
  for (const c of contacts) {
    if (c.ngayTao < since || c.ngayTao > today) continue;
    // Only the prospects whose deadline has passed can be judged.
    const due = addDays(c.ngayTao, 1);
    if (due > today) continue;
    tong += 1;
    const called = firstCall.get(c.id);
    if (called && called <= due) dungHan += 1;
  }
  return { tong, dungHan };
}
