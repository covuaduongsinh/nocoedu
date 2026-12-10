import { Chess, type Square as ChessSquare } from 'chess.js';

import {
  boardFenFromPlacement,
  isSquare,
  placementFromBoardFen,
  type Placement,
} from './board.js';

export const STARTING_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const EMPTY_BOARD_FEN = '8/8/8/8/8/8/8/8';
/** The longest FEN the library stores: a canonical FEN of a full board is well under it. */
export const FEN_MAX = 100;

/** Why a FEN cannot be used as an exercise position; the application translates each value into its own wording. */
export type FenProblem =
  | 'board'
  | 'turn'
  | 'castling'
  | 'enPassant'
  | 'counters'
  | 'empty'
  | 'kings'
  | 'oppositeCheck'
  | 'pawnsOnBackrank';

export type FenCheck =
  | { readonly ok: true; readonly fen: string }
  | { readonly ok: false; readonly problem: FenProblem };

/** The castling rights the pieces on the board can still hold; any other letter is dropped. */
function possibleCastling(placement: Placement, rights: string): string {
  const rooks = { K: 'h1', Q: 'a1', k: 'h8', q: 'a8' } as const;
  const kept = (['K', 'Q', 'k', 'q'] as const).filter((right) => {
    if (!rights.includes(right)) return false;
    const white = right === right.toUpperCase();
    return (
      placement[white ? 'e1' : 'e8'] === (white ? 'wK' : 'bK') &&
      placement[rooks[right]] === (white ? 'wR' : 'bR')
    );
  });
  return kept.length ? kept.join('') : '-';
}

/** An en passant square only counts when a pawn could just have made the double step past it. */
function possibleEnPassant(
  placement: Placement,
  square: string,
  turn: 'w' | 'b',
): string {
  if (!isSquare(square)) return '-';
  if (square[1] !== (turn === 'w' ? '6' : '3')) return '-';
  const pawnSquare = `${square[0]}${turn === 'w' ? '5' : '4'}`;
  if (!isSquare(pawnSquare)) return '-';
  return placement[pawnSquare] === (turn === 'w' ? 'bP' : 'wP') ? square : '-';
}

/**
 * Checks that a FEN describes a position standard chess can be played from, and returns it in canonical form: the
 * missing fields of a board-only FEN filled in, and castling or en passant rights the board cannot have dropped.
 *
 * The browser's editor and the server's write routes both call this, so a position is never stored that the board
 * could not show or the solver could not play.
 */
export function checkFen(input: string): FenCheck {
  const fields = input.trim().split(/\s+/u);
  const placement = placementFromBoardFen(fields[0] ?? '');
  if (!placement || fields.length > 6) return { ok: false, problem: 'board' };
  const turn = fields[1] ?? 'w';
  const castling = fields[2] ?? '-';
  const enPassant = fields[3] ?? '-';
  const half = fields[4] ?? '0';
  const full = fields[5] ?? '1';
  if (turn !== 'w' && turn !== 'b') return { ok: false, problem: 'turn' };
  if (castling !== '-' && !/^(?!.*(.).*\1)[KQkq]{1,4}$/u.test(castling))
    return { ok: false, problem: 'castling' };
  if (enPassant !== '-' && !/^[a-h][36]$/u.test(enPassant))
    return { ok: false, problem: 'enPassant' };
  if (!/^\d{1,4}$/u.test(half) || !/^\d{1,4}$/u.test(full) || Number(full) < 1)
    return { ok: false, problem: 'counters' };

  const pieces = Object.entries(placement);
  if (!pieces.length) return { ok: false, problem: 'empty' };
  const kingsOf = (code: string) => pieces.filter(([, p]) => p === code);
  if (kingsOf('wK').length !== 1 || kingsOf('bK').length !== 1)
    return { ok: false, problem: 'kings' };
  if (pieces.some(([square, p]) => p[1] === 'P' && /[18]$/u.test(square)))
    return { ok: false, problem: 'pawnsOnBackrank' };

  const fen = [
    boardFenFromPlacement(placement),
    turn,
    possibleCastling(placement, castling),
    possibleEnPassant(placement, enPassant, turn),
    String(Number(half)),
    String(Number(full)),
  ].join(' ');
  // The side that is not to move may not be in check: it would mean its king could be taken.
  const chess = new Chess(fen, { skipValidation: true });
  const waitingKing = kingsOf(turn === 'w' ? 'bK' : 'wK')[0]?.[0];
  if (waitingKing && chess.isAttacked(waitingKing as ChessSquare, turn))
    return { ok: false, problem: 'oppositeCheck' };
  return { ok: true, fen };
}

/** Whose turn it is in a FEN that `checkFen` accepted. */
export function sideToMove(fen: string): 'white' | 'black' {
  return fen.trim().split(/\s+/u)[1] === 'b' ? 'black' : 'white';
}
