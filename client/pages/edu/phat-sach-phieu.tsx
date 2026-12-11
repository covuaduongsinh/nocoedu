import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import { FormDialog, TextField } from './form-parts.js';
import { formatDayVn, formatMoney } from './format.js';
import { post, useRequest } from './kit.js';

interface Receipt {
  readonly id: number;
  readonly hoTen: string;
  readonly soPhieu: string;
  readonly ngay: string;
  readonly soTien: number;
  readonly daHuy: boolean;
}

/** The latest receipts of book money taken on its own (V-04). The administrator may void one, with a reason. */
export function BookReceipts(props: {
  readonly version: number;
  readonly onChanged: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const { can: canVoid } = useCan({
    resource: { type: 'composite', id: 'edu.thanhToanHuy' },
    action: 'void',
  });
  const { result } = useRequest<{ rows: Receipt[] }>('/nopSach/danhSach', {
    v: props.version,
  });
  const [voiding, setVoiding] = useState<Receipt>();
  const [reason, setReason] = useState('');
  if (result.state !== 'ready' || !result.data.rows?.length) return null;
  return (
    <section className='mx-auto w-full max-w-6xl px-4 pb-8'>
      <h2 className='mb-3 text-lg font-semibold'>{t('edu.nopSach.title')}</h2>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('edu.nopSach.number')}</TableHead>
            <TableHead>{t('edu.phatSach.ngay')}</TableHead>
            <TableHead>{t('edu.phatSach.hocVien')}</TableHead>
            <TableHead>{t('edu.quySach.soTien')}</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {result.data.rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell>{row.soPhieu}</TableCell>
              <TableCell>{formatDayVn(row.ngay)}</TableCell>
              <TableCell>{row.hoTen}</TableCell>
              <TableCell>{formatMoney(row.soTien)}</TableCell>
              <TableCell className='text-right'>
                {row.daHuy ? (
                  <StatusBadge tone='warning'>
                    {t('edu.nopSach.voided')}
                  </StatusBadge>
                ) : canVoid ? (
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() => {
                      setReason('');
                      setVoiding(row);
                    }}
                  >
                    {t('edu.nopSach.void')}
                  </Button>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {voiding ? (
        <FormDialog
          open
          title={t('edu.nopSach.voidTitle', { number: voiding.soPhieu })}
          submitLabel={t('edu.nopSach.void')}
          onClose={() => setVoiding(undefined)}
          onSubmit={async () => {
            await post(api, '/nopSach/huy', { id: voiding.id, lyDo: reason });
            props.onChanged();
          }}
        >
          <TextField
            id='nop-sach-ly-do'
            label={t('edu.nopSach.reason')}
            value={reason}
            required
            onChange={setReason}
          />
        </FormDialog>
      ) : null}
    </section>
  );
}
