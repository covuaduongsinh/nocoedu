import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';

import { formatDayVn, formatMoney } from './format.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { post, todayVn, useRequest } from './kit.js';

export interface AdvanceRow {
  readonly id: number;
  readonly userId: string;
  readonly soTien: number;
  readonly conLai: number;
  readonly ngay: string;
  readonly ghiChu: string | null;
}

interface Person {
  readonly userId: string;
  readonly ten: string;
}

interface Fund {
  readonly id: number;
  readonly ten: string;
  readonly soDu: number;
}

/**
 * Advances on pay (V-24): those still owing something, giving one (whoever pays salaries) and cancelling one nothing
 * was taken from yet (the administrator). The next payout takes them out by itself.
 */
export function Advances(props: {
  readonly people: readonly Person[];
  readonly rows: readonly AdvanceRow[];
  readonly canGive: boolean;
  readonly canCancel: boolean;
  readonly onSaved: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const [giving, setGiving] = useState(false);
  const [cancelling, setCancelling] = useState<AdvanceRow>();
  const nameOf = (userId: string) =>
    props.people.find((person) => person.userId === userId)?.ten ?? '';
  if (!props.canGive && props.rows.length === 0) return null;
  return (
    <div className='mt-4 flex flex-col items-start gap-2'>
      {props.rows.length > 0 ? (
        <ul
          aria-label={t('edu.kyLuong.advance.title')}
          className='w-full divide-y rounded-lg border text-sm'
        >
          {props.rows.map((row) => (
            // ui-component-exception: a short list of a period's salary advances with one cancel action, inside the payroll panel; no paging, sorting or selection to give a DataTable
            <li
              key={row.id}
              className='flex flex-wrap items-center justify-between gap-2 p-2'
            >
              <span>
                {t('edu.kyLuong.advance.line', {
                  name: nameOf(row.userId),
                  date: formatDayVn(row.ngay),
                  amount: formatMoney(row.soTien),
                  left: formatMoney(row.conLai),
                })}
                {row.ghiChu ? ` · ${row.ghiChu}` : ''}
              </span>
              {props.canCancel && row.conLai === row.soTien ? (
                <Button
                  size='sm'
                  variant='ghost'
                  onClick={() => setCancelling(row)}
                >
                  {t('edu.kyLuong.advance.cancel')}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {props.canGive && props.people.length > 0 ? (
        <Button variant='outline' onClick={() => setGiving(true)}>
          {t('edu.kyLuong.advance.give')}
        </Button>
      ) : null}
      {giving ? (
        <GiveDialog
          people={props.people}
          onClose={() => setGiving(false)}
          onSaved={props.onSaved}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          row={cancelling}
          onClose={() => setCancelling(undefined)}
          onSaved={props.onSaved}
        />
      ) : null}
    </div>
  );
}

function GiveDialog(props: {
  readonly people: readonly Person[];
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [userId, setUserId] = useState('');
  const [fund, setFund] = useState('');
  const [date, setDate] = useState(() => todayVn());
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const funds = useRequest<{ quy: readonly Fund[] }>('/soQuy/quy/danhSach', {});
  const list = funds.result.state === 'ready' ? funds.result.data.quy : [];
  return (
    <FormDialog
      open
      title={t('edu.kyLuong.advance.give')}
      description={t('edu.kyLuong.advance.hint')}
      submitLabel={t('edu.kyLuong.advance.give')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/kyLuong/ung', {
          userId,
          quyId: Number(fund),
          ngay: date,
          soTien: Number(amount),
          ...(note.trim() ? { ghiChu: note.trim() } : {}),
        });
        props.onSaved();
      }}
    >
      <SelectField
        id='ung-nguoi'
        label={t('edu.kyLuong.extra.coach')}
        value={userId}
        required
        onChange={setUserId}
        options={props.people.map((person) => ({
          value: person.userId,
          label: person.ten,
        }))}
      />
      <TextField
        id='ung-tien'
        label={t('edu.kyLuong.extra.amount')}
        type='number'
        value={amount}
        required
        onChange={setAmount}
      />
      <SelectField
        id='ung-quy'
        label={t('edu.kyLuong.fund')}
        value={fund}
        required
        onChange={setFund}
        options={list.map((item) => ({
          value: String(item.id),
          label: `${item.ten} (${formatMoney(item.soDu)})`,
        }))}
      />
      <TextField
        id='ung-ngay'
        label={t('edu.kyLuong.date')}
        type='date'
        value={date}
        required
        onChange={setDate}
      />
      <TextField
        id='ung-ghi-chu'
        label={t('edu.kyLuong.extra.note')}
        value={note}
        onChange={setNote}
      />
    </FormDialog>
  );
}

function CancelDialog(props: {
  readonly row: AdvanceRow;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.kyLuong.advance.cancel')}
      description={t('edu.kyLuong.advance.cancelHint', {
        amount: formatMoney(props.row.soTien),
      })}
      submitLabel={t('edu.kyLuong.advance.cancel')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/kyLuong/huyUng', {
          id: props.row.id,
          lyDo: reason,
        });
        props.onSaved();
      }}
    >
      <TextField
        id='ung-ly-do-huy'
        label={t('edu.kyLuong.cancelReason')}
        value={reason}
        required
        onChange={setReason}
      />
    </FormDialog>
  );
}
