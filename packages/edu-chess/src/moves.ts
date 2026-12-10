import { Chess } from 'chess.js';

import type { Square } from './board.js';

function load(fen: string): Chess | undefined {
  try {
    return new Chess(fen, { skipValidation: true });
  } catch {
    return undefined;
  }
}

export interface PlayedMove {
  readonly san: string;
  readonly from: Square;
  readonly to: Square;
  readonly promotion?: string;
  /** The position after the move. */
  readonly fen: string;
}

/** Plays one move from a position, or answers undefined when it is not legal there. */
export function playMove(
  fen: string,
  move: string | { from: string; to: string; promotion?: string },
): PlayedMove | undefined {
  const chess = load(fen);
  if (!chess) return undefined;
  try {
    const played = chess.move(move);
    return {
      san: played.san,
      from: played.from,
      to: played.to,
      ...(played.promotion ? { promotion: played.promotion } : {}),
      fen: chess.fen(),
    };
  } catch {
    return undefined;
  }
}

/** The squares the piece on `from` can legally move to. */
export function legalTargets(fen: string, from: Square): Square[] {
  return (
    load(fen)
      ?.moves({ square: from, verbose: true })
      .map((move) => move.to) ?? []
  );
}

/** Whether the side to move is mated, stalemated, in check or none of these. */
export function gameState(
  fen: string,
): 'checkmate' | 'stalemate' | 'check' | 'playing' {
  const chess = load(fen);
  if (!chess) return 'playing';
  if (chess.isCheckmate()) return 'checkmate';
  if (chess.isStalemate()) return 'stalemate';
  return chess.inCheck() ? 'check' : 'playing';
}
