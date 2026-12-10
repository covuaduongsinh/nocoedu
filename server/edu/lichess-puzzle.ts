import { z } from 'zod';

import { DO_KHO_MAX, DO_KHO_MIN, checkExercise } from './bai-tap-co.js';

/**
 * Reading puzzles of the Lichess puzzle database (D3-05b): `https://lichess.org/api/puzzle/{id}`, whose data is CC0.
 * Only the puzzle id leaves the server; nothing of the club goes with it. The answer is checked by the same rules as an
 * exercise a coach writes, and nothing is stored here: the person saves what they chose through `/baiTapCo/luu`.
 *
 * `puzzle.fen` is the position the solver plays from (the opponent's move is already made), so an exercise from Lichess
 * has no setup move; `puzzle.solution` is the solution in UCI, both sides' moves.
 */
export const LICHESS_PUZZLE_URL = 'https://lichess.org/api/puzzle/';
/** Ids one request reads, one after another. */
export const MAX_LICHESS_IDS = 20;
export const LICHESS_TIMEOUT_MS = 10_000;

/** A puzzle id of Lichess: five to eight letters and digits. */
export const LICHESS_ID = /^[A-Za-z0-9]{5,8}$/u;

const LichessAnswer = z.object({
  puzzle: z.object({
    id: z.string(),
    fen: z.string().max(120),
    solution: z.array(z.string()).min(1).max(40),
    rating: z.number().int().optional(),
    themes: z.array(z.string().max(40)).max(30).optional(),
  }),
});

export interface LichessPuzzle {
  readonly ma: string;
  readonly fen: string;
  readonly loiGiai: string;
  readonly startFen: string;
  readonly nguoiGiai: 'white' | 'black';
  readonly nuocSan: readonly string[];
  readonly doKho: number | null;
  readonly chuDe: readonly string[];
}

/** The exercise a Lichess answer describes, or undefined when it is not one the rules accept. */
export function readLichessPuzzle(
  id: string,
  body: unknown,
): LichessPuzzle | undefined {
  const parsed = LichessAnswer.safeParse(body);
  if (!parsed.success || parsed.data.puzzle.id !== id) return undefined;
  const { puzzle } = parsed.data;
  const checked = checkExercise({
    fen: puzzle.fen,
    nuocMoDau: null,
    loiGiai: puzzle.solution,
  });
  if (!checked.ok) return undefined;
  const rating = puzzle.rating;
  return {
    ma: id,
    fen: checked.fen,
    loiGiai: checked.loiGiai,
    startFen: checked.startFen,
    nguoiGiai: checked.player,
    nuocSan: checked.sans,
    doKho:
      rating !== undefined && rating >= DO_KHO_MIN && rating <= DO_KHO_MAX
        ? rating
        : null,
    chuDe: puzzle.themes ?? [],
  };
}

export type LichessProblem =
  'NOT_FOUND' | 'UNAVAILABLE' | 'INVALID' | 'RATE_LIMITED';

export type LichessRead =
  | { readonly ok: true; readonly puzzle: LichessPuzzle }
  | { readonly ok: false; readonly code: LichessProblem };

/** Reads one puzzle. A 429 answers `RATE_LIMITED`, which tells the caller to stop asking. */
export async function fetchLichessPuzzle(id: string): Promise<LichessRead> {
  let response: Response;
  try {
    response = await fetch(`${LICHESS_PUZZLE_URL}${encodeURIComponent(id)}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(LICHESS_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, code: 'UNAVAILABLE' };
  }
  if (response.status === 429) return { ok: false, code: 'RATE_LIMITED' };
  if (response.status === 404) return { ok: false, code: 'NOT_FOUND' };
  if (!response.ok) return { ok: false, code: 'UNAVAILABLE' };
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { ok: false, code: 'INVALID' };
  }
  const puzzle = readLichessPuzzle(id, body);
  return puzzle ? { ok: true, puzzle } : { ok: false, code: 'INVALID' };
}
