import { legalTargets, type Color, type Square } from '@nocoedu/edu-chess';
import { ApiClientError, useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { cn } from 'cn';
import { useEffect, useState, type ReactElement } from 'react';
import { Navigate, useLocation } from 'react-router';

import { Button } from '#components/ui/button';

import { ChessBoard } from './edu/bai-tap-co/board.js';
import { moveOnBoard, pieceAt } from './edu/bai-tap-co/model.js';
import { formatDayVn } from './edu/format.js';
import { SelectField } from './edu/form-parts.js';

type ExerciseState = 'dang_lam' | 'dung' | 'xem_loi_giai';

interface PublicExercise {
  readonly so: number;
  readonly ten: string;
  readonly goiY: string | null;
  readonly nguoiGiai: Color;
  readonly soNuocCanTim: number;
  readonly nuocMoDau: string | null;
  readonly fen: string;
  readonly buoc: number;
  readonly trangThai: ExerciseState;
  readonly soLanSai: number;
}

interface Opened {
  readonly ten: string;
  readonly hanNop: string | null;
  readonly choXemLoiGiai: boolean;
  readonly baiTap: readonly PublicExercise[];
}

interface SolutionMove {
  readonly from: Square;
  readonly to: Square;
  readonly fen: string;
  readonly san: string;
}

type Move = { readonly from: Square; readonly to: Square };

type Loaded =
  | { readonly state: 'loading' }
  | { readonly state: 'off' }
  | { readonly state: 'unavailable' }
  | { readonly state: 'limited' }
  | { readonly state: 'failed' }
  | { readonly state: 'ready'; readonly data: Opened };

const failure = (error: unknown): { status?: number; reason?: string } =>
  error instanceof ApiClientError ? error : {};

/** What a failed open means: a dead link, too many tries, or no such paths at all (the feature is off). */
function stateOf(error: unknown): Loaded {
  const { status, reason } = failure(error);
  if (reason === 'EDU_BTVN_LINK_UNAVAILABLE' || status === 400)
    return { state: 'unavailable' };
  if (status === 429) return { state: 'limited' };
  if (status === 404) return { state: 'off' };
  return { state: 'failed' };
}

const asMove = (uci: string | null): Move | undefined =>
  uci && uci.length >= 4
    ? { from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square }
    : undefined;

/**
 * `/bt#<token>`: a student's homework by link (D3-06). No account: the token in the address fragment is the key, sent
 * only in request bodies. Closed unless the deployment turns it on (`EDU_BTVN_PUBLIC_PAGE`); while it is off the server
 * has no such paths and this page goes where any unknown address goes. The server judges every move; the page never
 * holds a move of the solution the student has not played. Nothing on it names the child.
 */
export default function HomeworkLinkPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  // The token of the link: after `#`, so it never reaches a server log, a proxy or a referrer.
  const token = useLocation().hash.replace(/^#/u, '');
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState<Square>();
  const [lastMove, setLastMove] = useState<Move>();
  const [promotion, setPromotion] = useState<'q' | 'r' | 'b' | 'n'>('q');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: 'ok' | 'bad'; text: string }>();
  const [solution, setSolution] = useState<{
    bai: number;
    moves: readonly SolutionMove[];
    at: number;
  }>();

  useEffect(() => {
    let live = true;
    api
      .request<{ data: Opened }>({
        path: 'btvnCongKhai/mo',
        method: 'POST',
        json: { token },
      })
      .then((body) => {
        if (live) setLoaded({ state: 'ready', data: body.data });
      })
      .catch((error: unknown) => {
        if (live) setLoaded(stateOf(error));
      });
    return () => {
      live = false;
    };
  }, [api, token, version]);

  /** Changes one exercise as the server answered. */
  const patch = (so: number, change: Partial<PublicExercise>): void =>
    setLoaded((before) =>
      before.state === 'ready'
        ? {
            state: 'ready',
            data: {
              ...before.data,
              baiTap: before.data.baiTap.map((item) =>
                item.so === so ? { ...item, ...change } : item,
              ),
            },
          }
        : before,
    );

  if (loaded.state === 'off') return <Navigate to='/' replace />;

  const data = loaded.state === 'ready' ? loaded.data : undefined;
  const exercise = data?.baiTap[current];
  const solved = data?.baiTap.filter((item) => item.trangThai === 'dung');
  const playing = exercise?.trangThai === 'dang_lam' && !busy;
  const showing =
    solution && exercise && solution.bai === exercise.so ? solution : undefined;
  const shownFen = showing
    ? (showing.moves[showing.at]?.fen ?? exercise?.fen ?? '')
    : (exercise?.fen ?? '');
  const shownMove = showing
    ? showing.moves[showing.at]
    : (lastMove ??
      (exercise && exercise.buoc === 0
        ? asMove(exercise.nuocMoDau)
        : undefined));
  const promotes =
    selected !== undefined &&
    exercise !== undefined &&
    pieceAt(exercise.fen, selected)?.[1] === 'P' &&
    selected[1] === (exercise.nguoiGiai === 'white' ? '7' : '2');

  const pick = (index: number): void => {
    setCurrent(index);
    setSelected(undefined);
    setLastMove(undefined);
    setNote(undefined);
  };

  const play = async (from: Square, to: Square): Promise<void> => {
    if (!exercise || !playing) return;
    const uci = moveOnBoard(exercise.fen, from, to, promotion);
    setSelected(undefined);
    if (!uci) return;
    setBusy(true);
    setNote(undefined);
    try {
      const body = await api.request<{
        data: {
          ketQua: 'sai' | 'dung';
          buoc: number;
          soLanSai: number;
          xong?: boolean;
          trangThai?: ExerciseState;
          traLoi?: Move | null;
          fen: string;
        };
      }>({
        path: 'btvnCongKhai/nuoc',
        method: 'POST',
        json: { token, bai: exercise.so, buoc: exercise.buoc, nuoc: uci },
      });
      const answer = body.data;
      const right = answer.ketQua === 'dung';
      // Too many wrong moves at one step close the exercise, not solved.
      const stopped = !right && answer.trangThai === 'xem_loi_giai';
      patch(exercise.so, {
        buoc: answer.buoc,
        soLanSai: answer.soLanSai,
        fen: answer.fen,
        trangThai:
          right && answer.xong
            ? 'dung'
            : stopped
              ? 'xem_loi_giai'
              : exercise.trangThai,
      });
      setLastMove(right ? (answer.traLoi ?? { from, to }) : undefined);
      setNote(
        right
          ? {
              tone: 'ok',
              text: answer.xong ? t('edu.bt.solved') : t('edu.bt.right'),
            }
          : {
              tone: 'bad',
              text: stopped ? t('edu.bt.stopped') : t('edu.bt.wrong'),
            },
      );
    } catch (error) {
      const { status } = failure(error);
      if (status === 409 || status === 400) {
        // Another tab or a double tap moved on: take the server's state again.
        setNote({ tone: 'bad', text: t('edu.bt.refreshed') });
        setVersion((value) => value + 1);
      } else if (status === 429)
        setNote({ tone: 'bad', text: t('edu.bt.limited') });
      else setLoaded(stateOf(error));
    } finally {
      setBusy(false);
    }
  };

  const onSquare = (square: Square): void => {
    if (!exercise || !playing) return;
    if (selected && selected !== square) {
      void play(selected, square);
      return;
    }
    const piece = pieceAt(exercise.fen, square);
    const mine =
      piece !== undefined &&
      (piece[0] === 'w') === (exercise.nguoiGiai === 'white');
    setSelected(mine && selected !== square ? square : undefined);
  };

  const reveal = async (): Promise<void> => {
    if (!exercise || busy) return;
    setBusy(true);
    try {
      const body = await api.request<{
        data: { trangThai: ExerciseState; nuoc: SolutionMove[] };
      }>({
        path: 'btvnCongKhai/xemLoiGiai',
        method: 'POST',
        json: { token, bai: exercise.so },
      });
      setSolution({ bai: exercise.so, moves: body.data.nuoc, at: 0 });
      patch(exercise.so, { trangThai: body.data.trangThai });
      setNote(undefined);
    } catch (error) {
      const { status } = failure(error);
      if (status === 429) setNote({ tone: 'bad', text: t('edu.bt.limited') });
      else if (status === 400 || status === 403 || status === 409)
        setNote({ tone: 'bad', text: t('edu.bt.tryFirst') });
      else setLoaded(stateOf(error));
    } finally {
      setBusy(false);
    }
  };

  const canReveal =
    data?.choXemLoiGiai === true &&
    exercise !== undefined &&
    !showing &&
    ((exercise.trangThai === 'dang_lam' && exercise.soLanSai > 0) ||
      exercise.trangThai === 'xem_loi_giai');

  return (
    <main className='min-h-svh bg-background text-foreground'>
      <div className='mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6'>
        <header className='flex flex-col gap-1'>
          <h1 className='text-xl font-semibold'>
            {data?.ten ?? t('edu.bt.title')}
          </h1>
          {data ? (
            <p className='text-sm text-muted-foreground'>
              {t('edu.bt.progress', {
                done: solved?.length ?? 0,
                total: data.baiTap.length,
              })}
              {data.hanNop
                ? ` · ${t('edu.bt.due', { day: formatDayVn(data.hanNop) })}`
                : ''}
            </p>
          ) : null}
        </header>

        {loaded.state === 'unavailable' ? (
          <p role='alert'>{t('edu.bt.unavailable')}</p>
        ) : loaded.state === 'limited' ? (
          <p role='alert'>{t('edu.bt.limited')}</p>
        ) : loaded.state === 'failed' ? (
          <p role='alert'>{t('edu.bt.failed')}</p>
        ) : null}

        {data && exercise ? (
          <>
            <nav
              aria-label={t('edu.bt.exercises')}
              className='flex flex-wrap gap-2'
            >
              {data.baiTap.map((item, index) => (
                <Button
                  key={item.so}
                  size='sm'
                  variant={index === current ? 'default' : 'outline'}
                  aria-current={index === current ? 'step' : undefined}
                  aria-label={t('edu.bt.exerciseState', {
                    so: item.so + 1,
                    state: t(`edu.bt.state.${item.trangThai}`),
                  })}
                  onClick={() => pick(index)}
                >
                  {item.so + 1}
                  {item.trangThai === 'dung'
                    ? ' ✓'
                    : item.trangThai === 'xem_loi_giai'
                      ? ' ·'
                      : ''}
                </Button>
              ))}
            </nav>

            <section className='flex flex-col gap-3 md:flex-row md:items-start'>
              <ChessBoard
                fen={shownFen}
                orientation={exercise.nguoiGiai}
                label={t('edu.bt.board')}
                {...(selected && !showing
                  ? { selected, targets: legalTargets(exercise.fen, selected) }
                  : {})}
                {...(shownMove
                  ? { lastMove: { from: shownMove.from, to: shownMove.to } }
                  : {})}
                {...(playing && !showing
                  ? {
                      onSquare,
                      onDrop: (from: Square, to: Square) => void play(from, to),
                    }
                  : {})}
              />
              <div className='flex min-w-0 flex-1 flex-col gap-3'>
                <h2 className='font-medium'>
                  {exercise.so + 1}. {exercise.ten}
                </h2>
                <p className='text-sm'>
                  {exercise.nguoiGiai === 'white'
                    ? t('edu.bt.whiteToMove', { count: exercise.soNuocCanTim })
                    : t('edu.bt.blackToMove', { count: exercise.soNuocCanTim })}
                </p>
                {exercise.goiY ? (
                  <p className='text-sm text-muted-foreground'>
                    {t('edu.bt.hint')}: {exercise.goiY}
                  </p>
                ) : null}
                {promotes && playing ? (
                  <SelectField
                    id='bt-phong-cap'
                    label={t('edu.bt.promotion')}
                    value={promotion}
                    onChange={(value) =>
                      setPromotion(value as 'q' | 'r' | 'b' | 'n')
                    }
                    options={(['q', 'r', 'b', 'n'] as const).map((piece) => ({
                      value: piece,
                      label: t(`edu.bt.piece.${piece}`),
                    }))}
                  />
                ) : null}
                <p
                  role='status'
                  className={cn(
                    'min-h-6 text-sm font-medium',
                    note?.tone === 'bad' ? 'text-destructive' : 'text-primary',
                  )}
                >
                  {note?.text ??
                    (exercise.trangThai === 'dung'
                      ? t('edu.bt.solved')
                      : exercise.trangThai === 'xem_loi_giai' && !showing
                        ? t('edu.bt.state.xem_loi_giai')
                        : '')}
                </p>
                {exercise.soLanSai > 0 ? (
                  <p className='text-sm text-muted-foreground'>
                    {t('edu.bt.mistakes', { count: exercise.soLanSai })}
                  </p>
                ) : null}
                {canReveal ? (
                  <Button
                    variant='outline'
                    disabled={busy}
                    onClick={() => void reveal()}
                  >
                    {t('edu.bt.reveal')}
                  </Button>
                ) : null}
                {showing ? (
                  <div className='flex flex-col gap-2'>
                    <p className='text-sm'>
                      {t('edu.bt.solution')}:{' '}
                      {showing.moves.map((move) => move.san).join(' ')}
                    </p>
                    <div className='flex gap-2'>
                      <Button
                        size='sm'
                        variant='outline'
                        disabled={showing.at <= 0}
                        onClick={() =>
                          setSolution({ ...showing, at: showing.at - 1 })
                        }
                      >
                        {t('edu.bt.previous')}
                      </Button>
                      <Button
                        size='sm'
                        variant='outline'
                        disabled={showing.at >= showing.moves.length - 1}
                        onClick={() =>
                          setSolution({ ...showing, at: showing.at + 1 })
                        }
                      >
                        {t('edu.bt.next')}
                      </Button>
                    </div>
                  </div>
                ) : null}
                {current < data.baiTap.length - 1 ? (
                  <Button
                    variant={
                      exercise.trangThai === 'dang_lam' ? 'ghost' : 'default'
                    }
                    onClick={() => pick(current + 1)}
                  >
                    {t('edu.bt.nextExercise')}
                  </Button>
                ) : null}
              </div>
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}
