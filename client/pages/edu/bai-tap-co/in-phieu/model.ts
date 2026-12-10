import { replayPuzzle, splitMoves } from '@nocoedu/edu-chess';

/**
 * The A4 worksheet of a set of exercises (D3-07), without a DOM: which board goes on which page, whose turn it is on
 * each, and the answer lines. The sheet carries no student data, so printing it writes no export log.
 */
export const BOARDS_PER_PAGE = [4, 6, 9, 12] as const;
export type BoardsPerPage = (typeof BOARDS_PER_PAGE)[number];

/** Columns and rows of the board grid of one A4 page (portrait). */
export const GRID: Readonly<
  Record<BoardsPerPage, { columns: number; rows: number }>
> = {
  4: { columns: 2, rows: 2 },
  6: { columns: 2, rows: 3 },
  9: { columns: 3, rows: 3 },
  12: { columns: 3, rows: 4 },
};

/** Answer lines on one page of answers. */
export const ANSWERS_PER_PAGE = 30;

export interface SheetExercise {
  readonly ten: string;
  readonly fen: string;
  readonly nuocMoDau: string | null;
  readonly loiGiai: string;
}

export interface SheetBoard {
  /** The number printed on the board, from 1. */
  readonly so: number;
  readonly ten: string;
  /** The position the student solves: after the setup move. */
  readonly fen: string;
  readonly player: 'white' | 'black';
  /** The solution in SAN with move numbers, for the answer page. */
  readonly answer: string;
}

export interface Worksheet {
  readonly pages: readonly (readonly SheetBoard[])[];
  readonly answerPages: readonly (readonly SheetBoard[])[];
  /** Exercises left out because their position or solution no longer replays (counted for the page to say so). */
  readonly skipped: number;
}

export function paginate<T>(items: readonly T[], size: number): T[][] {
  const pages: T[][] = [];
  for (let start = 0; start < items.length; start += size)
    pages.push(items.slice(start, start + size));
  return pages;
}

/** SAN moves numbered from a position: "1. Qe7 Rf6 2. Qxf6#", or "1... Rf6 2. Qe7" when Black starts. */
export function numberedLine(fen: string, sans: readonly string[]): string {
  const fields = fen.trim().split(/\s+/u);
  let number = Math.max(1, Number(fields[5]) || 1);
  let white = fields[1] !== 'b';
  const parts: string[] = [];
  for (const [index, san] of sans.entries()) {
    if (white) parts.push(`${number}. ${san}`);
    else parts.push(index === 0 ? `${number}... ${san}` : san);
    if (!white) number += 1;
    white = !white;
  }
  return parts.join(' ');
}

/**
 * Lays out a worksheet: each exercise replayed by the rules (its board is the position after `nuocMoDau`), numbered in
 * the order of the set, so many to a page, and optionally the answers on pages of their own.
 */
export function buildWorksheet(
  exercises: readonly SheetExercise[],
  perPage: BoardsPerPage,
  withAnswers: boolean,
): Worksheet {
  const boards: SheetBoard[] = [];
  let skipped = 0;
  for (const exercise of exercises) {
    const replay = replayPuzzle({
      fen: exercise.fen,
      setupMove: exercise.nuocMoDau,
      solution: splitMoves(exercise.loiGiai),
    });
    if (!replay.ok) {
      skipped += 1;
      continue;
    }
    boards.push({
      so: boards.length + 1,
      ten: exercise.ten,
      fen: replay.startFen,
      player: replay.player,
      answer: numberedLine(replay.startFen, replay.sans),
    });
  }
  return {
    pages: paginate(boards, perPage),
    answerPages: withAnswers ? paginate(boards, ANSWERS_PER_PAGE) : [],
    skipped,
  };
}
