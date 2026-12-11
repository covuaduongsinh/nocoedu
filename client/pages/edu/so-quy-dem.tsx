import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';

import { formatDayVn, formatMoney } from './format.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { post, useRequest } from './kit.js';

interface Count {
  readonly ngay: string;
  readonly soDem: number;
  readonly soSo: number;
  readonly lech: number;
  readonly lyDo: string | null;
}

export interface CountState {
  readonly quy: readonly {
    readonly quyId: number;
    readonly ten: string;
    readonly quaHan: boolean;
    readonly lanCuoi: Count | null;
  }[];
}

/**
 * Counting the cash (V-19), below the cash book: the last count of each cash fund and the form for a new one. The form
 * never shows what the book says — that appears in the list once the count is saved.
 */
export function CashCounts(props: {
  readonly canCount: boolean;
}): ReactElement | null {
  const { t } = useTranslation();
  const [counting, setCounting] = useState(false);
  const state = useRequest<CountState>('/soQuy/demQuy/tinhTrang', {});
  const funds = state.result.state === 'ready' ? state.result.data.quy : [];
  if (funds.length === 0) return null;
  return (
    <section className='mx-auto mt-4 flex w-full max-w-6xl flex-col items-start gap-2 px-4 pb-6'>
      <h2 className='text-base font-semibold'>{t('edu.soQuy.count.title')}</h2>
      <ul
        aria-label={t('edu.soQuy.count.title')}
        className='w-full divide-y rounded-lg border text-sm'
      >
        {funds.map((fund) => (
          <li key={fund.quyId} className='flex flex-wrap gap-x-2 p-2'>
            <span className='font-medium'>{fund.ten}</span>
            <span>
              {fund.lanCuoi
                ? t('edu.soQuy.count.last', {
                    date: formatDayVn(fund.lanCuoi.ngay),
                    counted: formatMoney(fund.lanCuoi.soDem),
                    book: formatMoney(fund.lanCuoi.soSo),
                    diff: formatMoney(fund.lanCuoi.lech),
                  })
                : t('edu.soQuy.count.never')}
              {fund.lanCuoi?.lyDo ? ` · ${fund.lanCuoi.lyDo}` : ''}
            </span>
            {fund.quaHan ? (
              <span className='text-amber-700 dark:text-amber-400'>
                {t('edu.soQuy.count.overdue')}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      {props.canCount ? (
        <Button variant='outline' onClick={() => setCounting(true)}>
          {t('edu.soQuy.count.button')}
        </Button>
      ) : null}
      {counting ? (
        <CountDialog
          funds={funds}
          onClose={() => setCounting(false)}
          onSaved={state.reload}
        />
      ) : null}
    </section>
  );
}

function CountDialog(props: {
  readonly funds: CountState['quy'];
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [fund, setFund] = useState(
    props.funds.length === 1 ? String(props.funds[0]?.quyId) : '',
  );
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.soQuy.count.button')}
      description={t('edu.soQuy.count.hint')}
      submitLabel={t('edu.soQuy.count.save')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/soQuy/demQuy/ghi', {
          quyId: Number(fund),
          soDem: Number(amount),
          ...(reason.trim() ? { lyDo: reason.trim() } : {}),
        });
        props.onSaved();
      }}
    >
      <SelectField
        id='dem-quy'
        label={t('edu.soQuy.col.fund')}
        value={fund}
        required
        onChange={setFund}
        options={props.funds.map((item) => ({
          value: String(item.quyId),
          label: item.ten,
        }))}
      />
      <TextField
        id='dem-so-tien'
        label={t('edu.soQuy.count.amount')}
        type='number'
        value={amount}
        required
        onChange={setAmount}
      />
      <TextField
        id='dem-ly-do'
        label={t('edu.soQuy.count.reason')}
        value={reason}
        onChange={setReason}
      />
    </FormDialog>
  );
}
