import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { RecordLink } from '#components/record-link';
import { Button } from '#components/ui/button';

import { useRequest } from './kit.js';

interface Sample {
  readonly loai: 'hocVien' | 'phuHuynh';
  readonly id: number;
  readonly nhan: string;
}

interface Group {
  readonly nhom: string;
  readonly soLuong: number;
  readonly mau: readonly Sample[];
}

/**
 * "Data to complete" (D1-12): what the import left incomplete, a card per group with its count and the first rows, each
 * opening the screen that fixes it. The server sends only the groups the caller may read.
 */
export function MissingDataReport(props: {
  readonly coSoId?: number | undefined;
}): ReactElement {
  const { t } = useTranslation();
  const { result, reload } = useRequest<{ nhom: readonly Group[] }>(
    '/baoCao/duLieuThieu',
    props.coSoId ? { coSoId: props.coSoId } : {},
  );

  if (result.state === 'loading') {
    return (
      <p role='status' className='text-sm text-muted-foreground'>
        {t('edu.common.loading')}
      </p>
    );
  }
  if (result.state === 'error') {
    return (
      <div role='alert' className='flex flex-col items-start gap-3'>
        <p className='text-sm text-destructive'>
          {result.forbidden
            ? t('edu.errors.PERMISSION_DENIED')
            : t('edu.common.loadError')}
        </p>
        <Button variant='outline' onClick={reload}>
          {t('edu.common.retry')}
        </Button>
      </div>
    );
  }
  return (
    <div className='flex flex-col gap-4'>
      {result.data.nhom.map((group) => (
        <section
          key={group.nhom}
          aria-label={t(`edu.duLieuThieu.${group.nhom}`)}
          className='rounded-lg border p-4'
        >
          <div className='flex flex-wrap items-baseline justify-between gap-2'>
            <h2 className='text-sm font-semibold'>
              {t(`edu.duLieuThieu.${group.nhom}`)}
            </h2>
            <span
              className={
                group.soLuong > 0
                  ? 'text-sm font-semibold text-destructive'
                  : 'text-sm text-muted-foreground'
              }
            >
              {group.soLuong}
            </span>
          </div>
          <p className='mt-1 text-xs text-muted-foreground'>
            {t(`edu.duLieuThieu.hint.${group.nhom}`)}
          </p>
          {group.mau.length > 0 ? (
            <ul className='mt-3 flex flex-col gap-1 text-sm'>
              {group.mau.map((row) => (
                // ui-component-exception: a short sample of record links under a summary count, navigation, not a record table
                <li key={`${row.loai}-${row.id}-${row.nhan}`}>
                  <RecordLink
                    to={
                      row.loai === 'hocVien'
                        ? `/hoc-vien/${row.id}`
                        : '/phu-huynh'
                    }
                  >
                    {row.nhan}
                  </RecordLink>
                </li>
              ))}
              {group.soLuong > group.mau.length ? (
                <li className='text-xs text-muted-foreground'>
                  {t('edu.duLieuThieu.more', {
                    count: group.soLuong - group.mau.length,
                  })}
                </li>
              ) : null}
            </ul>
          ) : null}
        </section>
      ))}
    </div>
  );
}
