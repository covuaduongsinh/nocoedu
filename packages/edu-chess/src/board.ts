import type { PieceCode } from './pieces.js';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

export type File = (typeof FILES)[number];
export type Rank = (typeof RANKS)[number];
export type Square = `${File}${Rank}`;
export type Color = 'white' | 'black';

/** Every square, from a8 to h1: the order a FEN lists them in and a white-side board shows them in. */
export const SQUARES: readonly Square[] = [...RANKS]
  .reverse()
  .flatMap((rank) => FILES.map((file): Square => `${file}${rank}`));

/** Which piece stands on which square. Empty squares are absent. */
export type Placement = Partial<Record<Square, PieceCode>>;

const FEN_PIECES: Readonly<Record<string, PieceCode>> = {
  K: 'wK',
  Q: 'wQ',
  R: 'wR',
  B: 'wB',
  N: 'wN',
  P: 'wP',
  k: 'bK',
  q: 'bQ',
  r: 'bR',
  b: 'bB',
  n: 'bN',
  p: 'bP',
};

export function isSquare(value: unknown): value is Square {
  return typeof value === 'string' && /^[a-h][1-8]$/u.test(value);
}

/** The FEN letter of a piece: upper case for white. */
export function pieceLetter(piece: PieceCode): string {
  const letter = piece[1] ?? '';
  return piece[0] === 'w' ? letter : letter.toLowerCase();
}

/**
 * Reads the board field of a FEN. Returns undefined when it is not eight ranks of eight squares, so callers can report
 * a bad board without guessing which part of it is wrong.
 */
export function placementFromBoardFen(board: string): Placement | undefined {
  const ranks = board.split('/');
  if (ranks.length !== 8) return undefined;
  const placement: Placement = {};
  for (const [index, row] of ranks.entries()) {
    const rank = RANKS[7 - index];
    let file = 0;
    for (const char of row) {
      if (/[1-8]/u.test(char)) {
        file += Number(char);
        continue;
      }
      const piece = FEN_PIECES[char];
      if (!piece || file > 7) return undefined;
      placement[`${FILES[file]}${rank}`] = piece;
      file += 1;
    }
    if (file !== 8) return undefined;
  }
  return placement;
}

export function boardFenFromPlacement(placement: Placement): string {
  return [...RANKS]
    .reverse()
    .map((rank) => {
      let row = '';
      let empty = 0;
      for (const file of FILES) {
        const piece = placement[`${file}${rank}`];
        if (!piece) {
          empty += 1;
          continue;
        }
        if (empty) row += String(empty);
        empty = 0;
        row += pieceLetter(piece);
      }
      return empty ? row + String(empty) : row;
    })
    .join('/');
}
