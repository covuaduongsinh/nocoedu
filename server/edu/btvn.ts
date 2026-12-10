import { createHash, randomBytes } from 'node:crypto';

import {
  judgeMove,
  parseUci,
  playMove,
  replayPuzzle,
  solverMoves,
  splitMoves,
  type MoveVerdict,
} from '@nocoedu/edu-chess';

/**
 * The rules of homework by link (D3-06 of `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`), without a
 * database: the switch, the tokens, the frozen exercises, what a student's browser may receive and the class's common
 * wrong moves. The routes of `server/routes/edu-btvn.ts` and `edu-btvn-cong-khai.ts` read and write the tables.
 *
 * - **Off by default.** Every route answers as if it did not exist until `EDU_BTVN_PUBLIC_PAGE` is `1` or `true`.
 * - A link is a random 256-bit token shown once; only its SHA-256 is stored. A wrong, expired or revoked link and a
 *   closed homework all answer the same 404.
 * - A student's browser never receives a solution move before the student has played it, except when the homework
 *   allows "show the solution" and the student asks for it after a wrong try (the exercise then counts as not solved).
 */
export const btvnOn = (): boolean =>
  ['1', 'true'].includes(
    (process.env.EDU_BTVN_PUBLIC_PAGE ?? '').trim().toLowerCase(),
  );

/** 32 random bytes, base64url: 43 characters. */
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/u;
export const newToken = (): string => randomBytes(32).toString('base64url');
export const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

export const LINK_DAYS_DEFAULT = 14;
export const LINK_DAYS_MAX = 60;
/** Moves one student may try on one exercise; beyond it the exercise refuses more (a bot, not a child). */
export const MAX_TRIES = 200;
/**
 * Wrong moves one student may try at one step; the last one closes the exercise as `xem_loi_giai` (not solved), so
 * trying every legal move in turn never counts as solving it.
 */
export const MAX_WRONG_PER_STEP = 10;
/** Students one request may make links for. */
export const MAX_LINKS_PER_REQUEST = 200;
/** How many common wrong moves the class view shows per exercise. */
export const COMMON_WRONG_TOP = 5;

export const BTVN_STATES = ['mo', 'dong'] as const;
export const WORK_STATES = ['dang_lam', 'dung', 'xem_loi_giai'] as const;
export type WorkState = (typeof WORK_STATES)[number];

/** One exercise as frozen into a homework. */
export interface FrozenExercise {
  readonly ten: string;
  readonly fen: string;
  readonly nuocMoDau: string | null;
  readonly loiGiai: readonly string[];
  readonly goiY: string | null;
}

/** The frozen copy of an exercise of the library, or `undefined` when it does not replay by the rules. */
export function freezeExercise(row: {
  readonly ten: string;
  readonly fen: string;
  readonly nuocMoDau: string | null;
  readonly loiGiai: string;
  readonly goiY: string | null;
}): FrozenExercise | undefined {
  const solution = splitMoves(row.loiGiai);
  const replay = replayPuzzle({
    fen: row.fen,
    setupMove: row.nuocMoDau,
    solution,
  });
  if (!replay.ok) return undefined;
  return {
    ten: row.ten,
    fen: replay.fen,
    nuocMoDau: row.nuocMoDau,
    loiGiai: solution,
    goiY: row.goiY,
  };
}

/** The exercises of a homework as stored; a damaged copy reads as none. */
export function readFrozen(text: unknown): FrozenExercise[] {
  if (typeof text !== 'string') return [];
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item): FrozenExercise[] => {
      if (!item || typeof item !== 'object') return [];
      const entry = item as Record<string, unknown>;
      if (
        typeof entry.fen !== 'string' ||
        !Array.isArray(entry.loiGiai) ||
        !entry.loiGiai.every((move) => typeof move === 'string')
      )
        return [];
      return [
        {
          ten: typeof entry.ten === 'string' ? entry.ten : '',
          fen: entry.fen,
          nuocMoDau:
            typeof entry.nuocMoDau === 'string' ? entry.nuocMoDau : null,
          loiGiai: entry.loiGiai,
          goiY: typeof entry.goiY === 'string' ? entry.goiY : null,
        },
      ];
    });
  } catch {
    return [];
  }
}

const puzzleOf = (exercise: FrozenExercise) => ({
  fen: exercise.fen,
  setupMove: exercise.nuocMoDau,
  solution: exercise.loiGiai,
});

/** The position a student starts an exercise from (after the setup move). */
export function startFenOf(exercise: FrozenExercise): string {
  const replay = replayPuzzle(puzzleOf(exercise));
  return replay.ok ? replay.startFen : exercise.fen;
}

/** One move tried: the step, the move in UCI and whether it was right. */
export type Try = readonly [step: number, uci: string, right: 0 | 1];

export function readTries(text: unknown): Try[] {
  if (typeof text !== 'string' || !text) return [];
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item): Try[] =>
      Array.isArray(item) &&
      typeof item[0] === 'number' &&
      typeof item[1] === 'string' &&
      (item[2] === 0 || item[2] === 1)
        ? [[item[0], item[1], item[2]]]
        : [],
    );
  } catch {
    return [];
  }
}

/** The work of one student on one exercise, as the routes read it. */
export interface Work {
  readonly trangThai: WorkState;
  readonly buoc: number;
  readonly soLanSai: number;
  readonly soLanThu: number;
  readonly fen: string;
  readonly nuocThu: readonly Try[];
}

/**
 * What a student's browser receives for one exercise: the position on the board now, whose turn, how many moves to
 * find, the hint and the progress. Never a move of the solution the student has not played.
 */
export function publicExercise(
  exercise: FrozenExercise,
  index: number,
  work: Work | undefined,
) {
  const replay = replayPuzzle(puzzleOf(exercise));
  const startFen = replay.ok ? replay.startFen : exercise.fen;
  return {
    so: index,
    ten: exercise.ten,
    goiY: exercise.goiY,
    nguoiGiai: replay.ok ? replay.player : ('white' as const),
    soNuocCanTim: solverMoves({ solution: exercise.loiGiai }),
    // The setup move is how the position arose (shown as the last move), not a part of the answer.
    nuocMoDau: work && work.buoc > 0 ? null : exercise.nuocMoDau,
    fen: work?.fen ?? startFen,
    buoc: work?.buoc ?? 0,
    trangThai: work?.trangThai ?? ('dang_lam' as const),
    soLanSai: work?.soLanSai ?? 0,
  };
}

export type MoveOutcome =
  | {
      readonly kind: 'judged';
      readonly verdict: MoveVerdict;
      /** What to write back. */
      readonly next: Omit<Work, 'nuocThu'> & { readonly nuocThu: Try[] };
    }
  | { readonly kind: 'closed' }
  | { readonly kind: 'step'; readonly buoc: number }
  | { readonly kind: 'tooMany' };

/**
 * Judges one move of a student. The step the browser names must be the step the server recorded (a jump ahead or a
 * replay of an older request is refused); a finished exercise takes no more moves; every move tried is kept.
 */
export function judgeStudentMove(
  exercise: FrozenExercise,
  work: Work,
  input: { readonly buoc: number; readonly nuoc: string },
): MoveOutcome {
  if (work.trangThai !== 'dang_lam') return { kind: 'closed' };
  if (input.buoc !== work.buoc) return { kind: 'step', buoc: work.buoc };
  if (work.nuocThu.length >= MAX_TRIES) return { kind: 'tooMany' };
  const move = parseUci(input.nuoc);
  const verdict: MoveVerdict = move
    ? judgeMove(puzzleOf(exercise), work.buoc, move)
    : { verdict: 'wrong' };
  const right = verdict.verdict === 'correct';
  const nuocThu: Try[] = [
    ...work.nuocThu,
    [work.buoc, input.nuoc, right ? 1 : 0],
  ];
  if (verdict.verdict === 'wrong') {
    const wrongHere = nuocThu.filter(
      ([step, , ok]) => step === work.buoc && ok === 0,
    ).length;
    return {
      kind: 'judged',
      verdict,
      next: {
        ...work,
        trangThai:
          wrongHere >= MAX_WRONG_PER_STEP ? 'xem_loi_giai' : work.trangThai,
        soLanSai: work.soLanSai + 1,
        soLanThu: work.soLanThu + 1,
        nuocThu,
      },
    };
  }
  return {
    kind: 'judged',
    verdict,
    next: {
      trangThai: verdict.done ? 'dung' : 'dang_lam',
      buoc: work.buoc + 1,
      soLanSai: work.soLanSai,
      soLanThu: work.soLanThu + 1,
      fen: verdict.reply?.fen ?? verdict.fen,
      nuocThu,
    },
  };
}

/** The rest of the solution from `step`, each move with the position after it and its SAN. */
export function remainingSolution(exercise: FrozenExercise, step: number) {
  const replay = replayPuzzle(puzzleOf(exercise));
  if (!replay.ok) return [];
  return exercise.loiGiai.slice(step * 2).flatMap((uci, offset) => {
    const move = parseUci(uci);
    const at = step * 2 + offset;
    const fen = replay.positions[at];
    return move && fen ? [{ ...move, fen, san: replay.sans[at] ?? uci }] : [];
  });
}

/** The position before the student's move at `step`. */
function positionBefore(exercise: FrozenExercise, step: number) {
  const replay = replayPuzzle(puzzleOf(exercise));
  if (!replay.ok) return undefined;
  return step === 0 ? replay.startFen : replay.positions[step * 2 - 1];
}

export interface CommonWrongMove {
  readonly buoc: number;
  readonly uci: string;
  readonly san: string;
  /** Students who tried it. */
  readonly soHocVien: number;
  /** Times it was tried. */
  readonly soLan: number;
}

/**
 * The wrong moves the class tried most on one exercise, by how many students tried them, then how often. A move that
 * does not parse or is not legal there is counted under its UCI text.
 */
export function commonWrongMoves(
  exercise: FrozenExercise,
  works: readonly {
    readonly hocVienId: number;
    readonly nuocThu: readonly Try[];
  }[],
  top = COMMON_WRONG_TOP,
): CommonWrongMove[] {
  const counts = new Map<
    string,
    { buoc: number; uci: string; students: Set<number>; times: number }
  >();
  for (const work of works) {
    for (const [buoc, uci, right] of work.nuocThu) {
      if (right) continue;
      const key = `${buoc}:${uci}`;
      const entry = counts.get(key) ?? {
        buoc,
        uci,
        students: new Set<number>(),
        times: 0,
      };
      entry.students.add(work.hocVienId);
      entry.times += 1;
      counts.set(key, entry);
    }
  }
  return [...counts.values()]
    .sort(
      (a, b) =>
        b.students.size - a.students.size ||
        b.times - a.times ||
        a.buoc - b.buoc ||
        a.uci.localeCompare(b.uci),
    )
    .slice(0, top)
    .map((entry) => {
      const before = positionBefore(exercise, entry.buoc);
      const move = parseUci(entry.uci);
      const played = before && move ? playMove(before, move) : undefined;
      return {
        buoc: entry.buoc,
        uci: entry.uci,
        san: played?.san ?? entry.uci,
        soHocVien: entry.students.size,
        soLan: entry.times,
      };
    });
}

/** The state of a link at `now`. */
export function linkState(
  link: { readonly hetHan?: unknown; readonly thuHoiLuc?: unknown },
  now = Date.now(),
): 'hoat_dong' | 'het_han' | 'thu_hoi' {
  if (link.thuHoiLuc != null) return 'thu_hoi';
  return new Date(link.hetHan as string).getTime() <= now
    ? 'het_han'
    : 'hoat_dong';
}
