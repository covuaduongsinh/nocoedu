import { OFTEN_ABSENT_COUNT } from './cham-soc-queue.js';
import { LOW_BALANCE_THRESHOLD } from './so-du.js';

/**
 * The risk score of a family (D2-12): 0 to 100, worked out when read (nothing is stored), and every point has a reason
 * the page shows. A pure rule: the route reads the rows through the caller's own policies and hands them over.
 *
 * The reasons and their points, which add up to 100 when all four hold:
 * - `vang_nhieu` (30): a studying child is often absent (the same threshold as the care queue and the home page);
 * - `sap_het_buoi` (25): a studying child has `LOW_BALANCE_THRESHOLD` sessions or fewer left;
 * - `lau_khong_cham_soc` (25): the family has a studying child and nobody called it in the last 30 days;
 * - `phan_anh_mo` (20): a complaint of the family or of one of its children is still open.
 *
 * The stage of the family is the most advanced status of its children (never stored).
 */
export const RISK_REASONS = [
  'vang_nhieu',
  'sap_het_buoi',
  'lau_khong_cham_soc',
  'phan_anh_mo',
] as const;
export type RiskReason = (typeof RISK_REASONS)[number];

export const RISK_POINTS: Readonly<Record<RiskReason, number>> = {
  vang_nhieu: 30,
  sap_het_buoi: 25,
  lau_khong_cham_soc: 25,
  phan_anh_mo: 20,
};

/** Nobody called the family for this many days. */
export const NO_CARE_DAYS = 30;

export const FAMILY_STAGES = [
  'dang_hoc',
  'tam_nghi',
  'cho_xep_lop',
  'hoc_thu',
  'da_nghi',
  'chua_co_con',
] as const;
export type FamilyStage = (typeof FAMILY_STAGES)[number];

export type RiskLevel = 'thap' | 'trung_binh' | 'cao';

export interface RiskChild {
  readonly trangThai: string;
  readonly soBuoiConLai: number;
  /** Absences inside the often-absent window. */
  readonly vang: number;
}

export interface RiskInput {
  readonly children: readonly RiskChild[];
  /** The day of the latest call to the family (`chieu = di`), or null when there is none. */
  readonly lastCallDay: string | null;
  /** Complaints of the family or its children that are not resolved or closed. */
  readonly openComplaints: number;
}

export interface RiskLine {
  readonly ma: RiskReason;
  readonly diem: number;
  /** A number the page puts in the sentence: the absences, the sessions left, the days or the complaints. */
  readonly so: number | null;
}

export interface RiskResult {
  readonly diem: number;
  readonly muc: RiskLevel;
  readonly giaiDoan: FamilyStage;
  readonly lyDo: readonly RiskLine[];
}

/** The most advanced status of the children of a family; `chua_co_con` when there are none. */
export function familyStage(
  children: readonly { readonly trangThai: string }[],
): FamilyStage {
  for (const stage of FAMILY_STAGES) {
    if (stage !== 'chua_co_con' && children.some((c) => c.trangThai === stage))
      return stage;
  }
  return 'chua_co_con';
}

export function riskLevel(score: number): RiskLevel {
  if (score >= 60) return 'cao';
  if (score >= 30) return 'trung_binh';
  return 'thap';
}

const DAY_MS = 86_400_000;

/** Whole days from `from` to `to`, both `YYYY-MM-DD`. */
function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS,
  );
}

export function computeRisk(input: RiskInput, today: string): RiskResult {
  const studying = input.children.filter((c) => c.trangThai === 'dang_hoc');
  const lines: RiskLine[] = [];
  const add = (ma: RiskReason, so: number | null): void => {
    lines.push({ ma, diem: RISK_POINTS[ma], so });
  };

  const absent = Math.max(0, ...studying.map((c) => c.vang));
  if (absent >= OFTEN_ABSENT_COUNT) add('vang_nhieu', absent);

  const left = studying.filter((c) => c.soBuoiConLai <= LOW_BALANCE_THRESHOLD);
  if (left.length > 0)
    add('sap_het_buoi', Math.min(...left.map((c) => c.soBuoiConLai)));

  if (studying.length > 0) {
    const silent =
      input.lastCallDay == null ? null : daysBetween(input.lastCallDay, today);
    if (silent == null) add('lau_khong_cham_soc', null);
    else if (silent > NO_CARE_DAYS) add('lau_khong_cham_soc', silent);
  }

  if (input.openComplaints > 0) add('phan_anh_mo', input.openComplaints);

  const diem = Math.min(
    100,
    lines.reduce((sum, line) => sum + line.diem, 0),
  );
  return {
    diem,
    muc: riskLevel(diem),
    giaiDoan: familyStage(input.children),
    lyDo: lines,
  };
}
