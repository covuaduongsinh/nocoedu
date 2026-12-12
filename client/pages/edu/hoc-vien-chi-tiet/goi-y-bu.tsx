import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';

import { formatDayVn } from '../format.js';
import { post, text, useErrorMessage, useRequest } from '../kit.js';

interface Suggestion {
  readonly buoiHocId: number;
  readonly tenLop: string;
  readonly levelKey: string;
  readonly ngay: string;
  readonly gioBatDau: string;
  readonly gioKetThuc: string;
}

/**
 * Make-up suggestions of one student (E-02 PR2): sessions of other classes at the same branch in the next 14 days that
 * do not clash with the student's lessons. Booking one is the same action as "add a make-up student" in the register,
 * and the server checks the clash again. Only for a person who may take attendance.
 */
export function MakeUpSuggestions({
  studentId,
}: {
  readonly studentId: number;
}): ReactElement | null {
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.diemDanh' },
    action: 'record',
  });
  return can ? <Suggestions studentId={studentId} /> : null;
}

function Suggestions({
  studentId,
}: {
  readonly studentId: number;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const { result, reload } = useRequest<{ buoi: readonly Suggestion[] }>(
    '/hocVien/goiYBuoiBu',
    { hocVienId: studentId },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const title = t('edu.goiYBu.title');

  const book = async (buoiHocId: number): Promise<void> => {
    setBusy(true);
    setError(undefined);
    try {
      await post(api, '/buoiHoc/themHocVienBu', {
        buoiHocId,
        hocVienId: studentId,
      });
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
      <p className='text-xs text-muted-foreground'>{t('edu.goiYBu.hint')}</p>
      {error ? (
        <p role='alert' className='text-sm text-destructive'>
          {error}
        </p>
      ) : null}
      {result.state === 'loading' ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      ) : result.state === 'error' ? (
        <p role='alert' className='text-sm text-destructive'>
          {t('edu.common.loadError')}
        </p>
      ) : result.data.buoi.length === 0 ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.goiYBu.none')}
        </p>
      ) : (
        <ul className='flex flex-col gap-2'>
          {result.data.buoi.map((row) => (
            <li
              key={row.buoiHocId}
              className='flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-sm'
            >
              <span>
                {formatDayVn(row.ngay)} · {row.gioBatDau}–{row.gioKetThuc} ·{' '}
                {text(row.tenLop)}
                {row.levelKey ? (
                  <span className='text-xs text-muted-foreground'>
                    {' '}
                    · {t(`edu.level.${row.levelKey}`)}
                  </span>
                ) : null}
              </span>
              <Button
                variant='outline'
                size='sm'
                disabled={busy}
                onClick={() => void book(row.buoiHocId)}
              >
                {t('edu.goiYBu.add')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
