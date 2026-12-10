import { shortName } from './names.js';
import { isPresentStatus } from './so-du.js';

/**
 * A comment belongs to a month (`2026-05`), to a periodic review after five attended sessions (`2026-K3`: the third of
 * 2026, up to `K99`) or to the year-end summary (`2026-CN`). The key is stored in `thang` (8 characters).
 */
export const PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-2]|K[1-9]\d?|CN)$/u;

/**
 * A comment is a draft until the administrator or a branch manager publishes it. Anything shown to parents (the portal
 * of D4-03b) reads `COMMENT_PUBLISHED` rows only.
 */
export const COMMENT_DRAFT = 'nhap';
export const COMMENT_PUBLISHED = 'da_phat_hanh';

const SESSIONS_PER_REVIEW = 5;

/**
 * The sessions of one student that a period is about, in the order given. A month is that month and `CN` the whole
 * year. `Kn` runs from just after the 5(n−1)th attended session of the year to the 5nth one, so an absence belongs to
 * the review that was still open on that day, and an unfinished review holds what there is so far.
 */
export function sessionsOfPeriod<
  T extends { ngay: string; gioBatDau: string; trangThai: string },
>(rows: readonly T[], period: string): T[] {
  const [year = '', rest = ''] = period.split('-');
  if (/^\d/u.test(rest))
    return rows.filter((row) => row.ngay.startsWith(period));
  const ofYear = rows.filter((row) => row.ngay.startsWith(`${year}-`));
  if (rest === 'CN') return ofYear;
  const wanted = Number(rest.slice(1));
  const picked = new Set<T>();
  let attended = 0;
  for (const row of [...ofYear].sort(
    (a, b) =>
      a.ngay.localeCompare(b.ngay) || a.gioBatDau.localeCompare(b.gioBatDau),
  )) {
    if (Math.floor(attended / SESSIONS_PER_REVIEW) + 1 === wanted)
      picked.add(row);
    if (isPresentStatus(row.trangThai)) attended += 1;
  }
  return ofYear.filter((row) => picked.has(row));
}

/** Lower case without Vietnamese accents, one character for each character of an NFC string. */
const unaccented = (value: string): string =>
  Array.from(value, (char) => {
    const base = char.normalize('NFD').replace(/\p{M}/gu, '') || char;
    return base.toLowerCase().replace('đ', 'd');
  }).join('');

function replaceName(text: string, name: string): string {
  const words = name.normalize('NFC').trim().split(/\s+/u).filter(Boolean);
  if (words.length === 0) return text;
  // A name of several words is also found without accents; a single word is not ("An" must not remove "ăn").
  const fold =
    words.length > 1 ? unaccented : (value: string) => value.toLowerCase();
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])${words
      .map((word) => fold(word).replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'))
      .join('\\s*')}(?![\\p{L}\\p{N}])`,
    'gu',
  );
  const characters = Array.from(text);
  const folded = Array.from(fold(text));
  // The two strings line up character by character, so a match in one is cut out of the other.
  const matches = [...folded.join('').matchAll(pattern)].reverse();
  for (const match of matches) {
    const start = Array.from(match.input.slice(0, match.index)).length;
    characters.splice(start, Array.from(match[0]).length, '[học viên]');
  }
  return characters.join('');
}

/** Eight digits or more, however they are spaced or punctuated: a phone number typed into a remark. */
const PHONE_LIKE = /\+?\d(?:[\s.\-()]{0,3}\d){7,}/gu;

function anonymise(text: string, names: readonly string[]): string {
  return names
    .reduce(replaceName, text.normalize('NFC'))
    .replace(PHONE_LIKE, '[số điện thoại]');
}

/**
 * What may be said about a student's period without saying who they are: attendance, homework, the awareness score and
 * the coach's session remarks with the student's full name, short name, given names and nicknames replaced and phone
 * numbers removed. The student's id, code and class are left out. Names of other people typed into a remark are not
 * recognised.
 */
export function buildCommentContext(input: {
  period: string;
  studentName: string;
  nicknames?: readonly string[];
  sessions: readonly {
    ngay: string;
    trangThai: string;
    daLamBtvn: boolean;
    yThucDiem: number | null;
    nhanXet: string;
  }[];
}) {
  const words = input.studentName.trim().split(/\s+/u);
  // Longest first, so a full name is replaced as one before its last word is.
  const names = [
    input.studentName,
    shortName(input.studentName),
    // "Minh An", then "An": how a coach usually writes it.
    ...words.slice(1).map((_, index) => words.slice(index + 1).join(' ')),
    ...(input.nicknames ?? []),
  ].sort((a, b) => b.length - a.length);
  return {
    ky: periodLabel(input.period),
    buoi: input.sessions.map((session) => ({
      ngay: session.ngay,
      trangThai: session.trangThai,
      daLamBtvn: session.daLamBtvn,
      yThucDiem: session.yThucDiem,
      nhanXet: anonymise(session.nhanXet, names),
    })),
  };
}

/** The line that says what the comment is about: month, periodic review or year-end summary. */
export function periodLabel(period: string): string {
  const [year = '', rest = ''] = period.split('-');
  if (rest === 'CN') return `Tổng kết cuối năm ${year}`;
  if (rest.startsWith('K'))
    return `Nhận xét định kỳ lần ${rest.slice(1)} năm ${year}`;
  return `Nhận xét tháng ${Number(rest)}/${year}`;
}

/**
 * The message a coach pastes into Zalo for a parent. Plain text, Vietnamese, with the short form of the student's
 * name (knowledge document 05). The club name is in the closing line; no phone number or address is included.
 */
export function eduMessage(input: {
  studentName: string;
  month: string;
  comment: string;
}): string {
  return [
    `Kính gửi quý phụ huynh,`,
    ``,
    `${periodLabel(input.month)} của bé ${input.studentName}:`,
    input.comment.trim(),
    ``,
    `Trân trọng,`,
    `CLB Cờ vua Dương Sinh`,
  ].join('\n');
}
