import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { useEffect, useState, type ReactElement } from 'react';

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

import { Field, TextField } from '../form-parts.js';
import { post, useErrorMessage, useRequest } from '../kit.js';
import { SkillField } from './skill-field.js';
import type { ExerciseList, ExerciseSet, SetDetail, Skill } from './types.js';

/** The most exercises a set holds (`MAX_SET_ITEMS` of the server). */
const MAX_ITEMS = 100;

interface Item {
  readonly id: number;
  readonly ten: string;
}

/**
 * Writing a set of exercises (D3-05b): its name and skill, and which exercises it holds in which order. Exercises are
 * found by name or skill among those the person sees (shared ones and their own), and added one click at a time.
 */
export function SetEditor(props: {
  readonly set?: ExerciseSet;
  readonly skills: readonly Skill[];
  readonly skillsAvailable: boolean;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const { set } = props;
  const [ten, setTen] = useState(set?.ten ?? '');
  const [moTa, setMoTa] = useState(set?.moTa ?? '');
  const [kyNangId, setKyNangId] = useState(
    set?.kyNangId == null ? '' : String(set.kyNangId),
  );
  const [chiaSe, setChiaSe] = useState(set?.chiaSe ?? false);
  const [hidden, setHidden] = useState(set?.trangThai === 'an');
  const [items, setItems] = useState<Item[]>([]);
  const [loaded, setLoaded] = useState(set === undefined);
  const [tim, setTim] = useState('');
  const [bySkill, setBySkill] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const [loadFailure, setLoadFailure] = useState<unknown>();
  const setId = set?.id;
  // The exercises of a set are read once when its editor opens.
  useEffect(() => {
    if (setId === undefined) return;
    let live = true;
    post(api, '/boBaiTap/chiTiet', { id: setId })
      .then((answer) => {
        if (!live) return;
        const detail = (answer as { data: SetDetail }).data;
        setItems(detail.baiTap.map((row) => ({ id: row.id, ten: row.ten })));
        setLoaded(true);
      })
      .catch((cause: unknown) => {
        if (live) setLoadFailure(cause ?? new Error('load'));
      });
    return () => {
      live = false;
    };
  }, [api, setId]);

  const search = useRequest<ExerciseList>('/baiTapCo/danhSach', {
    ...(tim.trim() ? { tim: tim.trim() } : {}),
    ...(bySkill && kyNangId ? { kyNangId: Number(kyNangId) } : {}),
    limit: 20,
  });
  const found =
    search.result.state === 'ready' ? search.result.data.baiTap : [];
  const chosen = new Set(items.map((item) => item.id));

  const move = (index: number, by: -1 | 1): void => {
    const next = [...items];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(index + by, 0, item);
    setItems(next);
  };

  const save = async (): Promise<void> => {
    if (busy || !loaded) return;
    setBusy(true);
    setError(undefined);
    try {
      await post(api, '/boBaiTap/luu', {
        ...(set ? { id: set.id } : {}),
        ten,
        moTa: moTa.trim() || null,
        kyNangId: kyNangId ? Number(kyNangId) : null,
        chiaSe,
        trangThai: hidden ? 'an' : 'hoat_dong',
        baiTapCoIds: items.map((item) => item.id),
      });
      props.onSaved();
      props.onClose();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : props.onClose())}>
      <DialogContent className='sm:max-w-4xl'>
        <DialogHeader>
          <DialogTitle>
            {set ? t('edu.baiTapCo.set.edit') : t('edu.baiTapCo.set.create')}
          </DialogTitle>
          <DialogDescription>{t('edu.baiTapCo.set.hint')}</DialogDescription>
        </DialogHeader>
        <FeedbackForm
          className='grid gap-6 md:grid-cols-2'
          onSubmit={() => save()}
        >
          <div className='flex flex-col gap-4'>
            <TextField
              id='bo-ten'
              label={t('edu.baiTapCo.set.name')}
              value={ten}
              required
              onChange={setTen}
            />
            <Field id='bo-mo-ta' label={t('edu.baiTapCo.set.description')}>
              <Textarea
                id='bo-mo-ta'
                rows={2}
                maxLength={500}
                value={moTa}
                onChange={(event) => setMoTa(event.target.value)}
              />
            </Field>
            {props.skillsAvailable ? (
              <SkillField
                id='bo-ky-nang'
                label={t('edu.baiTapCo.skill')}
                skills={props.skills}
                value={kyNangId}
                onChange={setKyNangId}
              />
            ) : null}
            <div className='flex items-center gap-2'>
              <Checkbox
                id='bo-chia-se'
                checked={chiaSe}
                onCheckedChange={(checked) => setChiaSe(checked === true)}
              />
              <Label htmlFor='bo-chia-se' className='text-sm'>
                {t('edu.baiTapCo.set.share')}
              </Label>
            </div>
            {set ? (
              <div className='flex items-center gap-2'>
                <Checkbox
                  id='bo-an'
                  checked={hidden}
                  onCheckedChange={(checked) => setHidden(checked === true)}
                />
                <Label htmlFor='bo-an' className='text-sm'>
                  {t('edu.baiTapCo.hide')}
                </Label>
              </div>
            ) : null}

            <section aria-label={t('edu.baiTapCo.set.items')}>
              <h3 className='mb-1 text-sm font-medium'>
                {t('edu.baiTapCo.set.items')} ({items.length}/{MAX_ITEMS})
              </h3>
              {items.length === 0 ? (
                <p className='text-sm text-muted-foreground'>
                  {t('edu.baiTapCo.set.empty')}
                </p>
              ) : (
                <ol className='flex max-h-72 flex-col gap-1 overflow-y-auto'>
                  {items.map((item, index) => (
                    <li
                      key={item.id}
                      className='flex items-center gap-1 rounded-md border px-2 py-1 text-sm'
                    >
                      <span className='w-6 text-muted-foreground tabular-nums'>
                        {index + 1}.
                      </span>
                      <span className='flex-1 truncate'>{item.ten}</span>
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon-sm'
                        aria-label={t('edu.baiTapCo.set.up', {
                          name: item.ten,
                        })}
                        disabled={index === 0}
                        onClick={() => move(index, -1)}
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon-sm'
                        aria-label={t('edu.baiTapCo.set.down', {
                          name: item.ten,
                        })}
                        disabled={index === items.length - 1}
                        onClick={() => move(index, 1)}
                      >
                        <ArrowDown />
                      </Button>
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon-sm'
                        aria-label={t('edu.baiTapCo.set.remove', {
                          name: item.ten,
                        })}
                        onClick={() =>
                          setItems(items.filter((row) => row.id !== item.id))
                        }
                      >
                        <X />
                      </Button>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          <section
            aria-label={t('edu.baiTapCo.set.find')}
            className='flex flex-col gap-3'
          >
            <TextField
              id='bo-tim'
              label={t('edu.baiTapCo.set.find')}
              value={tim}
              onChange={setTim}
            />
            {kyNangId ? (
              <div className='flex items-center gap-2'>
                <Checkbox
                  id='bo-theo-ky-nang'
                  checked={bySkill}
                  onCheckedChange={(checked) => setBySkill(checked === true)}
                />
                <Label htmlFor='bo-theo-ky-nang' className='text-sm'>
                  {t('edu.baiTapCo.set.bySkill')}
                </Label>
              </div>
            ) : null}
            <ul className='flex max-h-96 flex-col gap-1 overflow-y-auto'>
              {found.map((exercise) => (
                <li
                  key={exercise.id}
                  className='flex items-center justify-between gap-2 rounded-md border px-2 py-1 text-sm'
                >
                  <span className='truncate'>{exercise.ten}</span>
                  <Button
                    type='button'
                    size='sm'
                    variant='outline'
                    aria-label={t('edu.baiTapCo.set.addOne', {
                      name: exercise.ten,
                    })}
                    disabled={
                      chosen.has(exercise.id) || items.length >= MAX_ITEMS
                    }
                    onClick={() =>
                      setItems([
                        ...items,
                        { id: exercise.id, ten: exercise.ten },
                      ])
                    }
                  >
                    {chosen.has(exercise.id)
                      ? t('edu.baiTapCo.set.added')
                      : t('edu.baiTapCo.set.add')}
                  </Button>
                </li>
              ))}
              {search.result.state === 'ready' && found.length === 0 ? (
                <li className='text-sm text-muted-foreground'>
                  {t('edu.baiTapCo.empty')}
                </li>
              ) : null}
            </ul>
          </section>

          {error || loadFailure !== undefined ? (
            <p role='alert' className='text-sm text-destructive md:col-span-2'>
              {error ?? message(loadFailure)}
            </p>
          ) : null}
          <DialogFooter className='md:col-span-2'>
            <Button type='button' variant='outline' onClick={props.onClose}>
              {t('edu.common.cancel')}
            </Button>
            <Button type='submit' disabled={busy || !loaded}>
              {busy ? t('edu.common.saving') : t('edu.common.save')}
            </Button>
          </DialogFooter>
        </FeedbackForm>
      </DialogContent>
    </Dialog>
  );
}
