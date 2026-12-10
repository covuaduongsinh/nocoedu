import { describe, expect, it } from 'vitest';

import {
  checkFen,
  judgeMove,
  parseUci,
  renderBoardSvg,
  replayPuzzle,
  sideToMove,
  solverMoves,
  splitMoves,
  STARTING_FEN,
} from '../src/index.js';

describe('checkFen', () => {
  it('accepts a full FEN and completes a board-only one', () => {
    expect(checkFen(STARTING_FEN)).toEqual({ ok: true, fen: STARTING_FEN });
    expect(checkFen('4k3/8/8/8/8/8/8/4K3')).toEqual({
      ok: true,
      fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1',
    });
  });

  it('drops castling and en passant rights the board cannot have', () => {
    expect(checkFen('4k3/8/8/8/8/8/8/4K3 w KQkq e3 0 1')).toEqual({
      ok: true,
      fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1',
    });
  });

  it('names what is wrong', () => {
    expect(checkFen('nonsense')).toEqual({ ok: false, problem: 'board' });
    expect(checkFen('4k3/8/8/8/8/8/8/4K3 x')).toEqual({
      ok: false,
      problem: 'turn',
    });
    expect(checkFen('8/8/8/8/8/8/8/8')).toEqual({
      ok: false,
      problem: 'empty',
    });
    expect(checkFen('4k3/8/8/8/8/8/8/8')).toEqual({
      ok: false,
      problem: 'kings',
    });
    expect(checkFen('P3k3/8/8/8/8/8/8/4K3')).toEqual({
      ok: false,
      problem: 'pawnsOnBackrank',
    });
    // Black is in check by the rook but it is White to move.
    expect(checkFen('4k3/8/8/8/8/8/8/4RK2 w - - 0 1')).toEqual({
      ok: false,
      problem: 'oppositeCheck',
    });
  });

  it('reads whose turn it is', () => {
    expect(sideToMove('4k3/8/8/8/8/8/8/4K3 b - - 0 1')).toBe('black');
    expect(sideToMove(STARTING_FEN)).toBe('white');
  });
});

// The first row of the Lichess puzzle database (CC0).
const lichess = {
  fen: 'r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24',
  setupMove: 'f2g3',
  solution: ['e6e7', 'b2b1', 'b3c1', 'b1c1', 'h6c1'],
};

describe('replayPuzzle', () => {
  it('plays the setup move, then the solution by the rules', () => {
    const replay = replayPuzzle(lichess);
    expect(replay).toMatchObject({
      ok: true,
      player: 'white',
      sans: ['Rxe7', 'Qb1+', 'Nc1', 'Qxc1+', 'Qxc1'],
    });
    expect(solverMoves(lichess)).toBe(3);
  });

  it('points at the first move that is not legal', () => {
    expect(replayPuzzle({ ...lichess, setupMove: 'a1a8' })).toEqual({
      ok: false,
      problem: 'setupMove',
    });
    expect(
      replayPuzzle({ ...lichess, solution: ['e6e7', 'b2b1', 'h1h8'] }),
    ).toEqual({ ok: false, problem: 'solution', index: 2 });
    expect(replayPuzzle({ ...lichess, solution: [] })).toMatchObject({
      ok: false,
      problem: 'solution',
    });
    expect(replayPuzzle({ ...lichess, fen: 'x' })).toEqual({
      ok: false,
      problem: 'fen',
    });
    expect(
      replayPuzzle({ ...lichess, solution: Array(41).fill('e6e7') }),
    ).toEqual({ ok: false, problem: 'tooLong' });
  });

  it('reads moves typed as text', () => {
    expect(splitMoves(' E2E4, e7e5  g1f3 ')).toEqual(['e2e4', 'e7e5', 'g1f3']);
    expect(parseUci('e7e8q')).toEqual({
      from: 'e7',
      to: 'e8',
      promotion: 'q',
    });
    expect(parseUci('e9e8')).toBeUndefined();
  });
});

describe('judgeMove', () => {
  it('accepts the expected move and answers with the scripted reply', () => {
    const verdict = judgeMove(lichess, 0, parseUci('e6e7')!);
    expect(verdict).toMatchObject({
      verdict: 'correct',
      done: false,
      reply: { from: 'b2', to: 'b1' },
    });
    expect(judgeMove(lichess, 0, parseUci('h6h7')!)).toEqual({
      verdict: 'wrong',
    });
  });

  it('accepts a different mate when the expected move mates', () => {
    // White mates on the back rank with either rook.
    const mate = {
      fen: '6k1/5ppp/8/8/8/8/8/R3R1K1 w - - 0 1',
      solution: ['a1a8'],
    };
    expect(replayPuzzle(mate)).toMatchObject({ ok: true });
    expect(judgeMove(mate, 0, parseUci('e1e8')!)).toMatchObject({
      verdict: 'correct',
      done: true,
    });
    // A move that does not mate is still wrong.
    expect(judgeMove(mate, 0, parseUci('a1a7')!)).toEqual({
      verdict: 'wrong',
    });
  });
});

describe('renderBoardSvg', () => {
  it('draws 64 squares and every piece, with the print colours by default', () => {
    const svg = renderBoardSvg({ fen: STARTING_FEN, title: 'A & B' });
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(
      true,
    );
    expect(svg.match(/<rect x="\d+" y="\d+" width="100"/gu)).toHaveLength(64);
    // One nested picture per piece.
    expect(svg.match(/<svg x=/gu)?.length).toBe(32);
    expect(svg).toContain('#c8c8c8');
    expect(svg).toContain('<title>A &#38; B</title>');
  });

  it('turns the board for black and draws an unreadable FEN as an empty board', () => {
    const black = renderBoardSvg({
      fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1',
      orientation: 'black',
      coordinates: false,
    });
    // The white king on e1 is drawn at the top for black: file e is the fourth column from the left (x = 300).
    expect(black).toContain('<svg x="300" y="0"');
    expect(renderBoardSvg({ fen: 'nonsense' })).not.toContain('<svg x=');
  });
});
