import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { FeedbackForm } from '#components/feedback-form';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import { Input } from '#components/ui/input';

import { Field, SelectField } from './form-parts.js';
import { post, todayVn, useErrorMessage, useRequest } from './kit.js';

interface Gift {
  readonly id: number;
  readonly coSoId: number;
  readonly ten: string;
  readonly diem: number;
  readonly soCon: number;
  readonly dangDung: boolean;
}

interface Catalogue {
  readonly coSo: readonly { readonly id: number; readonly ten: string }[];
  readonly qua: readonly Gift[];
}

interface Settings {
  readonly muc: readonly { readonly loai: string; readonly diem: number }[];
  readonly coSo: readonly {
    readonly id: number;
    readonly ten: string;
    readonly tuNgay: string | null;
  }[];
}

interface Draft {
  readonly id?: number;
  readonly coSoId: string;
  readonly ten: string;
  readonly diem: string;
  readonly soCon: string;
  readonly dangDung: boolean;
}

const EMPTY: Draft = {
  coSoId: '',
  ten: '',
  diem: '',
  soCon: '',
  dangDung: true,
};

const isCount = (value: string, least: number): boolean =>
  /^\d+$/u.test(value) && Number(value) >= least && Number(value) <= 10_000;

/**
 * The gift catalogue of the branches (V-26): what a child can get for their points and how many are left. The
 * administrator also sets here how many points each thing is worth and the day a branch starts. The server checks who
 * may do what.
 */
export default function QuaTangPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const { can: isAdmin } = useCan({
    resource: { type: 'composite', id: 'edu.thanhToanHuy' },
    action: 'void',
  });
  const { result, reload } = useRequest<Catalogue>('/quaTang/danhSach', {});
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const data = result.state === 'ready' ? result.data : undefined;
  const branches = data?.coSo ?? [];
  const only = branches.length === 1 ? String(branches[0]?.id) : '';
  const branch = draft.coSoId || only;
  const complete =
    branch !== '' &&
    draft.ten.trim() !== '' &&
    isCount(draft.diem, 1) &&
    isCount(draft.soCon, 0);

  const save = async (): Promise<void> => {
    setBusy(true);
    setError(undefined);
    try {
      await post(api, '/quaTang/luu', {
        ...(draft.id === undefined ? {} : { id: draft.id }),
        coSoId: Number(branch),
        ten: draft.ten.trim(),
        diem: Number(draft.diem),
        soCon: Number(draft.soCon),
        dangDung: draft.dangDung,
      });
      setDraft(EMPTY);
      reload();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageContainer className='mx-auto max-w-4xl pb-16'>
      <PageHeader
        title={t('edu.quaTang.title')}
        description={t('edu.quaTang.description')}
      />
      {result.state === 'loading' ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      ) : result.state === 'error' ? (
        <p role='alert' className='text-sm text-destructive'>
          {t(
            result.forbidden ? 'edu.quaTang.forbidden' : 'edu.common.loadError',
          )}
        </p>
      ) : (
        <div className='flex flex-col gap-6'>
          {branches.map((item) => {
            const gifts = (data?.qua ?? []).filter(
              (gift) => gift.coSoId === item.id,
            );
            return (
              // ui-component-exception: a short per-branch gift list whose rows only open the editor below, not a record table with paging or sorting
              <section
                key={item.id}
                aria-label={item.ten}
                className='flex flex-col gap-2'
              >
                <h2 className='text-base font-semibold'>{item.ten}</h2>
                {gifts.length === 0 ? (
                  <p className='text-sm text-muted-foreground'>
                    {t('edu.quaTang.empty')}
                  </p>
                ) : (
                  <ul className='flex flex-col gap-2'>
                    {gifts.map((gift) => (
                      // ui-component-exception: a gift line with one Edit action that fills the editor below, a catalogue of a few items per branch
                      <li
                        key={gift.id}
                        className='flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-sm'
                      >
                        <span>
                          <strong>{gift.ten}</strong>
                          <span className='ml-2 text-muted-foreground'>
                            {t('edu.quaTang.line', {
                              points: gift.diem,
                              left: gift.soCon,
                            })}
                            {gift.dangDung
                              ? ''
                              : ` · ${t('edu.quaTang.stopped')}`}
                          </span>
                        </span>
                        <Button
                          variant='outline'
                          size='sm'
                          onClick={() =>
                            setDraft({
                              id: gift.id,
                              coSoId: String(gift.coSoId),
                              ten: gift.ten,
                              diem: String(gift.diem),
                              soCon: String(gift.soCon),
                              dangDung: gift.dangDung,
                            })
                          }
                        >
                          {t('edu.quaTang.edit')}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
          <section
            aria-label={t(
              draft.id === undefined ? 'edu.quaTang.add' : 'edu.quaTang.edit',
            )}
            className='flex flex-col gap-3 rounded-xl border bg-card p-3'
          >
            <FeedbackForm
              className='flex flex-col gap-3'
              onSubmit={() => save()}
            >
              <h2 className='text-base font-semibold'>
                {t(
                  draft.id === undefined
                    ? 'edu.quaTang.add'
                    : 'edu.quaTang.edit',
                )}
              </h2>
              {branches.length > 1 && draft.id === undefined ? (
                <SelectField
                  id='qua-co-so'
                  label={t('edu.quaTang.branch')}
                  value={draft.coSoId}
                  onChange={(coSoId) => setDraft({ ...draft, coSoId })}
                  options={branches.map((item) => ({
                    value: String(item.id),
                    label: item.ten,
                  }))}
                />
              ) : null}
              <div className='grid gap-2 sm:grid-cols-[2fr_1fr_1fr]'>
                <Field id='qua-ten' label={t('edu.quaTang.name')}>
                  <Input
                    id='qua-ten'
                    maxLength={100}
                    value={draft.ten}
                    onChange={(event) =>
                      setDraft({ ...draft, ten: event.target.value })
                    }
                  />
                </Field>
                <Field id='qua-diem' label={t('edu.quaTang.price')}>
                  <Input
                    id='qua-diem'
                    inputMode='numeric'
                    value={draft.diem}
                    onChange={(event) =>
                      setDraft({ ...draft, diem: event.target.value })
                    }
                  />
                </Field>
                <Field id='qua-so-con' label={t('edu.quaTang.left')}>
                  <Input
                    id='qua-so-con'
                    inputMode='numeric'
                    value={draft.soCon}
                    onChange={(event) =>
                      setDraft({ ...draft, soCon: event.target.value })
                    }
                  />
                </Field>
              </div>
              <label className='flex items-center gap-2 text-sm'>
                <Checkbox
                  checked={draft.dangDung}
                  onCheckedChange={(checked) =>
                    setDraft({ ...draft, dangDung: checked === true })
                  }
                />
                {t('edu.quaTang.active')}
              </label>
              {error ? (
                <p role='alert' className='text-sm text-destructive'>
                  {error}
                </p>
              ) : null}
              <div className='flex gap-2'>
                <Button type='submit' disabled={busy || !complete}>
                  {t('edu.quaTang.save')}
                </Button>
                {draft.id === undefined ? null : (
                  <Button variant='outline' onClick={() => setDraft(EMPTY)}>
                    {t('edu.quaTang.cancelEdit')}
                  </Button>
                )}
              </div>
            </FeedbackForm>
          </section>
          {isAdmin ? <PointSettings /> : null}
        </div>
      )}
    </PageContainer>
  );
}

/** What each thing is worth, and the day each branch starts (empty = off). */
function PointSettings(): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const { result, reload } = useRequest<Settings>('/diemThuong/caiDat/xem', {});
  // Only what the person changed.
  const [levels, setLevels] = useState<Record<string, string>>({});
  const [days, setDays] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (result.state !== 'ready') return null;
  const { muc, coSo } = result.data;

  const save = async (): Promise<void> => {
    setBusy(true);
    setError(undefined);
    try {
      await post(api, '/diemThuong/caiDat/luu', {
        muc: Object.entries(levels)
          .filter(([, value]) => /^\d+$/u.test(value))
          .map(([loai, value]) => ({ loai, diem: Number(value) })),
        coSo: Object.entries(days).map(([id, day]) => ({
          id: Number(id),
          tuNgay: day || null,
        })),
      });
      setLevels({});
      setDays({});
      reload();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label={t('edu.quaTang.settings')}
      className='flex flex-col gap-3 rounded-xl border bg-card p-3'
    >
      <FeedbackForm className='flex flex-col gap-3' onSubmit={() => save()}>
        <h2 className='text-base font-semibold'>{t('edu.quaTang.settings')}</h2>
        <p className='text-xs text-muted-foreground'>
          {t('edu.quaTang.settingsHint')}
        </p>
        <div className='grid gap-2 sm:grid-cols-3'>
          {muc.map((level) => (
            <Field
              key={level.loai}
              id={`muc-${level.loai}`}
              label={t(`edu.diemThuong.kind.${level.loai}`)}
            >
              <Input
                id={`muc-${level.loai}`}
                inputMode='numeric'
                value={levels[level.loai] ?? String(level.diem)}
                onChange={(event) =>
                  setLevels({ ...levels, [level.loai]: event.target.value })
                }
              />
            </Field>
          ))}
        </div>
        {coSo.map((item) => (
          <Field
            key={item.id}
            id={`bat-${item.id}`}
            label={t('edu.quaTang.startDay', { branch: item.ten })}
          >
            {/* ui-component-exception: date input kept: the application has no DatePicker yet (needs the calendar primitive with react-day-picker and date-fns, not installed); swap to DatePicker once added */}
            <Input
              id={`bat-${item.id}`}
              type='date'
              // ui-component-exception: the earliest start is today; the date input cannot show it as a rule in the interface language until DatePicker replaces it
              min={todayVn()}
              value={days[item.id] ?? item.tuNgay ?? ''}
              onChange={(event) =>
                setDays({ ...days, [item.id]: event.target.value })
              }
            />
          </Field>
        ))}
        {error ? (
          <p role='alert' className='text-sm text-destructive'>
            {error}
          </p>
        ) : null}
        <Button
          className='self-start'
          disabled={
            busy ||
            (Object.keys(levels).length === 0 && Object.keys(days).length === 0)
          }
          type='submit'
        >
          {t('edu.quaTang.saveSettings')}
        </Button>
      </FeedbackForm>
    </section>
  );
}
