import {
  STARTING_FEN,
  legalTargets,
  sideToMove,
  splitMoves,
  type PieceCode,
  type Square,
} from '@nocoedu/edu-chess';
import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { FeedbackForm } from '#components/feedback-form';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import { Input } from '#components/ui/input';
import { Label } from '#components/ui/label';
import { Textarea } from '#components/ui/textarea';

import { Field, SelectField, TextField } from '../form-parts.js';
import { post, useErrorMessage } from '../kit.js';
import { ChessBoard } from './board.js';
import {
  moveOnBoard,
  pieceAt,
  placePiece,
  replay,
  splitRecording,
  usableFen,
  withTurn,
} from './model.js';
import type { ExerciseDraft } from './draft.js';
import { SkillField } from './skill-field.js';
import type { Skill } from './types.js';

const PIECES: readonly PieceCode[] = [
  'wK',
  'wQ',
  'wR',
  'wB',
  'wN',
  'wP',
  'bK',
  'bQ',
  'bR',
  'bB',
  'bN',
  'bP',
];

function CheckField(props: {
  readonly id: string;
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly disabled?: boolean;
}): ReactElement {
  return (
    <div className='flex items-center gap-2'>
      <Checkbox
        id={props.id}
        checked={props.checked}
        disabled={props.disabled ?? false}
        onCheckedChange={(checked) => props.onChange(checked === true)}
      />
      <Label htmlFor={props.id} className='text-sm'>
        {props.label}
      </Label>
    </div>
  );
}

/**
 * Writing one exercise (D3-05b): place the pieces or paste a FEN, then record the solution by playing it on the board,
 * the opponent's replies included. The first recorded move may be the opponent's move that leads into the position.
 * The board refuses an illegal move; the server checks the position and every move again before it stores anything.
 */
export function ExerciseEditor(props: {
  readonly draft: ExerciseDraft;
  readonly skills: readonly Skill[];
  readonly skillsAvailable: boolean;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const { draft } = props;
  const readOnly = !draft.coTheSua;
  const recorded = [
    ...(draft.nuocMoDau ? [draft.nuocMoDau] : []),
    ...splitMoves(draft.loiGiai),
  ];
  const [mode, setMode] = useState<'setup' | 'record'>(
    recorded.length ? 'record' : 'setup',
  );
  const [fen, setFen] = useState(draft.fen);
  const [fenText, setFenText] = useState(draft.fen);
  const [brush, setBrush] = useState<PieceCode | 'clear'>('wQ');
  const [moves, setMoves] = useState<string[]>(recorded);
  const [firstIsSetup, setFirstIsSetup] = useState(draft.nuocMoDau !== null);
  const [selected, setSelected] = useState<Square>();
  const [promotion, setPromotion] = useState<'q' | 'r' | 'b' | 'n'>('q');
  const [ten, setTen] = useState(draft.ten);
  const [goiY, setGoiY] = useState(draft.goiY ?? '');
  const [giaiThich, setGiaiThich] = useState(draft.giaiThich ?? '');
  const [kyNangId, setKyNangId] = useState(
    draft.kyNangId === null ? '' : String(draft.kyNangId),
  );
  const [doKho, setDoKho] = useState(
    draft.doKho === null ? '' : String(draft.doKho),
  );
  const [chiaSe, setChiaSe] = useState(draft.chiaSe);
  const [hidden, setHidden] = useState(draft.trangThai === 'an');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const startFen = usableFen(fen);
  const played = startFen ? replay(startFen, moves) : undefined;
  const currentFen = played?.fen ?? fen;
  const solverTurn = startFen
    ? firstIsSetup && moves.length > 0
      ? sideToMove(startFen) === 'white'
        ? 'black'
        : 'white'
      : sideToMove(startFen)
    : 'white';

  const changePosition = (next: string): void => {
    setFen(next);
    setFenText(next);
    setMoves([]);
    setSelected(undefined);
    setError(undefined);
  };

  const onSetupSquare = (square: Square): void => {
    if (readOnly) return;
    changePosition(
      placePiece(
        fen,
        square,
        brush === 'clear' || pieceAt(fen, square) === brush ? null : brush,
      ),
    );
  };

  const play = (from: Square, to: Square): boolean => {
    const uci = moveOnBoard(currentFen, from, to, promotion);
    if (!uci) return false;
    setMoves([...moves, uci]);
    setSelected(undefined);
    return true;
  };

  const onRecordSquare = (square: Square): void => {
    if (readOnly) return;
    if (selected && selected !== square && play(selected, square)) return;
    const piece = pieceAt(currentFen, square);
    const mine =
      piece !== undefined &&
      (piece[0] === 'w') === (sideToMove(currentFen) === 'white');
    setSelected(mine && selected !== square ? square : undefined);
  };

  const startRecording = (): void => {
    if (!startFen) {
      setError(t('edu.baiTapCo.editor.fenInvalid'));
      return;
    }
    setFen(startFen);
    setFenText(startFen);
    setError(undefined);
    setMode('record');
  };

  const save = async (): Promise<void> => {
    if (busy || readOnly) return;
    if (!startFen) {
      setError(t('edu.baiTapCo.editor.fenInvalid'));
      return;
    }
    const { nuocMoDau, loiGiai } = splitRecording(moves, firstIsSetup);
    if (loiGiai.length === 0) {
      setError(t('edu.baiTapCo.editor.noSolution'));
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await post(api, '/baiTapCo/luu', {
        ...(draft.id ? { id: draft.id } : {}),
        ten,
        fen: startFen,
        nuocMoDau,
        loiGiai,
        goiY: goiY.trim() || null,
        giaiThich: giaiThich.trim() || null,
        kyNangId: kyNangId ? Number(kyNangId) : null,
        doKho: doKho ? Number(doKho) : null,
        chiaSe,
        trangThai: hidden ? 'an' : 'hoat_dong',
      });
      props.onSaved();
      props.onClose();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  const lastPlayed = played?.uci.at(-1);
  const lastMove = lastPlayed
    ? {
        from: lastPlayed.slice(0, 2) as Square,
        to: lastPlayed.slice(2, 4) as Square,
      }
    : undefined;

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : props.onClose())}>
      <DialogContent className='sm:max-w-5xl'>
        <DialogHeader>
          <DialogTitle>
            {readOnly
              ? t('edu.baiTapCo.editor.view')
              : draft.id
                ? t('edu.baiTapCo.editor.edit')
                : t('edu.baiTapCo.editor.create')}
          </DialogTitle>
          <DialogDescription>
            {mode === 'setup'
              ? t('edu.baiTapCo.editor.setupHint')
              : t('edu.baiTapCo.editor.recordHint')}
          </DialogDescription>
        </DialogHeader>
        <FeedbackForm
          submitting={busy}
          className='grid gap-6 md:grid-cols-[minmax(0,480px)_1fr]'
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className='flex flex-col gap-3'>
            {readOnly ? null : (
              <div
                role='tablist'
                aria-label={t('edu.baiTapCo.editor.mode')}
                className='flex gap-2'
              >
                <Button
                  type='button'
                  role='tab'
                  aria-selected={mode === 'setup'}
                  variant={mode === 'setup' ? 'default' : 'outline'}
                  size='sm'
                  onClick={() => setMode('setup')}
                >
                  {t('edu.baiTapCo.editor.setup')}
                </Button>
                <Button
                  type='button'
                  role='tab'
                  aria-selected={mode === 'record'}
                  variant={mode === 'record' ? 'default' : 'outline'}
                  size='sm'
                  onClick={startRecording}
                >
                  {t('edu.baiTapCo.editor.record')}
                </Button>
              </div>
            )}
            <ChessBoard
              fen={mode === 'setup' ? fen : currentFen}
              orientation={mode === 'setup' ? 'white' : solverTurn}
              label={t('edu.baiTapCo.board.label')}
              {...(selected ? { selected } : {})}
              {...(mode === 'record' && selected
                ? { targets: legalTargets(currentFen, selected) }
                : {})}
              {...(mode === 'record' && lastMove ? { lastMove } : {})}
              {...(readOnly
                ? {}
                : mode === 'setup'
                  ? { onSquare: onSetupSquare }
                  : {
                      onSquare: onRecordSquare,
                      onDrop: (from: Square, to: Square) => {
                        play(from, to);
                      },
                    })}
            />
            {mode === 'setup' && !readOnly ? (
              <div className='flex flex-col gap-3'>
                <div
                  role='radiogroup'
                  aria-label={t('edu.baiTapCo.editor.palette')}
                  className='flex flex-wrap gap-1'
                >
                  {[...PIECES, 'clear' as const].map((piece) => (
                    <Button
                      key={piece}
                      type='button'
                      role='radio'
                      aria-checked={brush === piece}
                      size='sm'
                      variant={brush === piece ? 'default' : 'outline'}
                      onClick={() => setBrush(piece)}
                    >
                      {t(`edu.baiTapCo.piece.${piece}`)}
                    </Button>
                  ))}
                </div>
                <div className='flex flex-wrap items-end gap-2'>
                  <div className='w-40'>
                    <SelectField
                      id='btc-turn'
                      label={t('edu.baiTapCo.editor.turn')}
                      value={sideToMove(fen) === 'white' ? 'w' : 'b'}
                      onChange={(value) =>
                        changePosition(withTurn(fen, value === 'b' ? 'b' : 'w'))
                      }
                      options={[
                        { value: 'w', label: t('edu.baiTapCo.whiteToMove') },
                        { value: 'b', label: t('edu.baiTapCo.blackToMove') },
                      ]}
                    />
                  </div>
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    onClick={() => changePosition(STARTING_FEN)}
                  >
                    {t('edu.baiTapCo.editor.startPosition')}
                  </Button>
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    onClick={() => changePosition('8/8/8/8/8/8/8/8 w - - 0 1')}
                  >
                    {t('edu.baiTapCo.editor.clearBoard')}
                  </Button>
                </div>
                <Field
                  id='btc-fen'
                  label={t('edu.baiTapCo.editor.fen')}
                  {...(usableFen(fenText)
                    ? {}
                    : { hint: t('edu.baiTapCo.editor.fenInvalid') })}
                >
                  <Input
                    id='btc-fen'
                    value={fenText}
                    maxLength={120}
                    onChange={(event) => {
                      const text = event.target.value;
                      setFenText(text);
                      const next = usableFen(text);
                      if (next) {
                        setFen(next);
                        setMoves([]);
                      }
                    }}
                  />
                </Field>
              </div>
            ) : null}
            {mode === 'record' ? (
              <div className='flex flex-col gap-2'>
                {readOnly ? null : (
                  <>
                    <CheckField
                      id='btc-first-setup'
                      label={t('edu.baiTapCo.editor.firstIsSetup')}
                      checked={firstIsSetup}
                      onChange={setFirstIsSetup}
                    />
                    <div className='flex flex-wrap items-end gap-2'>
                      <div className='w-40'>
                        <SelectField
                          id='btc-promotion'
                          label={t('edu.baiTapCo.editor.promotion')}
                          value={promotion}
                          onChange={(value) =>
                            setPromotion(
                              value === 'r' || value === 'b' || value === 'n'
                                ? value
                                : 'q',
                            )
                          }
                          options={(['q', 'r', 'b', 'n'] as const).map(
                            (value) => ({
                              value,
                              label: t(
                                `edu.baiTapCo.piece.w${value.toUpperCase()}`,
                              ),
                            }),
                          )}
                        />
                      </div>
                      <Button
                        type='button'
                        variant='outline'
                        size='sm'
                        disabled={moves.length === 0}
                        onClick={() => setMoves(moves.slice(0, -1))}
                      >
                        {t('edu.baiTapCo.editor.undo')}
                      </Button>
                      <Button
                        type='button'
                        variant='outline'
                        size='sm'
                        disabled={moves.length === 0}
                        onClick={() => setMoves([])}
                      >
                        {t('edu.baiTapCo.editor.clearMoves')}
                      </Button>
                    </div>
                  </>
                )}
                <section aria-label={t('edu.baiTapCo.editor.solution')}>
                  <h3 className='text-sm font-medium'>
                    {t('edu.baiTapCo.editor.solution')}
                  </h3>
                  {played && played.san.length ? (
                    <ol className='mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm'>
                      {played.san.map((san, index) => (
                        <li
                          // The moves up to this one name it: a move may repeat, a line never does.
                          key={played.uci.slice(0, index + 1).join(' ')}
                          className={
                            firstIsSetup && index === 0
                              ? 'text-muted-foreground'
                              : undefined
                          }
                        >
                          {firstIsSetup && index === 0
                            ? t('edu.baiTapCo.editor.setupMove', { san })
                            : san}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className='text-sm text-muted-foreground'>
                      {t('edu.baiTapCo.editor.noMovesYet')}
                    </p>
                  )}
                </section>
              </div>
            ) : null}
          </div>

          <div className='flex flex-col gap-4'>
            {readOnly ? (
              <>
                <p className='text-base font-medium'>{draft.ten}</p>
                {draft.goiY ? (
                  <p className='text-sm'>
                    {t('edu.baiTapCo.editor.hint')}: {draft.goiY}
                  </p>
                ) : null}
                {draft.giaiThich ? (
                  <p className='text-sm whitespace-pre-line'>
                    {draft.giaiThich}
                  </p>
                ) : null}
              </>
            ) : (
              <>
                <TextField
                  id='btc-ten'
                  label={t('edu.baiTapCo.name')}
                  value={ten}
                  required
                  onChange={setTen}
                />
                <TextField
                  id='btc-goi-y'
                  label={t('edu.baiTapCo.editor.hint')}
                  value={goiY}
                  onChange={setGoiY}
                />
                <Field
                  id='btc-giai-thich'
                  label={t('edu.baiTapCo.editor.explanation')}
                >
                  <Textarea
                    id='btc-giai-thich'
                    rows={4}
                    maxLength={5000}
                    value={giaiThich}
                    onChange={(event) => setGiaiThich(event.target.value)}
                  />
                </Field>
                {props.skillsAvailable ? (
                  <SkillField
                    id='btc-ky-nang'
                    label={t('edu.baiTapCo.skill')}
                    skills={props.skills}
                    value={kyNangId}
                    onChange={setKyNangId}
                  />
                ) : null}
                <TextField
                  id='btc-do-kho'
                  type='number'
                  min='0'
                  label={t('edu.baiTapCo.rating')}
                  value={doKho}
                  onChange={setDoKho}
                />
                <CheckField
                  id='btc-chia-se'
                  label={t('edu.baiTapCo.share')}
                  checked={chiaSe}
                  onChange={setChiaSe}
                />
                {draft.id ? (
                  <CheckField
                    id='btc-an'
                    label={t('edu.baiTapCo.hide')}
                    checked={hidden}
                    onChange={setHidden}
                  />
                ) : null}
              </>
            )}
            {error ? (
              <p role='alert' className='text-sm text-destructive'>
                {error}
              </p>
            ) : null}
          </div>

          <DialogFooter className='md:col-span-2'>
            <Button type='button' variant='outline' onClick={props.onClose}>
              {readOnly ? t('edu.baiTapCo.close') : t('edu.common.cancel')}
            </Button>
            {readOnly ? null : (
              <Button type='submit' disabled={busy}>
                {busy ? t('edu.common.saving') : t('edu.common.save')}
              </Button>
            )}
          </DialogFooter>
        </FeedbackForm>
      </DialogContent>
    </Dialog>
  );
}
