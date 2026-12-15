import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';
import { Label } from '#components/ui/label';

import { SelectField } from '../form-parts.js';
import { formatDayVn } from '../format.js';
import { post, useErrorMessage, useRequest } from '../kit.js';

interface Lesson {
  readonly lopId: number;
  readonly lop: string;
  readonly ngay: string;
  readonly gioBatDau: string;
}

interface Notices {
  readonly buoi: readonly Lesson[];
  readonly baoNghi: readonly (Lesson & {
    readonly id: number;
    readonly dungHan: boolean;
    readonly rutDuoc: boolean;
  })[];
}

/**
 * Absence notices of one student (V-09): the family wrote on Zalo that the child will miss a lesson. Only for a person
 * who may take attendance; the server checks the same.
 */
export function AbsenceNotices({
  studentId,
}: {
  readonly studentId: number;
}): ReactElement | null {
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.diemDanh' },
    action: 'record',
  });
  return can ? <Notices studentId={studentId} /> : null;
}

function Notices({ studentId }: { readonly studentId: number }): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const { result, reload } = useRequest<Notices>('/hocVien/baoNghi/xem', {
    hocVienId: studentId,
  });
  const [lesson, setLesson] = useState('');
  // Empty: the family told us just now.
  const [toldAt, setToldAt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const title = t('edu.baoNghi.title');
  // The class matters because a student may have lessons in more than one.
  const name = (row: Lesson): string =>
    `${t('edu.baoNghi.lessonName', {
      date: formatDayVn(row.ngay),
      time: row.gioBatDau,
    })} · ${row.lop}`;
  const key = (row: Lesson): string =>
    `${row.lopId} ${row.ngay} ${row.gioBatDau}`;

  const send = async (path: string, body: unknown): Promise<boolean> => {
    setBusy(true);
    setError(undefined);
    try {
      await post(api, path, body);
      reload();
      return true;
    } catch (cause) {
      setError(message(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const write = async (): Promise<void> => {
    const [lopId, ngay, gioBatDau] = lesson.split(' ');
    const done = await send('/hocVien/baoNghi/ghi', {
      hocVienId: studentId,
      lopId: Number(lopId),
      ngay,
      gioBatDau,
      // The box shows the club's clock (Vietnam).
      ...(toldAt ? { baoLuc: `${toldAt}:00+07:00` } : {}),
    });
    if (done) {
      setLesson('');
      setToldAt('');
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
          <div className='grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end'>
            <SelectField
              id='bao-nghi-buoi'
              label={t('edu.baoNghi.lesson')}
              value={lesson}
              onChange={setLesson}
              options={result.data.buoi.map((row) => ({
                value: key(row),
                label: name(row),
              }))}
            />
            <div className='flex flex-col gap-1'>
              <Label htmlFor='bao-nghi-luc'>{t('edu.baoNghi.toldAt')}</Label>
              {/* ui-component-exception: the application has no DatePicker (react-day-picker and date-fns are not installed), so the told-at moment keeps its one native datetime-local control */}
              <Input
                id='bao-nghi-luc'
                type='datetime-local'
                value={toldAt}
                onChange={(event) => setToldAt(event.target.value)}
              />
            </div>
            <Button disabled={busy || !lesson} onClick={() => void write()}>
              {t('edu.baoNghi.write')}
            </Button>
          </div>
          <p className='text-xs text-muted-foreground'>
            {t('edu.baoNghi.hint')}
          </p>
          {error ? (
            <p role='alert' className='text-sm text-destructive'>
              {error}
            </p>
          ) : null}
          {result.data.baoNghi.length > 0 ? (
            <ul className='flex flex-col gap-2'>
              {result.data.baoNghi.map((row) => (
                // ui-component-exception: a short list of one student's absence notices inside a section, no paging, sorting or selection to give a DataTable
                <li
                  key={row.id}
                  className='flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-sm'
                >
                  <span>{name(row)}</span>
                  <span className='flex items-center gap-2'>
                    <StatusBadge tone={row.dungHan ? 'info' : 'warning'}>
                      {t(
                        row.dungHan ? 'edu.baoNghi.onTime' : 'edu.baoNghi.late',
                      )}
                    </StatusBadge>
                    {row.rutDuoc ? (
                      <Button
                        variant='outline'
                        size='sm'
                        disabled={busy}
                        onClick={() =>
                          void send('/hocVien/baoNghi/rut', { id: row.id })
                        }
                      >
                        {t('edu.baoNghi.withdraw')}
                      </Button>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </section>
  );
}
