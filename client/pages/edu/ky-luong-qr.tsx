import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { formatMoney } from './format.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { post, todayVn, useRequest } from './kit.js';

/**
 * The salary QR of E-09 PR2, for the administrator only (decision of 13/12/2026): the pay screen offers "Mã QR chuyển
 * lương" on a line of a closed month that is not paid yet, when the coach has a payee account. The dialog shows the
 * VietQR the server makes (amount, content, the last four digits of the account) and "Đã chuyển" pays the line through
 * `/kyLuong/chi`, as the ordinary pay button does. The application never learns that the money left: the person who
 * transferred says so.
 */

interface SalaryQr {
  readonly soTien: number;
  readonly truUng: number;
  readonly noiDungCk: string;
  readonly maNganHang: string;
  readonly soTaiKhoanCuoi: string;
  readonly tenChuTaiKhoan: string;
  readonly url: string;
}

interface Fund {
  readonly id: number;
  readonly ten: string;
  readonly soDu: number;
}

export function SalaryQrDialog(props: {
  readonly thang: string;
  readonly userId: string;
  readonly name: string;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  // The refusal of the server by its reason (no account, already paid, nothing left to transfer).
  const reasonText = (reason?: string): string => {
    const key = reason ? `edu.errors.${reason}` : '';
    const text = key ? t(key) : '';
    return text && text !== key ? text : t('edu.errors.generic');
  };
  const [fund, setFund] = useState('');
  const [date, setDate] = useState(() => todayVn());
  const qr = useRequest<SalaryQr>('/kyLuong/maQr', {
    thang: props.thang,
    userId: props.userId,
    ngay: date,
  });
  const funds = useRequest<{ quy: readonly Fund[] }>('/soQuy/quy/danhSach', {});
  const list = funds.result.state === 'ready' ? funds.result.data.quy : [];
  const code = qr.result.state === 'ready' ? qr.result.data : undefined;
  return (
    <FormDialog
      open
      title={t('edu.kyLuong.qr.title', { name: props.name })}
      description={t('edu.kyLuong.qr.hint')}
      submitLabel={t('edu.kyLuong.qr.paid')}
      submitDisabled={!code}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/kyLuong/chi', {
          thang: props.thang,
          userId: props.userId,
          quyId: Number(fund),
          ngay: date,
        });
        props.onSaved();
      }}
    >
      {qr.result.state === 'loading' ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.kyLuong.qr.loading')}
        </p>
      ) : null}
      {qr.result.state === 'error' ? (
        <p role='alert' className='text-sm text-destructive'>
          {reasonText(qr.result.reason)}
        </p>
      ) : null}
      {code ? (
        <div className='flex flex-col items-center gap-3'>
          <img
            src={code.url}
            alt={t('edu.kyLuong.qr.alt')}
            className='size-56 rounded-md border bg-background object-contain'
          />
          <dl className='grid w-full grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm'>
            <dt className='text-muted-foreground'>
              {t('edu.kyLuong.qr.amount')}
            </dt>
            <dd className='font-semibold'>{formatMoney(code.soTien)}</dd>
            <dt className='text-muted-foreground'>
              {t('edu.kyLuong.qr.content')}
            </dt>
            <dd className='font-mono'>{code.noiDungCk}</dd>
            <dt className='text-muted-foreground'>
              {t('edu.kyLuong.qr.account')}
            </dt>
            <dd>
              {code.maNganHang} · {code.soTaiKhoanCuoi} · {code.tenChuTaiKhoan}
            </dd>
          </dl>
        </div>
      ) : null}
      <SelectField
        id='ky-luong-qr-quy'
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
        id='ky-luong-qr-ngay'
        label={t('edu.kyLuong.date')}
        type='date'
        value={date}
        required
        onChange={setDate}
      />
    </FormDialog>
  );
}
