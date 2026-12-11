import { addDays } from './so-du.js';
import { INTAKE_ACTOR } from './tiep-nhan.js';

/**
 * The one table that says what a logged talk does to a piece of care work (V-10): closes it, or hides it until a day.
 * Every signal of the care queue reads it, so "called" never means "done" when nobody was reached.
 *
 * - `close`: the family was reached; the work is done until there is something new (for a freeze: they were told);
 * - a number: hidden for that many days, counted from the day of the talk (1 = until tomorrow);
 * - `callback`: hidden until the day the family asked to be called.
 */
export type TalkEffect = 'close' | 'callback' | number;

export const CARE_RULES = {
  /** Prospects, absences, new students, the call after a monthly comment, winning back. */
  general: {
    lien_lac_duoc: 'close',
    khong_nghe: 1,
    da_nhan: 3,
    hen_lai: 'callback',
    tu_choi: 'close',
  },
  /** Running out of sessions: reaching the family is not the end, the payment is. */
  renewal: {
    lien_lac_duoc: 7,
    khong_nghe: 1,
    da_nhan: 7,
    hen_lai: 'callback',
    tu_choi: 30,
  },
  /** The call that confirms tomorrow's trial lesson (V-15): a call nobody answered leaves it on the list. */
  trialReminder: {
    lien_lac_duoc: 'close',
    khong_nghe: 0,
    da_nhan: 'close',
    hen_lai: 'close',
    tu_choi: 'close',
  },
  /** A freeze about to end (V-13): a message nobody answered does not mean they were told. */
  freeze: {
    lien_lac_duoc: 'close',
    khong_nghe: 1,
    da_nhan: 3,
    hen_lai: 'callback',
    tu_choi: 'close',
  },
} as const satisfies Record<string, Record<string, TalkEffect>>;

export type CareRuleSet = keyof typeof CARE_RULES;

/** The longest a renewal talk can hide the work, so the talks that far back are the ones that matter. */
export const RENEWAL_LOOK_BACK_DAYS = 30;

/** Who writes the rows the system makes itself (a website form sent twice): not a talk with anybody. */
export const SYSTEM_ACTORS: readonly string[] = [INTAKE_ACTOR];

export interface RuleTalk {
  readonly id?: number;
  readonly ngay: string;
  readonly ketQua?: string;
  readonly loai?: string;
  readonly henLai: string | null;
  readonly nguoiGhiId?: string;
  /** About going on (V-12), and the package the talk was about. */
  readonly yDinh?: string | null;
  readonly goiHocId?: number | null;
}

/** A satisfaction survey is about a complaint, and a row of the system is not a talk. */
const isTalk = (talk: RuleTalk): boolean =>
  talk.loai !== 'khao_sat' && !SYSTEM_ACTORS.includes(talk.nguoiGhiId ?? '');

/** The talks that count, from `since`, oldest first. */
export function talksSince<T extends RuleTalk>(
  talks: readonly T[],
  since: string,
): T[] {
  return talks
    .filter((talk) => isTalk(talk) && talk.ngay >= since)
    .sort((a, b) => a.ngay.localeCompare(b.ngay) || (a.id ?? 0) - (b.id ?? 0));
}

const effectOf = (set: CareRuleSet, talk: RuleTalk): TalkEffect =>
  (CARE_RULES[set] as Record<string, TalkEffect>)[talk.ketQua ?? ''] ?? 'close';

/** Whether this talk, the latest one, still hides the work today. `lastDay` caps a call-back day. */
export function putsOff(
  set: CareRuleSet,
  talk: RuleTalk,
  today: string,
  lastDay: string | null = null,
): boolean {
  if (talk.henLai) {
    const until =
      lastDay !== null && talk.henLai > lastDay ? lastDay : talk.henLai;
    if (today < until) return true;
  }
  const effect = effectOf(set, talk);
  if (typeof effect === 'number') return today < addDays(talk.ngay, effect);
  // The day asked for has come (or none was written): only the day of the talk itself is quiet.
  return !talk.henLai && talk.ngay >= today;
}

/** Whether the work that began on `signalDay` is closed or put off today. */
export function isHandled(
  set: CareRuleSet,
  talks: readonly RuleTalk[],
  signalDay: string,
  today: string,
): boolean {
  const since = talksSince(talks, signalDay);
  const latest = since.at(-1);
  if (!latest) {
    // Nothing since it began, but an earlier talk may have asked to be left until a later day.
    const before = talksSince(talks, '').at(-1);
    return Boolean(before?.henLai && before.henLai > today);
  }
  // Once reached it stays closed, unless the family later asked to be called again.
  let closed = false;
  for (const talk of since) {
    const effect = effectOf(set, talk);
    if (effect === 'close') closed = true;
    else if (effect === 'callback') closed = false;
  }
  if (closed) return true;
  return putsOff(set, latest, today);
}

/** How many calls since the work began found nobody. */
export function missedCalls(
  talks: readonly RuleTalk[],
  signalDay: string,
): number {
  return talksSince(talks, signalDay).filter((t) => t.ketQua === 'khong_nghe')
    .length;
}

/**
 * Whether the renewal work of a student is quiet today (V-12). On top of the `renewal` row of the table:
 * - "not going on" closes the cycle: quiet for as long as the student is on that package;
 * - "will pay on a day" is quiet through that day and comes back the day after, however recently they were reached;
 * - "still thinking" is quiet until the day agreed.
 */
export function renewalHandled(
  talks: readonly RuleTalk[],
  goiHocId: number | null,
  today: string,
): boolean {
  const all = talksSince(talks, '');
  if (
    all.some(
      (t) => t.yDinh === 'khong_hoc_tiep' && (t.goiHocId ?? null) === goiHocId,
    )
  )
    return true;
  const latest = all.at(-1);
  if (latest?.henLai && latest.yDinh === 'se_dong')
    return today <= latest.henLai;
  if (latest?.henLai && latest.yDinh === 'can_nhac')
    return today < latest.henLai;
  return isHandled(
    'renewal',
    talks,
    addDays(today, -RENEWAL_LOOK_BACK_DAYS),
    today,
  );
}
