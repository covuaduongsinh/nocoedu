import {
  FILES,
  RANKS,
  boardSvgDataUrl,
  type Color,
  type Square,
} from '@nocoedu/edu-chess';
import { useTranslation } from '@nocobase/i18n/client';
import { cn } from 'cn';
import type { ReactElement } from 'react';

import { Button } from '#components/ui/button';

import { pieceAt } from './model.js';

/** The squares in the order a board shows them, top-left first. */
function squaresFor(orientation: Color): Square[] {
  const ranks = orientation === 'white' ? [...RANKS].reverse() : [...RANKS];
  const files = orientation === 'white' ? [...FILES] : [...FILES].reverse();
  return ranks.flatMap((rank) => files.map((file): Square => `${file}${rank}`));
}

/**
 * A board that shows a position and lets a person act on its squares (D3-05b). The picture is the same SVG the printed
 * worksheet draws (`renderBoardSvg`, screen colours); above it lies a grid of square buttons, so a square can be clicked,
 * reached with the keyboard, or a piece dragged to another square. What a click or a drop means is the caller's.
 */
export function ChessBoard(props: {
  readonly fen: string;
  readonly orientation?: Color;
  readonly selected?: Square;
  readonly targets?: readonly Square[];
  readonly lastMove?: { readonly from: Square; readonly to: Square };
  readonly onSquare?: (square: Square) => void;
  readonly onDrop?: (from: Square, to: Square) => void;
  readonly label: string;
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  const orientation = props.orientation ?? 'white';
  const interactive = Boolean(props.onSquare ?? props.onDrop);
  const picture = boardSvgDataUrl({
    fen: props.fen,
    orientation,
    palette: 'classic',
    size: 480,
    ...(props.lastMove ? { lastMove: props.lastMove } : {}),
  });
  return (
    <div
      className={cn(
        'relative aspect-square w-full max-w-[480px] select-none',
        props.className,
      )}
    >
      <img
        src={picture}
        alt={props.label}
        className='absolute inset-0 h-full w-full'
        draggable={false}
      />
      {interactive ? (
        <div
          role='grid'
          aria-label={props.label}
          className='absolute inset-0 grid grid-cols-8 grid-rows-8'
        >
          {squaresFor(orientation).map((square) => {
            const piece = pieceAt(props.fen, square);
            const isTarget = props.targets?.includes(square) ?? false;
            return (
              <Button
                key={square}
                type='button'
                variant='ghost'
                aria-label={
                  piece
                    ? t('edu.baiTapCo.board.squareWith', {
                        square,
                        piece: t(`edu.baiTapCo.piece.${piece}`),
                      })
                    : square
                }
                aria-pressed={props.selected === square}
                draggable={Boolean(piece && props.onDrop)}
                onClick={() => props.onSquare?.(square)}
                onDragStart={(event) => {
                  event.dataTransfer.setData('text/plain', square);
                  event.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(event) => {
                  if (props.onDrop) event.preventDefault();
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const from = event.dataTransfer.getData('text/plain');
                  if (/^[a-h][1-8]$/u.test(from) && from !== square)
                    props.onDrop?.(from as Square, square);
                }}
                className={cn(
                  'relative h-full w-full rounded-none p-0 outline-none hover:bg-transparent focus-visible:ring-3 focus-visible:ring-ring/70 focus-visible:ring-inset dark:hover:bg-transparent',
                  props.selected === square && 'bg-primary/35',
                  isTarget &&
                    'after:absolute after:inset-[38%] after:rounded-full after:bg-primary/45',
                )}
              />
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
