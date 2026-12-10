import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { RecordLink } from '#components/record-link';
import { Button } from '#components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import type { RenewalAnswer } from '../../../shared/edu-gia-han.js';
import { SessionBalanceBadge } from './edu-ui-parts.js';
import { formatDayVn } from './format.js';
import { PAGE_SIZE, post, useErrorMessage, useRequest } from './kit.js';
import type { RenewalList } from './use-hang-gia-han.js';

/**
 * The open renewal requests, oldest first. Answering records the answer only; the package and the payment are made at
 * the cashier, which the row leads to.
 */
export function RenewalQueue(props: {
  readonly canProcess: boolean;
  readonly reloadKey: number;
  readonly onChanged: () => void;
  readonly onServe: (hocVienId: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const errorMessage = useErrorMessage();
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const { result, reload } = useRequest<RenewalList>('/giaHan/danhSach', {
    trang: page,
    limit: PAGE_SIZE,
    k: props.reloadKey,
  });

  const answer = async (id: number, ketQua: RenewalAnswer): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await post(api, '/giaHan/xuLy', { id, ketQua });
      props.onChanged();
    } catch (cause) {
      setError(errorMessage(cause));
      reload();
    } finally {
      setBusy(false);
    }
  };

  const pages =
    result.state === 'ready'
      ? Math.max(1, Math.ceil(result.data.tong / PAGE_SIZE))
      : 1;
  return (
    <section className='flex flex-col gap-4'>
      <p className='text-sm text-muted-foreground'>{t('edu.giaHan.hint')}</p>
      {error ? (
        <p role='alert' className='text-sm font-medium text-destructive'>
          {error}
        </p>
      ) : null}
      {result.state === 'loading' ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      ) : result.state === 'error' ? (
        <div className='flex items-center gap-3'>
          <p role='alert' className='text-sm'>
            {t('edu.errors.generic')}
          </p>
          <Button variant='outline' size='sm' onClick={reload}>
            {t('edu.common.retry')}
          </Button>
        </div>
      ) : result.data.yeuCau.length === 0 ? (
        <p className='text-sm text-muted-foreground'>{t('edu.giaHan.empty')}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('edu.giaHan.student')}</TableHead>
              <TableHead>{t('edu.giaHan.sessions')}</TableHead>
              <TableHead>{t('edu.giaHan.sentOn')}</TableHead>
              <TableHead>{t('edu.giaHan.actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {result.data.yeuCau.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <RecordLink to={`/hoc-vien/${row.hocVienId}`}>
                    {row.hoTen} ({row.ma})
                  </RecordLink>
                </TableCell>
                <TableCell>
                  <SessionBalanceBadge balance={row.soBuoiConLai} />
                </TableCell>
                <TableCell>{formatDayVn(row.ngayGui)}</TableCell>
                <TableCell>
                  <div className='flex flex-wrap gap-2'>
                    <Button
                      variant='outline'
                      size='sm'
                      onClick={() => props.onServe(String(row.hocVienId))}
                    >
                      {t('edu.giaHan.cashier')}
                    </Button>
                    {props.canProcess ? (
                      <>
                        <Button
                          size='sm'
                          disabled={busy}
                          onClick={() => void answer(row.id, 'da_duyet')}
                        >
                          {t('edu.giaHan.accept')}
                        </Button>
                        <Button
                          variant='outline'
                          size='sm'
                          disabled={busy}
                          onClick={() => void answer(row.id, 'tu_choi')}
                        >
                          {t('edu.giaHan.decline')}
                        </Button>
                      </>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {pages > 1 ? (
        <div className='flex items-center justify-end gap-2 text-sm'>
          <Button
            variant='outline'
            size='sm'
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            {t('edu.common.prev')}
          </Button>
          <span>
            {page}/{pages}
          </span>
          <Button
            variant='outline'
            size='sm'
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}
          >
            {t('edu.common.next')}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
