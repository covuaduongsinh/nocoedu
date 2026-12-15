import { boardSvgDataUrl } from '@nocoedu/edu-chess';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { GRID, type BoardsPerPage, type Worksheet } from './model.js';

/** An A4 page inside 10 mm margins. */
const PAGE_STYLE = {
  width: '190mm',
  height: '277mm',
  breakAfter: 'page',
  breakInside: 'avoid',
  overflow: 'hidden',
} as const;

function Heading(props: {
  readonly title: string;
  readonly page: number;
  readonly pages: number;
}): ReactElement {
  const { t } = useTranslation();
  return (
    // ui-component-exception: printed worksheet is paper; its rule line stays black in every theme because paper has no dark mode
    <header className='mb-3 flex flex-col gap-2 border-b border-black pb-2'>
      <div className='flex items-baseline justify-between gap-4'>
        <h1 className='text-lg font-bold'>{props.title}</h1>
        <span className='text-xs'>
          {t('edu.baiTapCo.print.pageOf', {
            page: props.page,
            pages: props.pages,
          })}
        </span>
      </div>
      <div className='flex gap-8 text-sm'>
        <span className='flex-1'>
          {t('edu.baiTapCo.print.student')}: ____________________________
        </span>
        <span>{t('edu.baiTapCo.print.date')}: ____ / ____ / ________</span>
      </div>
    </header>
  );
}

/**
 * The printed worksheet (D3-07): boards in a grid, the side to move and a line for the student's answer under each,
 * then the answer pages when asked. The boards are the fixed print picture of `renderBoardSvg`; the paper colours are
 * fixed too (black on white), since paper has no theme.
 */
export function WorksheetSheet(props: {
  readonly title: string;
  readonly sheet: Worksheet;
  readonly perPage: BoardsPerPage;
}): ReactElement {
  const { t } = useTranslation();
  const { columns, rows } = GRID[props.perPage];
  const total = props.sheet.pages.length + props.sheet.answerPages.length;
  return (
    // ui-component-exception: printed worksheet is paper; the sheet ground stays white in every theme because paper has no dark mode
    <div className='bg-white'>
      {props.sheet.pages.map((boards, index) => (
        // ui-component-exception: printed worksheet is paper; its ink stays black in every theme because paper has no dark mode
        <section
          key={boards[0]?.so ?? index}
          data-sheet-page='boards'
          className='flex flex-col text-black'
          style={PAGE_STYLE}
        >
          <Heading title={props.title} page={index + 1} pages={total} />
          <div
            className='grid min-h-0 flex-1 gap-x-6 gap-y-3'
            style={{
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
            }}
          >
            {boards.map((board) => (
              <figure key={board.so} className='flex min-h-0 flex-col gap-1'>
                <figcaption className='truncate text-xs font-semibold'>
                  {board.so}. {board.ten}
                </figcaption>
                <div className='flex min-h-0 flex-1 items-center justify-center'>
                  <img
                    src={boardSvgDataUrl({
                      fen: board.fen,
                      orientation: board.player,
                      palette: 'print',
                      size: 400,
                    })}
                    alt={t('edu.baiTapCo.print.boardAlt', { so: board.so })}
                    className='h-full max-h-full w-auto max-w-full object-contain'
                  />
                </div>
                <p className='text-xs font-medium'>
                  {board.player === 'white'
                    ? t('edu.baiTapCo.whiteToMove')
                    : t('edu.baiTapCo.blackToMove')}
                </p>
                <p className='text-xs'>
                  {t('edu.baiTapCo.print.answerLine')}:
                  ______________________________
                </p>
              </figure>
            ))}
          </div>
        </section>
      ))}
      {props.sheet.answerPages.map((boards, index) => (
        // ui-component-exception: printed worksheet is paper; its ink stays black in every theme because paper has no dark mode
        <section
          key={`dap-an-${boards[0]?.so ?? index}`}
          data-sheet-page='answers'
          className='flex flex-col text-black'
          style={PAGE_STYLE}
        >
          <Heading
            title={`${props.title} · ${t('edu.baiTapCo.print.answers')}`}
            page={props.sheet.pages.length + index + 1}
            pages={total}
          />
          <ol className='flex flex-col gap-1.5 text-sm'>
            {boards.map((board) => (
              <li key={board.so} className='flex gap-2'>
                <span className='w-8 shrink-0 font-semibold tabular-nums'>
                  {board.so}.
                </span>
                <span className='w-48 shrink-0 truncate'>{board.ten}</span>
                <span className='font-mono'>{board.answer}</span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
