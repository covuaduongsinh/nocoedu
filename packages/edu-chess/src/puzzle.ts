import { isSquare, type Square } from './board.js';
import { checkFen } from './fen.js';
import { gameState, playMove } from './moves.js';

/** The most half-moves a solution may have (the solver's moves and the scripted answers together). */
export const MAX_SOLUTION_MOVES = 40;

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/u;

/** A move in UCI form, such as e2e4 or e7e8q. */
export function isUci(value: unknown): value is string {
  return typeof value === 'string' && UCI.test(value);
}

export interface UciMove {
  readonly from: Square;
  readonly to: Square;
  readonly promotion?: 'q' | 'r' | 'b' | 'n';
}

export function parseUci(uci: string): UciMove | undefined {
  if (!isUci(uci)) return undefined;
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promotion = uci[4];
  if (!isSquare(from) || !isSquare(to)) return undefined;
  return promotion
    ? { from, to, promotion: promotion as NonNullable<UciMove['promotion']> }
    : { from, to };
}

export function toUci(move: {
  from: string;
  to: string;
  promotion?: string;
}): string {
  return `${move.from}${move.to}${move.promotion ?? ''}`;
}

/** Splits a solution typed or stored as text ("e2e4 e7e5", commas allowed) into its moves, lower-cased. */
export function splitMoves(text: string): string[] {
  return text
    .trim()
    .toLowerCase()
    .split(/[\s,;]+/u)
    .filter(Boolean);
}

/**
 * An exercise: from `fen`, the opponent may first play `setupMove` (the Lichess convention, which shows how the
 * position arose), then the solver plays the even moves of `solution` and the opponent answers with the odd ones.
 */
export interface Puzzle {
  readonly fen: string;
  readonly setupMove?: string | null;
  readonly solution: readonly string[];
}

export type PuzzleProblem = 'fen' | 'setupMove' | 'solution' | 'tooLong';

export type PuzzleReplay =
  | {
      readonly ok: true;
      /** The FEN as `checkFen` wrote it. */
      readonly fen: string;
      /** The position the solver starts from: after the setup move. */
      readonly startFen: string;
      readonly player: 'white' | 'black';
      /** The position after each solution move. */
      readonly positions: readonly string[];
      readonly sans: readonly string[];
    }
  | {
      readonly ok: false;
      readonly problem: PuzzleProblem;
      /** For a solution move: which one (0 for the first). */
      readonly index?: number;
    };

/**
 * Replays an exercise by the rules. Answers the position the solver starts from, whose turn that is and the positions
 * after each solution move, or the first part that does not hold.
 */
export function replayPuzzle(puzzle: Puzzle): PuzzleReplay {
  const fen = checkFen(puzzle.fen);
  if (!fen.ok) return { ok: false, problem: 'fen' };
  if (puzzle.solution.length === 0)
    return { ok: false, problem: 'solution', index: 0 };
  if (puzzle.solution.length > MAX_SOLUTION_MOVES)
    return { ok: false, problem: 'tooLong' };
  let position = fen.fen;
  if (puzzle.setupMove) {
    const move = parseUci(puzzle.setupMove);
    const played = move && playMove(position, move);
    if (!played) return { ok: false, problem: 'setupMove' };
    position = played.fen;
  }
  const startFen = position;
  const positions: string[] = [];
  const sans: string[] = [];
  for (const [index, uci] of puzzle.solution.entries()) {
    const move = parseUci(uci);
    const played = move && playMove(position, move);
    if (!played) return { ok: false, problem: 'solution', index };
    position = played.fen;
    positions.push(position);
    sans.push(played.san);
  }
  return {
    ok: true,
    fen: fen.fen,
    startFen,
    player: startFen.split(' ')[1] === 'b' ? 'black' : 'white',
    positions,
    sans,
  };
}

export type MoveVerdict =
  | {
      readonly verdict: 'correct';
      readonly fen: string;
      readonly reply?: UciMove & { readonly fen: string };
      readonly done: boolean;
    }
  | { readonly verdict: 'wrong' };

/**
 * Judges the solver's move at `step` (0 for the first solver move, 1 for the second…). The expected move is right, and
 * so is any other move that mates when the expected one mates too: an exercise about mating should not punish a
 * different mate. On a correct move the opponent's scripted answer, if any, comes with it.
 */
export function judgeMove(
  puzzle: Puzzle,
  step: number,
  move: UciMove,
): MoveVerdict {
  const replay = replayPuzzle(puzzle);
  if (!replay.ok) return { verdict: 'wrong' };
  const index = step * 2;
  const expected = puzzle.solution[index];
  if (expected === undefined) return { verdict: 'wrong' };
  const before = index === 0 ? replay.startFen : replay.positions[index - 1];
  const after = replay.positions[index];
  if (before === undefined || after === undefined) return { verdict: 'wrong' };
  const played = playMove(before, move);
  if (!played) return { verdict: 'wrong' };
  const uci = toUci(move);
  const exact = uci === expected || (!move.promotion && expected === `${uci}q`);
  const alternativeMate =
    !exact &&
    gameState(after) === 'checkmate' &&
    gameState(played.fen) === 'checkmate';
  if (!exact && !alternativeMate) return { verdict: 'wrong' };
  if (alternativeMate || index + 1 >= puzzle.solution.length)
    return { verdict: 'correct', fen: played.fen, done: true };
  const reply = parseUci(puzzle.solution[index + 1] ?? '');
  const replyFen = replay.positions[index + 1];
  if (!reply || replyFen === undefined)
    return { verdict: 'correct', fen: played.fen, done: true };
  return {
    verdict: 'correct',
    fen: played.fen,
    reply: { ...reply, fen: replyFen },
    done: index + 2 >= puzzle.solution.length,
  };
}

/** How many moves the solver has to find. */
export function solverMoves(puzzle: Pick<Puzzle, 'solution'>): number {
  return Math.ceil(puzzle.solution.length / 2);
}
