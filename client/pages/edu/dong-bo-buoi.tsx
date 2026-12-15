import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';

import { Field } from './form-parts.js';
import { formatDayVn } from './format.js';
import { post, todayVn, useErrorMessage, useRequest } from './kit.js';

export interface CoachChange {
  readonly cu: string | null;
  readonly moi: string | null;
}

export interface Preview {
  readonly sua: number;
  readonly bo: number;
  readonly vuong: readonly {
    readonly id: number;
    readonly ngay: string;
    readonly gioBatDau: string;
    readonly lyDo: string;
  }[];
}

/** Whoever edits classes; the server checks the same. */
function useCanSyncSessions(): boolean {
  return useCan({
    resource: { type: 'composite', id: 'edu.lop' },
    action: 'manage',
  }).can;
}

/** What changing a class from `tuNgay` does to the sessions created in advance (V-07). Writes nothing. */
export function SyncPreview(props: {
  readonly lopId: number;
  readonly tuNgay: string;
  readonly hlv?: CoachChange;
}): ReactElement | null {
  const { result } = useRequest<Preview>('/lop/dongBoBuoi', {
    lopId: props.lopId,
    tuNgay: props.tuNgay,
    ...(props.hlv ? { hlv: props.hlv } : {}),
    apDung: false,
  });
  if (result.state !== 'ready' || !result.data?.vuong) return null;
  return <PreviewResult data={result.data} />;
}

/** The sessions a change touches, and those it leaves for a person (V-07); also the preview of a milestone (E-07). */
export function PreviewResult({
  data,
}: {
  readonly data: Preview;
}): ReactElement {
  const { t } = useTranslation();
  const { sua, bo, vuong } = data;
  return (
    <div role='status' className='flex flex-col gap-1 text-sm'>
      <p>{t('edu.dongBo.preview', { changed: sua, removed: bo })}</p>
      {vuong.length > 0 ? (
        <>
          <p className='font-medium'>{t('edu.dongBo.blocked')}</p>
          <ul className='max-h-40 overflow-y-auto text-muted-foreground'>
            {vuong.map((row) => (
              <li key={row.id}>
                {formatDayVn(row.ngay)} {row.gioBatDau} ·{' '}
                {t(`edu.dongBo.reason.${row.lyDo}`)}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

/** On the timetable of a class: after it changed, bring the sessions created in advance in step. */
export function SyncSchedule({
  lopId,
}: {
  readonly lopId: number;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const can = useCanSyncSessions();
  const [from, setFrom] = useState(() => todayVn());
  // The preview is asked for only when somebody wants it, and again after an update.
  const [shown, setShown] = useState(0);
  const [done, setDone] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (!can) return null;
  // An earlier day is refused here, in the interface language, instead of by the browser's own `min`.
  const pastDay = Boolean(from) && from < todayVn();

  const apply = async (): Promise<void> => {
    setBusy(true);
    setError(undefined);
    try {
      const answer = (await post(api, '/lop/dongBoBuoi', {
        lopId,
        tuNgay: from,
        apDung: true,
      })) as { data: { sua: number; bo: number; tao: number } };
      setDone(
        t('edu.dongBo.done', {
          changed: answer.data.sua,
          removed: answer.data.bo,
          created: answer.data.tao,
        }),
      );
      setShown(0);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label={t('edu.dongBo.title')}
      className='mt-4 flex flex-col gap-2 rounded-xl border bg-card p-3'
    >
      <h3 className='text-sm font-semibold'>{t('edu.dongBo.title')}</h3>
      <p className='text-xs text-muted-foreground'>{t('edu.dongBo.hint')}</p>
      <div className='flex flex-wrap items-end gap-2'>
        <Field id='dong-bo-tu' label={t('edu.dongBo.from')}>
          {/* ui-component-exception: the application has no DatePicker yet (react-day-picker is not a dependency); replace with #components/date-picker once added */}
          <Input
            id='dong-bo-tu'
            type='date'
            aria-invalid={pastDay}
            value={from}
            onChange={(event) => {
              setFrom(event.target.value);
              setShown(0);
            }}
          />
        </Field>
        <Button
          variant='outline'
          disabled={!from || pastDay}
          onClick={() => {
            setDone(undefined);
            setShown((value) => value + 1);
          }}
        >
          {t('edu.dongBo.show')}
        </Button>
        {shown > 0 ? (
          <Button disabled={busy || pastDay} onClick={() => void apply()}>
            {t('edu.dongBo.apply')}
          </Button>
        ) : null}
      </div>
      {pastDay ? (
        <p role='alert' className='text-sm text-destructive'>
          {t('edu.dongBo.pastDay')}
        </p>
      ) : null}
      {shown > 0 ? (
        <SyncPreview key={shown} lopId={lopId} tuNgay={from} />
      ) : null}
      {done ? (
        <p role='status' className='text-sm'>
          {done}
        </p>
      ) : null}
      {error ? (
        <p role='alert' className='text-sm text-destructive'>
          {error}
        </p>
      ) : null}
    </section>
  );
}
