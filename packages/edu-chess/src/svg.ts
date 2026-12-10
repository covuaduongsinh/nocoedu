import {
  FILES,
  RANKS,
  SQUARES,
  placementFromBoardFen,
  type Color,
  type Square,
} from './board.js';
import { PIECE_SVG, type PieceCode } from './pieces.js';

/**
 * Square colours of a board picture. They are picture colours, fixed on purpose like the A4 sheet: a printed or shared
 * board cannot follow the theme or dark mode. `print` keeps ink low and contrast high on paper.
 */
export const BOARD_PALETTES = {
  classic: {
    light: '#eeeed2',
    dark: '#7d945d',
    coordinateOnLight: '#5d7340',
    coordinateOnDark: '#f4f4e2',
  },
  print: {
    light: '#ffffff',
    dark: '#c8c8c8',
    coordinateOnLight: '#555555',
    coordinateOnDark: '#333333',
  },
} as const;
export type BoardPalette = keyof typeof BOARD_PALETTES;

export interface BoardSvgOptions {
  /** A FEN or just its board field. An unreadable board draws empty squares. */
  readonly fen: string;
  readonly orientation?: Color;
  /** The last move, shaded on both squares. */
  readonly lastMove?: { readonly from: Square; readonly to: Square };
  readonly coordinates?: boolean;
  /** `print` by default. */
  readonly palette?: BoardPalette;
  /** Pixel width and height of the picture; it scales freely either way. */
  readonly size?: number;
  /** Accessible name of the picture. */
  readonly title?: string;
}

const SQUARE = 100;
const PIECE_BODY = Object.fromEntries(
  Object.entries(PIECE_SVG).map(([code, svg]) => [
    code,
    svg.replace(/^<svg[^>]*>/u, '').replace(/<\/svg>\s*$/u, ''),
  ]),
) as Readonly<Record<PieceCode, string>>;

function escapeText(text: string): string {
  return text.replace(/[&<>"']/gu, (char) => `&#${char.charCodeAt(0)};`);
}

/** Top-left corner of a square in board units for the given orientation. */
function corner(square: Square, orientation: Color): { x: number; y: number } {
  const file = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rank = RANKS.indexOf(square[1] as (typeof RANKS)[number]);
  return orientation === 'white'
    ? { x: file * SQUARE, y: (7 - rank) * SQUARE }
    : { x: (7 - file) * SQUARE, y: rank * SQUARE };
}

/**
 * Draws a board as a standalone SVG document, with fixed colours, so the screen, the printed worksheet and its answer
 * page all show a position the same way. Pure string work: no DOM, no Node API.
 */
export function renderBoardSvg(options: BoardSvgOptions): string {
  const orientation = options.orientation ?? 'white';
  const palette = BOARD_PALETTES[options.palette ?? 'print'];
  const placement =
    placementFromBoardFen(options.fen.trim().split(/\s+/u)[0] ?? '') ?? {};
  const parts: string[] = [];

  for (const square of SQUARES) {
    const { x, y } = corner(square, orientation);
    const fileIndex = FILES.indexOf(square[0] as (typeof FILES)[number]);
    const rankIndex = RANKS.indexOf(square[1] as (typeof RANKS)[number]);
    const light = (fileIndex + rankIndex) % 2 === 1;
    parts.push(
      `<rect x="${x}" y="${y}" width="${SQUARE}" height="${SQUARE}" fill="${light ? palette.light : palette.dark}"/>`,
    );
  }
  if (options.lastMove) {
    for (const square of [options.lastMove.from, options.lastMove.to]) {
      const { x, y } = corner(square, orientation);
      parts.push(
        `<rect x="${x}" y="${y}" width="${SQUARE}" height="${SQUARE}" fill="#e6c229" fill-opacity="0.38"/>`,
      );
    }
  }
  if (options.coordinates !== false) {
    const font =
      'font-family="Arial, Helvetica, sans-serif" font-size="17" font-weight="700"';
    for (let index = 0; index < 8; index++) {
      const file = orientation === 'white' ? FILES[index] : FILES[7 - index];
      const rank = orientation === 'white' ? RANKS[7 - index] : RANKS[index];
      // The bottom-row file letters and left-column rank numbers sit inside their squares, in the opposite colour.
      const fileOnLight = index % 2 === 1;
      parts.push(
        `<text x="${index * SQUARE + SQUARE - 6}" y="${8 * SQUARE - 6}" text-anchor="end" ${font} fill="${fileOnLight ? palette.coordinateOnLight : palette.coordinateOnDark}">${file}</text>`,
      );
      const rankOnLight = index % 2 === 0;
      parts.push(
        `<text x="5" y="${index * SQUARE + 19}" ${font} fill="${rankOnLight ? palette.coordinateOnLight : palette.coordinateOnDark}">${rank}</text>`,
      );
    }
  }
  for (const [square, piece] of Object.entries(placement) as [
    Square,
    PieceCode,
  ][]) {
    const { x, y } = corner(square, orientation);
    parts.push(
      `<svg x="${x}" y="${y}" width="${SQUARE}" height="${SQUARE}" viewBox="0 0 800 800">${PIECE_BODY[piece]}</svg>`,
    );
  }
  // A thin frame so a white square on the edge does not melt into white paper.
  parts.push(
    `<rect x="1" y="1" width="798" height="798" fill="none" stroke="#333333" stroke-width="2"/>`,
  );

  const size = options.size ?? 400;
  const title = options.title
    ? `<title>${escapeText(options.title)}</title>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="${size}" height="${size}" role="img">${title}${parts.join('')}</svg>`;
}

/** The same picture as a `data:` URL, for an `<img>`. */
export function boardSvgDataUrl(options: BoardSvgOptions): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderBoardSvg(options))}`;
}
