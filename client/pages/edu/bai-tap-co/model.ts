import {
  EMPTY_BOARD_FEN,
  boardFenFromPlacement,
  checkFen,
  placementFromBoardFen,
  playMove,
  toUci,
  type PieceCode,
  type Square,
} from '@nocoedu/edu-chess';

/**
 * The pure part of the exercise editor (D3-05b): placing pieces, recording a solution by playing it, and reading the
 * ids of Lichess puzzles a person pasted. The page keeps only what these return; the server checks everything again.
 */

/** The fields of a FEN after the board: whose turn, castling, en passant and the counters. */
function restOf(fen: string): string[] {
  const fields = fen.trim().split(/\s+/u);
  return [
    fields[1] ?? 'w',
    fields[2] ?? '-',
    fields[3] ?? '-',
    fields[4] ?? '0',
    fields[5] ?? '1',
  ];
}

/** Puts a piece on a square, or empties it; the other fields of the FEN stay. */
export function placePiece(
  fen: string,
  square: Square,
  piece: PieceCode | null,
): string {
  const placement =
    placementFromBoardFen(fen.trim().split(/\s+/u)[0] ?? '') ?? {};
  const next = { ...placement };
  if (piece) next[square] = piece;
  else delete next[square];
  const [turn, , , half, full] = restOf(fen);
  // Castling is offered for every king and rook still at home: `checkFen` drops what the board cannot have.
  return [boardFenFromPlacement(next), turn, 'KQkq', '-', half, full].join(' ');
}

/** The same position with the other side to move. */
export function withTurn(fen: string, turn: 'w' | 'b'): string {
  const board = fen.trim().split(/\s+/u)[0] ?? EMPTY_BOARD_FEN;
  const [, castling, enPassant, half, full] = restOf(fen);
  return [board, turn, castling, enPassant, half, full].join(' ');
}

/** The piece on a square of a FEN. */
export function pieceAt(fen: string, square: Square): PieceCode | undefined {
  return placementFromBoardFen(fen.trim().split(/\s+/u)[0] ?? '')?.[square];
}

/** A canonical FEN, or undefined when it is not a position an exercise may start from. */
export function usableFen(fen: string): string | undefined {
  const checked = checkFen(fen);
  return checked.ok ? checked.fen : undefined;
}

export interface Recorded {
  /** UCI moves as played, the setup move first when there is one. */
  readonly uci: readonly string[];
  readonly san: readonly string[];
  /** The position after the last move. */
  readonly fen: string;
}

/** Replays recorded moves from a position. Stops at the first move that is not legal there. */
export function replay(fen: string, moves: readonly string[]): Recorded {
  let current = fen;
  const uci: string[] = [];
  const san: string[] = [];
  for (const move of moves) {
    const played = playMove(current, move);
    if (!played) break;
    uci.push(toUci(played));
    san.push(played.san);
    current = played.fen;
  }
  return { uci, san, fen: current };
}

/**
 * Plays a move on the board of the recorder: from one square to another, as a queen unless another piece is chosen
 * when a pawn reaches the last rank. Answers the move in UCI, or undefined when it is not legal.
 */
export function moveOnBoard(
  fen: string,
  from: Square,
  to: Square,
  promotion: 'q' | 'r' | 'b' | 'n' = 'q',
): string | undefined {
  const piece = pieceAt(fen, from);
  const promotes =
    piece?.[1] === 'P' && (to[1] === '8' || to[1] === '1') ? promotion : '';
  const played = playMove(fen, {
    from,
    to,
    ...(promotes ? { promotion: promotes } : {}),
  });
  return played ? toUci(played) : undefined;
}

/** Splits recorded moves into the setup move (the opponent's move, when the first one is one) and the solution. */
export function splitRecording(
  moves: readonly string[],
  firstIsSetup: boolean,
): { nuocMoDau: string | null; loiGiai: string[] } {
  return firstIsSetup
    ? { nuocMoDau: moves[0] ?? null, loiGiai: moves.slice(1) }
    : { nuocMoDau: null, loiGiai: [...moves] };
}

/** The ids in what a person pasted: bare ids or puzzle links, separated by spaces, commas or new lines. */
export function lichessIds(text: string): string[] {
  const ids = text
    .split(/[\s,;]+/u)
    .map(
      (part) =>
        /lichess\.org\/training\/([A-Za-z0-9]+)/u.exec(part)?.[1] ?? part,
    )
    .filter((part) => /^[A-Za-z0-9]{5,8}$/u.test(part));
  return [...new Set(ids)];
}
