import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import { formatDay } from '../format.js';
import { text, useRequest } from '../kit.js';

interface Page {
  readonly rows: readonly Record<string, unknown>[];
  readonly total: number;
}

const PAGE_SIZE = 10;

/**
 * The changes of status of the student, newest first, with the reason of a pause or a stop (D2-06). Shown only to who
 * holds `edu.trangThaiHv` `view`: the administrator, the accountant and the branch manager, never the coach.
 */
export function StatusHistory({
  studentId,
}: {
  readonly studentId: number;
}): ReactElement | null {
  const { t } = useTranslation();
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.trangThaiHv' },
    action: 'view',
  });
  const [page, setPage] = useState(1);
  if (!can) return null;
  return (
    <section className='flex flex-col gap-3'>
      <h2 className='text-base font-semibold'>
        {t('edu.trangThaiLichSu.title')}
      </h2>
      <HistoryTable studentId={studentId} page={page} onPage={setPage} />
    </section>
  );
}

function HistoryTable({
  studentId,
  page,
  onPage,
}: {
  readonly studentId: number;
  readonly page: number;
  readonly onPage: (page: number) => void;
}): ReactElement {
  const { t } = useTranslation();
  const { result } = useRequest<Page>('hocVien/lichSuTrangThai', {
    hocVienId: studentId,
    trang: page,
    limit: PAGE_SIZE,
  });
  if (result.state === 'loading')
    return (
      <p className='text-sm text-muted-foreground'>{t('edu.common.loading')}</p>
    );
  if (result.state === 'error')
    return (
      <p role='alert' className='text-sm text-destructive'>
        {t('edu.trangThaiLichSu.loadError')}
      </p>
    );
  const { rows, total } = result.data;
  if (rows.length === 0)
    return (
      <p className='text-sm text-muted-foreground'>
        {t('edu.trangThaiLichSu.empty')}
      </p>
    );
  const status = (value: unknown): string =>
    value == null || value === ''
      ? t('edu.trangThaiLichSu.start')
      : t(`edu.status.${text(value)}`);
  return (
    <div className='flex flex-col gap-2'>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('edu.hocVien.ngay')}</TableHead>
            <TableHead>{t('edu.hocVien.trangThai')}</TableHead>
            <TableHead>{t('edu.lyDoNghi.label')}</TableHead>
            <TableHead>{t('edu.lyDoNghi.ghiChu')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={text(row.id)}>
              <TableCell>{formatDay(row.ngay)}</TableCell>
              <TableCell>
                {status(row.tuTrangThai)} {'→'} {status(row.denTrangThai)}
              </TableCell>
              <TableCell>
                {text(row.lyDo) ? t(`edu.lyDoNghi.${text(row.lyDo)}`) : ''}
              </TableCell>
              <TableCell>{text(row.ghiChu)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className='flex gap-2'>
        {page > 1 ? (
          <Button
            type='button'
            variant='ghost'
            size='sm'
            onClick={() => onPage(page - 1)}
          >
            {t('edu.trangThaiLichSu.prev')}
          </Button>
        ) : null}
        {total > page * PAGE_SIZE ? (
          <Button
            type='button'
            variant='ghost'
            size='sm'
            onClick={() => onPage(page + 1)}
          >
            {t('edu.trangThaiLichSu.next')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
