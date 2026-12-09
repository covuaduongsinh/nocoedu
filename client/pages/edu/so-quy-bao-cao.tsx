import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { Download, Lock, LockOpen } from 'lucide-react';
import { useState, type ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import { saveCsvStream } from './download.js';
import { formatMoney } from './format.js';
import { FormDialog, TextField } from './form-parts.js';
import { post, todayVn, useRequest } from './kit.js';

/** The first month of the ledger (`server/edu/so-quy.ts`). */
const FIRST_MONTH = '2027-01';

interface FundLine {
  readonly quyId: number;
  readonly ten: string;
  readonly dauKy: number;
  readonly thu: number;
  readonly chi: number;
  readonly chuyenDen: number;
  readonly chuyenDi: number;
  readonly cuoiKy: number;
}
interface CategoryLine {
  readonly loai: 'thu' | 'chi';
  readonly danhMuc: string;
  readonly tong: number;
}
interface MonthReport {
  readonly quy: readonly FundLine[];
  readonly danhMuc: readonly CategoryLine[];
  readonly tongThu: number;
  readonly tongChi: number;
  readonly chenhLech: number;
  readonly daKhoa: boolean;
}

const money = (value: number): string => formatMoney(value);

/**
 * The income and expense report of one month (L2-3): per fund (opening, income, expense, transfers, closing) and per
 * category, the CSV of the month's entries, and — for who holds `edu.soQuy` `void` — closing and reopening the month.
 * A closed month takes no new entry and none of its entries can be cancelled.
 */
export function MonthReportDialog(props: {
  readonly canClose: boolean;
  readonly onClose: () => void;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const today = todayVn().slice(0, 7);
  const [month, setMonth] = useState(today < FIRST_MONTH ? FIRST_MONTH : today);
  const [locking, setLocking] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [failed, setFailed] = useState(false);
  const valid = /^\d{4}-(0[1-9]|1[0-2])$/u.test(month) && month >= FIRST_MONTH;
  const { result, reload } = useRequest<MonthReport>(
    '/soQuy/baoCao',
    valid ? { thang: month } : { thang: FIRST_MONTH },
  );
  const report = result.state === 'ready' && valid ? result.data : undefined;
  const changed = (): void => {
    reload();
    props.onChanged();
  };
  const download = async (): Promise<void> => {
    setFailed(false);
    try {
      const stream = await api.stream({
        path: '/soQuy/xuatCsv',
        method: 'POST',
        json: { thang: month },
      });
      await saveCsvStream(stream, `so-quy-${month}.csv`);
    } catch {
      setFailed(true);
    }
  };

  return (
    <>
      <Dialog
        open
        onOpenChange={(open) => (open ? undefined : props.onClose())}
      >
        <DialogContent className='max-w-3xl'>
          <DialogHeader>
            <DialogTitle>{t('edu.soQuy.report.title')}</DialogTitle>
            <DialogDescription>{t('edu.soQuy.report.hint')}</DialogDescription>
          </DialogHeader>
          <div className='flex flex-wrap items-end gap-3'>
            <TextField
              id='bc-thang'
              type='month'
              label={t('edu.soQuy.report.month')}
              value={month}
              required
              onChange={setMonth}
            />
            {report ? (
              <StatusBadge tone={report.daKhoa ? 'warning' : 'success'}>
                {report.daKhoa
                  ? t('edu.soQuy.report.closed')
                  : t('edu.soQuy.report.open')}
              </StatusBadge>
            ) : null}
          </div>
          {!valid ? (
            <p role='alert' className='text-sm text-destructive'>
              {t('edu.soQuy.report.badMonth')}
            </p>
          ) : result.state === 'loading' ? (
            <p role='status' className='text-sm'>
              {t('edu.common.loading')}
            </p>
          ) : result.state === 'error' ? (
            <p role='alert' className='text-sm text-destructive'>
              {t('edu.common.loadError')}
            </p>
          ) : report ? (
            <div className='flex max-h-[50vh] flex-col gap-4 overflow-auto'>
              <p className='text-sm'>
                {t('edu.soQuy.report.totals', {
                  income: money(report.tongThu),
                  expense: money(report.tongChi),
                  net: money(report.chenhLech),
                })}
              </p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('edu.soQuy.col.fund')}</TableHead>
                    <TableHead className='text-right'>
                      {t('edu.soQuy.report.opening')}
                    </TableHead>
                    <TableHead className='text-right'>
                      {t('edu.soQuy.entry.thu')}
                    </TableHead>
                    <TableHead className='text-right'>
                      {t('edu.soQuy.entry.chi')}
                    </TableHead>
                    <TableHead className='text-right'>
                      {t('edu.soQuy.report.transferIn')}
                    </TableHead>
                    <TableHead className='text-right'>
                      {t('edu.soQuy.report.transferOut')}
                    </TableHead>
                    <TableHead className='text-right'>
                      {t('edu.soQuy.report.closing')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.quy.map((line) => (
                    <TableRow key={line.quyId}>
                      <TableCell>{line.ten}</TableCell>
                      <TableCell className='text-right'>
                        {money(line.dauKy)}
                      </TableCell>
                      <TableCell className='text-right'>
                        {money(line.thu)}
                      </TableCell>
                      <TableCell className='text-right'>
                        {money(line.chi)}
                      </TableCell>
                      <TableCell className='text-right'>
                        {money(line.chuyenDen)}
                      </TableCell>
                      <TableCell className='text-right'>
                        {money(line.chuyenDi)}
                      </TableCell>
                      <TableCell className='text-right'>
                        {money(line.cuoiKy)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('edu.soQuy.col.kind')}</TableHead>
                    <TableHead>{t('edu.soQuy.col.category')}</TableHead>
                    <TableHead className='text-right'>
                      {t('edu.soQuy.col.amount')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.danhMuc.map((line) => (
                    <TableRow key={`${line.loai}:${line.danhMuc}`}>
                      <TableCell>{t(`edu.soQuy.entry.${line.loai}`)}</TableCell>
                      <TableCell>
                        {t(`edu.soQuy.category.${line.danhMuc}`)}
                      </TableCell>
                      <TableCell className='text-right'>
                        {money(line.tong)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : null}
          {failed ? (
            <p role='alert' className='text-sm text-destructive'>
              {t('edu.soQuy.report.csvFailed')}
            </p>
          ) : null}
          <DialogFooter>
            <Button type='button' variant='outline' onClick={props.onClose}>
              {t('edu.soQuy.report.dismiss')}
            </Button>
            <Button
              type='button'
              variant='outline'
              disabled={!valid}
              onClick={() => void download()}
              className='gap-1.5'
            >
              <Download className='h-4 w-4' />
              <span>{t('edu.soQuy.report.csv')}</span>
            </Button>
            {props.canClose && report ? (
              report.daKhoa ? (
                <Button
                  type='button'
                  onClick={() => setReopening(true)}
                  className='gap-1.5'
                >
                  <LockOpen className='h-4 w-4' />
                  <span>{t('edu.soQuy.lock.reopen')}</span>
                </Button>
              ) : (
                <Button
                  type='button'
                  onClick={() => setLocking(true)}
                  className='gap-1.5'
                >
                  <Lock className='h-4 w-4' />
                  <span>{t('edu.soQuy.lock.close')}</span>
                </Button>
              )
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {locking ? (
        <LockDialog
          month={month}
          onClose={() => setLocking(false)}
          onDone={changed}
        />
      ) : null}
      {reopening ? (
        <ReopenDialog
          month={month}
          onClose={() => setReopening(false)}
          onDone={changed}
        />
      ) : null}
    </>
  );
}

/** Closes a month after the person confirms. */
function LockDialog(props: {
  readonly month: string;
  readonly onClose: () => void;
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  return (
    <FormDialog
      open
      title={t('edu.soQuy.lock.title', { month: props.month })}
      description={t('edu.soQuy.lock.hint')}
      submitLabel={t('edu.soQuy.lock.close')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/soQuy/khoaThang/khoa', { thang: props.month });
        props.onDone();
      }}
    />
  );
}

/** Reopens a closed month: the reason is required and stays on record. */
function ReopenDialog(props: {
  readonly month: string;
  readonly onClose: () => void;
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.soQuy.lock.reopenTitle', { month: props.month })}
      description={t('edu.soQuy.lock.reopenHint')}
      submitLabel={t('edu.soQuy.lock.reopen')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/soQuy/khoaThang/mo', {
          thang: props.month,
          lyDo: reason.trim(),
        });
        props.onDone();
      }}
    >
      <TextField
        id='kt-ly-do'
        label={t('edu.soQuy.lock.reason')}
        value={reason}
        required
        onChange={setReason}
      />
    </FormDialog>
  );
}
