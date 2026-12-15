import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';

import { Field, SelectField } from '../form-parts.js';
import { formatDayVn } from '../format.js';
import { post, todayVn, useErrorMessage, useRequest } from '../kit.js';

interface Slot {
  readonly lop: string;
  readonly thu: number;
  readonly gioBatDau: string;
}

interface Extras {
  readonly dangHoc: readonly (Slot & {
    readonly id: number;
    readonly tuNgay: string;
    readonly denNgay: string | null;
  })[];
  readonly chon: readonly (Slot & { readonly lopLichId: number })[];
}

/**
 * The weekly lessons a student attends besides their class (V-06). For whoever may edit the student; the server checks
 * the same.
 */
export function ExtraLessons({
  studentId,
}: {
  readonly studentId: number;
}): ReactElement | null {
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.hocVien' },
    action: 'manage',
  });
  return can ? <Extra studentId={studentId} /> : null;
}

function Extra({ studentId }: { readonly studentId: number }): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const { result, reload } = useRequest<Extras>('/hocVien/caThem/xem', {
    hocVienId: studentId,
  });
  const [slot, setSlot] = useState('');
  const [from, setFrom] = useState(() => todayVn());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const title = t('edu.caThem.title');
  // `thu` is 2 = Monday … 7 = Saturday, 8 = Sunday.
  const name = (row: Slot): string =>
    `${row.thu === 8 ? t('edu.lop.sunday') : `${t('edu.lop.weekday')} ${row.thu}`}, ${row.gioBatDau} · ${row.lop}`;

  const send = async (path: string, body: unknown): Promise<void> => {
    setBusy(true);
    setError(undefined);
    try {
      await post(api, path, body);
      setSlot('');
      setNote('');
      reload();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={title} className='flex flex-col gap-3'>
      <h3 className='text-base font-semibold'>{title}</h3>
      {result.state === 'loading' ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      ) : result.state === 'error' ? (
        <p role='alert' className='text-sm text-destructive'>
          {t('edu.common.loadError')}
        </p>
      ) : (
        <>
          <p className='text-xs text-muted-foreground'>
            {t('edu.caThem.hint')}
          </p>
          {result.data.dangHoc.length > 0 ? (
            <ul className='flex flex-col gap-2'>
              {result.data.dangHoc.map((row) => (
                // ui-component-exception: a short list of the extra slots with an end action, not a record table
                <li
                  key={row.id}
                  className='flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-sm'
                >
                  <span>
                    {name(row)}
                    <span className='ml-2 text-muted-foreground'>
                      {row.denNgay
                        ? t('edu.caThem.until', {
                            from: formatDayVn(row.tuNgay),
                            to: formatDayVn(row.denNgay),
                          })
                        : t('edu.caThem.since', {
                            from: formatDayVn(row.tuNgay),
                          })}
                    </span>
                  </span>
                  {row.denNgay ? null : (
                    <Button
                      variant='outline'
                      size='sm'
                      disabled={busy}
                      onClick={() =>
                        void send('/hocVien/caThem/ngung', {
                          id: row.id,
                          tuNgay: todayVn(),
                        })
                      }
                    >
                      {t('edu.caThem.end')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
          <div className='grid gap-2 sm:grid-cols-[2fr_1fr_2fr_auto] sm:items-end'>
            <SelectField
              id='ca-them-ca'
              label={t('edu.caThem.slot')}
              value={slot}
              onChange={setSlot}
              options={result.data.chon.map((row) => ({
                value: String(row.lopLichId),
                label: name(row),
              }))}
            />
            <Field id='ca-them-tu' label={t('edu.caThem.from')}>
              {/* ui-component-exception: date input kept: the application has no DatePicker yet (needs the calendar primitive with react-day-picker and date-fns, not installed); swap to DatePicker once added */}
              <Input
                id='ca-them-tu'
                type='date'
                // ui-component-exception: the earliest start is today; the date input cannot show it as a rule in the interface language until DatePicker replaces it
                min={todayVn()}
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </Field>
            <Field id='ca-them-ghi-chu' label={t('edu.caThem.note')}>
              <Input
                id='ca-them-ghi-chu'
                maxLength={500}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </Field>
            <Button
              disabled={busy || !slot || !from}
              onClick={() =>
                void send('/hocVien/caThem/them', {
                  hocVienId: studentId,
                  lopLichId: Number(slot),
                  tuNgay: from,
                  ...(note.trim() ? { ghiChu: note.trim() } : {}),
                })
              }
            >
              {t('edu.caThem.add')}
            </Button>
          </div>
          {error ? (
            <p role='alert' className='text-sm text-destructive'>
              {error}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
