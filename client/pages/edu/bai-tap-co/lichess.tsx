import { boardSvgDataUrl } from '@nocoedu/edu-chess';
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
import { Label } from '#components/ui/label';
import { Textarea } from '#components/ui/textarea';

import { Field } from '../form-parts.js';
import { post, useErrorMessage } from '../kit.js';
import { lichessIds } from './model.js';
import { SkillField } from './skill-field.js';
import type { Skill } from './types.js';

/** The most ids one read asks (`MAX_LICHESS_IDS` of the server). */
const MAX_IDS = 20;

interface Found {
  readonly ma: string;
  readonly fen: string;
  readonly loiGiai: string;
  readonly startFen: string;
  readonly nguoiGiai: 'white' | 'black';
  readonly nuocSan: readonly string[];
  readonly doKho: number | null;
  readonly chuDe: readonly string[];
  readonly daCo: boolean;
}

interface Answer {
  readonly baiTap: readonly Found[];
  readonly loi: readonly { ma: string; code: string }[];
  readonly dungLai: boolean;
}

/**
 * Taking puzzles from the Lichess puzzle database by id (D3-05b; the data is CC0). Nothing is asked until the person
 * presses the button; the server asks one puzzle at a time and stops when Lichess answers 429. What comes back is shown
 * first, and saved to the library only on a second press, as the person's own private exercises.
 */
export function ImportLichess(props: {
  readonly skills: readonly Skill[];
  readonly skillsAvailable: boolean;
  readonly onImported: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState<Answer>();
  const [kyNangId, setKyNangId] = useState('');
  const [chiaSe, setChiaSe] = useState(false);
  const [busy, setBusy] = useState<'read' | 'save'>();
  const [saved, setSaved] = useState<number>();
  const [failed, setFailed] = useState<{ ma: string; error: string }[]>([]);
  const [error, setError] = useState<string>();
  const ids = lichessIds(text);

  const close = (): void => {
    setOpen(false);
    setText('');
    setAnswer(undefined);
    setSaved(undefined);
    setFailed([]);
    setError(undefined);
  };

  const read = async (): Promise<void> => {
    if (busy || ids.length === 0) return;
    setBusy('read');
    setError(undefined);
    setSaved(undefined);
    setFailed([]);
    try {
      const response = (await post(api, '/baiTapCo/lichess', {
        ma: ids.slice(0, MAX_IDS),
      })) as { data: Answer };
      setAnswer(response.data);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(undefined);
    }
  };

  const toSave = answer?.baiTap.filter((puzzle) => !puzzle.daCo) ?? [];

  const save = async (): Promise<void> => {
    if (busy || toSave.length === 0) return;
    setBusy('save');
    setError(undefined);
    let count = 0;
    const errors: { ma: string; error: string }[] = [];
    // One after another, so a refusal names its puzzle and the others are still saved.
    for (const puzzle of toSave) {
      try {
        await post(api, '/baiTapCo/luu', {
          ten: t('edu.baiTapCo.lichess.name', { id: puzzle.ma }),
          fen: puzzle.fen,
          nuocMoDau: null,
          loiGiai: puzzle.loiGiai,
          kyNangId: kyNangId ? Number(kyNangId) : null,
          doKho: puzzle.doKho,
          chiaSe,
          nguon: 'lichess',
          nguonMa: puzzle.ma,
        });
        count += 1;
      } catch (cause) {
        errors.push({ ma: puzzle.ma, error: message(cause) });
      }
    }
    setSaved(count);
    setFailed(errors);
    setAnswer(undefined);
    setBusy(undefined);
    if (count > 0) props.onImported();
  };

  return (
    <>
      <Button variant='outline' onClick={() => setOpen(true)}>
        {t('edu.baiTapCo.lichess.open')}
      </Button>
      <Dialog open={open} onOpenChange={(next) => (next ? undefined : close())}>
        <DialogContent className='sm:max-w-3xl'>
          <DialogHeader>
            <DialogTitle>{t('edu.baiTapCo.lichess.title')}</DialogTitle>
            <DialogDescription>
              {t('edu.baiTapCo.lichess.hint')}
            </DialogDescription>
          </DialogHeader>
          <FeedbackForm className='contents' onSubmit={read}>
            <div className='flex flex-col gap-4'>
              <Field
                id='btc-lichess-ids'
                label={t('edu.baiTapCo.lichess.ids')}
                hint={t('edu.baiTapCo.lichess.idsHint', {
                  count: ids.length,
                  max: MAX_IDS,
                })}
              >
                <Textarea
                  id='btc-lichess-ids'
                  rows={3}
                  maxLength={4000}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                />
              </Field>

              {answer ? (
                <section className='flex flex-col gap-3'>
                  {answer.dungLai ? (
                    <p role='alert' className='text-sm text-destructive'>
                      {t('edu.baiTapCo.lichess.stopped')}
                    </p>
                  ) : null}
                  {answer.loi.length ? (
                    <ul className='text-sm text-destructive'>
                      {answer.loi.map((problem) => (
                        <li key={problem.ma}>
                          {problem.ma}:{' '}
                          {t(`edu.baiTapCo.lichess.problem.${problem.code}`)}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <ul className='grid gap-3 sm:grid-cols-3'>
                    {answer.baiTap.map((puzzle) => (
                      <li
                        key={puzzle.ma}
                        className='flex flex-col gap-1 rounded-md border p-2 text-sm'
                      >
                        <img
                          src={boardSvgDataUrl({
                            fen: puzzle.startFen,
                            orientation: puzzle.nguoiGiai,
                            palette: 'classic',
                            size: 200,
                          })}
                          alt={t('edu.baiTapCo.lichess.board', {
                            id: puzzle.ma,
                          })}
                          className='aspect-square w-full'
                        />
                        <span className='font-medium'>
                          {puzzle.ma}
                          {puzzle.doKho === null ? '' : ` · ${puzzle.doKho}`}
                        </span>
                        <span className='text-muted-foreground'>
                          {puzzle.nguoiGiai === 'white'
                            ? t('edu.baiTapCo.whiteToMove')
                            : t('edu.baiTapCo.blackToMove')}
                          {puzzle.daCo
                            ? ` · ${t('edu.baiTapCo.lichess.owned')}`
                            : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {props.skillsAvailable ? (
                    <SkillField
                      id='btc-lichess-ky-nang'
                      label={t('edu.baiTapCo.skill')}
                      skills={props.skills}
                      value={kyNangId}
                      onChange={setKyNangId}
                    />
                  ) : null}
                  <div className='flex items-center gap-2'>
                    <Checkbox
                      id='btc-lichess-chia-se'
                      checked={chiaSe}
                      onCheckedChange={(checked) => setChiaSe(checked === true)}
                    />
                    <Label htmlFor='btc-lichess-chia-se' className='text-sm'>
                      {t('edu.baiTapCo.share')}
                    </Label>
                  </div>
                </section>
              ) : null}

              {saved !== undefined ? (
                <p role='status' className='text-sm'>
                  {t('edu.baiTapCo.lichess.saved', { count: saved })}
                </p>
              ) : null}
              {failed.length ? (
                <ul role='alert' className='text-sm text-destructive'>
                  {failed.map((item) => (
                    <li key={item.ma}>
                      {item.ma}: {item.error}
                    </li>
                  ))}
                </ul>
              ) : null}
              {error ? (
                <p role='alert' className='text-sm text-destructive'>
                  {error}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button type='button' variant='outline' onClick={close}>
                {t('edu.baiTapCo.close')}
              </Button>
              <Button
                type='submit'
                variant='outline'
                disabled={ids.length === 0 || busy !== undefined}
              >
                {busy === 'read'
                  ? t('edu.baiTapCo.lichess.reading')
                  : t('edu.baiTapCo.lichess.read')}
              </Button>
              <Button
                type='button'
                disabled={toSave.length === 0 || busy !== undefined}
                onClick={() => void save()}
              >
                {busy === 'save'
                  ? t('edu.common.saving')
                  : t('edu.baiTapCo.lichess.save', { count: toSave.length })}
              </Button>
            </DialogFooter>
          </FeedbackForm>
        </DialogContent>
      </Dialog>
    </>
  );
}
