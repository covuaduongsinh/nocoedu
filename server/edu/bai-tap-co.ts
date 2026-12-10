import {
  FEN_MAX,
  MAX_SOLUTION_MOVES,
  isUci,
  replayPuzzle,
  splitMoves,
} from '@nocoedu/edu-chess';

import { parseCsv } from './import-csv.js';
import { cleanText } from './kien-thuc.js';

/**
 * The rules of the chess exercise library (D3-05a of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`),
 * without a database: what an exercise must hold, who sees and edits it, and the plan of a CSV import. The routes of
 * `server/routes/edu-bai-tap-co.ts` read the database and write what these functions accept.
 *
 * - An exercise is stored only when its FEN is a legal position and its setup move and solution replay by the rules
 *   (`@nocoedu/edu-chess`). The FEN is stored as `checkFen` wrote it.
 * - What a person writes is theirs and private until they share it (`chiaSe`); everybody who holds `edu.baiTapCo`
 *   `view` sees the shared ones and their own, and only the author edits. Nothing is deleted: `trangThai = an` hides.
 */
export const TEN_MAX = 191;
export const GOI_Y_MAX = 500;
export const GIAI_THICH_MAX = 5000;
export const MO_TA_MAX = 500;
/** The most exercises one set may hold: twelve boards a page, about eight pages. */
export const MAX_SET_ITEMS = 100;
export const BAI_TAP_TRANG_THAI = ['hoat_dong', 'an'] as const;
export const BAI_TAP_NGUON = ['hlv', 'csv', 'lichess'] as const;
export const DO_KHO_MIN = 0;
export const DO_KHO_MAX = 4000;

export type ExerciseProblem =
  'EDU_INVALID_FEN' | 'EDU_INVALID_SETUP_MOVE' | 'EDU_INVALID_SOLUTION';

export interface ExerciseCheck {
  readonly ok: true;
  /** The FEN as stored (canonical). */
  readonly fen: string;
  /** The solution as stored: UCI moves separated by one space. */
  readonly loiGiai: string;
  /** The position the student solves: after the setup move. */
  readonly startFen: string;
  readonly player: 'white' | 'black';
  readonly sans: readonly string[];
}

/**
 * Checks a position, its optional setup move and its solution by the rules. The answer names the field that is wrong
 * and, for the solution, which move (0 for the first).
 */
export function checkExercise(input: {
  readonly fen: string;
  readonly nuocMoDau?: string | null;
  readonly loiGiai: string | readonly string[];
}):
  | ExerciseCheck
  | {
      readonly ok: false;
      readonly reason: ExerciseProblem;
      readonly field: 'fen' | 'nuocMoDau' | 'loiGiai';
      readonly index?: number;
    } {
  const moves =
    typeof input.loiGiai === 'string'
      ? splitMoves(input.loiGiai)
      : input.loiGiai.map((move) => move.trim().toLowerCase());
  const setupMove = input.nuocMoDau?.trim().toLowerCase() || null;
  if (input.fen.trim().length > FEN_MAX)
    return { ok: false, reason: 'EDU_INVALID_FEN', field: 'fen' };
  if (setupMove !== null && !isUci(setupMove))
    return {
      ok: false,
      reason: 'EDU_INVALID_SETUP_MOVE',
      field: 'nuocMoDau',
    };
  const badMove = moves.findIndex((move) => !isUci(move));
  if (badMove >= 0)
    return {
      ok: false,
      reason: 'EDU_INVALID_SOLUTION',
      field: 'loiGiai',
      index: badMove,
    };
  if (moves.length === 0 || moves.length > MAX_SOLUTION_MOVES)
    return { ok: false, reason: 'EDU_INVALID_SOLUTION', field: 'loiGiai' };
  const replay = replayPuzzle({ fen: input.fen, setupMove, solution: moves });
  if (!replay.ok) {
    if (replay.problem === 'fen')
      return { ok: false, reason: 'EDU_INVALID_FEN', field: 'fen' };
    if (replay.problem === 'setupMove')
      return {
        ok: false,
        reason: 'EDU_INVALID_SETUP_MOVE',
        field: 'nuocMoDau',
      };
    return {
      ok: false,
      reason: 'EDU_INVALID_SOLUTION',
      field: 'loiGiai',
      ...(replay.index === undefined ? {} : { index: replay.index }),
    };
  }
  return {
    ok: true,
    fen: replay.fen,
    loiGiai: moves.join(' '),
    startFen: replay.startFen,
    player: replay.player,
    sans: replay.sans,
  };
}

/** Whether `userId` sees a row of the library: a shared one, or one of their own. */
export function canSee(
  row: { readonly chiaSe: boolean; readonly nguoiTaoId: string },
  userId: string,
): boolean {
  return row.chiaSe || row.nguoiTaoId === userId;
}

// --- CSV import ---------------------------------------------------------------------------------------------------

export const EXERCISE_CSV_COLUMNS = [
  'ten',
  'fen',
  'nuocMoDau',
  'loiGiai',
  'goiY',
  'giaiThich',
  'maKyNang',
  'doKho',
] as const;
const REQUIRED = ['ten', 'fen', 'loiGiai'] as const;
export const MAX_EXERCISE_ROWS = 3000;
/** Characters of the CSV text the server accepts (about 1 MB: a row is about 200 characters). */
export const MAX_EXERCISE_CHARS = 1024 * 1024;

/** A made-up example the club can copy: a mate in one, then a short combination. */
export const SAMPLE_EXERCISE_ROWS = [
  [
    'Chiếu hết hàng cuối',
    '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
    '',
    'a1a8',
    'Xe đi lên hàng cuối',
    'Vua Đen bị chính các con tốt của mình chặn đường thoát.',
    '',
    '400',
  ],
  [
    'Bắt hậu bằng chiếu đôi',
    'r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24',
    'f2g3',
    'e6e7 b2b1 b3c1 b1c1 h6c1',
    '',
    '',
    '',
    '1900',
  ],
] as const;

export type ExerciseCsvProblem =
  | 'FILE_TOO_LARGE'
  | 'TOO_MANY_ROWS'
  | 'BAD_ENCODING'
  | 'MISSING_COLUMN'
  | 'MISSING_FIELD'
  | 'BAD_NAME'
  | 'BAD_TEXT'
  | 'BAD_LEVEL'
  | 'UNKNOWN_SKILL'
  | ExerciseProblem;

export interface ExerciseRowPlan {
  readonly line: number;
  readonly ten: string;
  readonly fen: string;
  readonly nuocMoDau: string | null;
  readonly loiGiai: string;
  readonly goiY: string | null;
  readonly giaiThich: string | null;
  readonly kyNangId: number | null;
  readonly doKho: number | null;
}

export interface ExerciseCsvReport {
  readonly rows: number;
  readonly problems: readonly {
    readonly line: number;
    readonly code: ExerciseCsvProblem;
  }[];
  /** Exercises the confirmation will write. */
  readonly moi: number;
  /** Rows written (0 on a preview or when there are problems). */
  readonly written: number;
}

export interface ExerciseCsvPlan {
  readonly report: ExerciseCsvReport;
  readonly rows: readonly ExerciseRowPlan[];
}

const refused = (
  rows: number,
  line: number,
  code: ExerciseCsvProblem,
): ExerciseCsvPlan => ({
  report: { rows, problems: [{ line, code }], moi: 0, written: 0 },
  rows: [],
});

/**
 * Plans the import of a CSV file of exercises: one row is one new exercise of the person who imports it, private until
 * they share it. Every row is checked by the rules; the report holds counts and reason codes by line number only. The
 * plan is a pure function of the file and of the skill codes the caller may see (`ma` → id).
 */
export function planExerciseCsv(
  csvText: string,
  skills: ReadonlyMap<string, number>,
): ExerciseCsvPlan {
  if (csvText.length > MAX_EXERCISE_CHARS)
    return refused(0, 1, 'FILE_TOO_LARGE');
  if (csvText.includes('\u0000') || csvText.includes('�'))
    return refused(0, 1, 'BAD_ENCODING');
  const table = parseCsv(csvText).filter(
    (row, index) => index === 0 || row.some((cell) => cell.trim() !== ''),
  );
  const rowCount = Math.max(table.length - 1, 0);
  const header = (table[0] ?? []).map((value) => value.trim());
  if (REQUIRED.some((name) => !header.includes(name)))
    return refused(rowCount, 1, 'MISSING_COLUMN');
  if (rowCount > MAX_EXERCISE_ROWS)
    return refused(rowCount, MAX_EXERCISE_ROWS + 2, 'TOO_MANY_ROWS');
  const cell = (row: string[], name: string): string =>
    header.includes(name) ? (row[header.indexOf(name)] ?? '').trim() : '';

  const problems: { line: number; code: ExerciseCsvProblem }[] = [];
  const rows: ExerciseRowPlan[] = [];
  table.slice(1).forEach((row, index) => {
    const line = index + 2;
    const fail = (code: ExerciseCsvProblem) => {
      problems.push({ line, code });
    };
    const rawName = cell(row, 'ten');
    const rawFen = cell(row, 'fen');
    const rawSolution = cell(row, 'loiGiai');
    if (!rawName || !rawFen || !rawSolution) return fail('MISSING_FIELD');
    const ten = cleanText(rawName, TEN_MAX);
    if (!ten) return fail('BAD_NAME');
    const rawHint = cell(row, 'goiY');
    const goiY = rawHint ? cleanText(rawHint, GOI_Y_MAX) : null;
    if (goiY === undefined) return fail('BAD_TEXT');
    const rawExplanation = cell(row, 'giaiThich');
    const giaiThich = rawExplanation
      ? rawExplanation.length <= GIAI_THICH_MAX
        ? rawExplanation
        : undefined
      : null;
    if (giaiThich === undefined) return fail('BAD_TEXT');
    const rawLevel = cell(row, 'doKho');
    let doKho: number | null = null;
    if (rawLevel) {
      if (!/^\d{1,4}$/u.test(rawLevel)) return fail('BAD_LEVEL');
      doKho = Number(rawLevel);
      if (doKho < DO_KHO_MIN || doKho > DO_KHO_MAX) return fail('BAD_LEVEL');
    }
    const rawSkill = cell(row, 'maKyNang');
    let kyNangId: number | null = null;
    if (rawSkill) {
      const id = skills.get(rawSkill);
      if (id === undefined) return fail('UNKNOWN_SKILL');
      kyNangId = id;
    }
    const checked = checkExercise({
      fen: rawFen,
      nuocMoDau: cell(row, 'nuocMoDau') || null,
      loiGiai: rawSolution,
    });
    if (!checked.ok) return fail(checked.reason);
    rows.push({
      line,
      ten,
      fen: checked.fen,
      nuocMoDau: cell(row, 'nuocMoDau').toLowerCase() || null,
      loiGiai: checked.loiGiai,
      goiY,
      giaiThich,
      kyNangId,
      doKho,
    });
  });
  return {
    report: { rows: rowCount, problems, moi: rows.length, written: 0 },
    rows,
  };
}
