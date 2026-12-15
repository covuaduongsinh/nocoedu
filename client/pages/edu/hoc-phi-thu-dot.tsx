import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { QrCode } from 'lucide-react';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';

import { formatMoney } from './format.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { post, todayVn, useRequest } from './kit.js';
import { useNoFundNotice } from './no-fund-notice.js';

export interface PayState {
  readonly goiHocId: string;
  readonly soTien: string;
  readonly hinhThuc: string;
  readonly noiDungCk: string;
}

interface Instalments {
  readonly chiaDot: boolean;
  readonly phaiThu: number;
  readonly daThu: number;
  readonly conNo: number;
  /** What the payment screen fills in. */
  readonly conPhaiThu: number;
}
interface Preview {
  readonly thuTu: number;
  readonly hocPhi: number;
  readonly tienSach: number;
  readonly soBuoi: number;
  readonly conNo: number;
  readonly congNgay: boolean;
}

/**
 * The dialog that takes a payment for a package. A package sold in instalments (`/goiHoc/dotThu` says so) is collected
 * with `/thanhToan/thuDot`, with a preview of how the money becomes books, tuition and sessions; any other package keeps
 * the ordinary payment.
 */
export function PayDialog(props: {
  readonly studentName: string;
  readonly pay: PayState;
  readonly onChange: (pay: PayState) => void;
  readonly onClose: () => void;
  readonly onDone: () => void;
  readonly onQr: (goiHocId: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const { pay } = props;
  const info = useRequest<Instalments>('/goiHoc/dotThu', {
    goiHocId: Number(pay.goiHocId),
  }).result;
  const instalments = info.state === 'ready' && info.data.chiaDot;
  const [preview, setPreview] = useState<Preview>();
  const noFundNotice = useNoFundNotice();
  // Until someone types, the amount is what is still owed, not the price of the package (V-03).
  const [typed, setTyped] = useState(false);
  // The day the money came in, not the day it is typed.
  const [day, setDay] = useState(() => todayVn());
  const amount =
    !typed && info.state === 'ready' && info.data.conPhaiThu > 0
      ? String(info.data.conPhaiThu)
      : pay.soTien;
  const body = {
    goiHocId: Number(pay.goiHocId),
    soTien: Number(amount),
    hinhThuc: pay.hinhThuc,
    ngay: day,
    noiDungCk: pay.noiDungCk.trim() || undefined,
  };
  return (
    <FormDialog
      open
      title={t('edu.hocPhi.payTitle')}
      description={t('edu.hocPhi.forStudentName', { name: props.studentName })}
      onClose={props.onClose}
      onSubmit={async () => {
        noFundNotice(
          await post(
            api,
            instalments ? '/thanhToan/thuDot' : '/thanhToan/ghiNhan',
            body,
          ),
        );
        props.onDone();
      }}
    >
      {instalments && info.state === 'ready' ? (
        <div
          className='rounded-lg border bg-muted/30 p-3 text-sm'
          role='status'
        >
          <div className='flex justify-between'>
            <span>{t('edu.thuDot.owed')}</span>
            <strong>{formatMoney(info.data.phaiThu)}</strong>
          </div>
          <div className='flex justify-between'>
            <span>{t('edu.thuDot.paid')}</span>
            <strong>{formatMoney(info.data.daThu)}</strong>
          </div>
          <div className='flex justify-between'>
            <span>{t('edu.thuDot.debt')}</span>
            <strong>{formatMoney(info.data.conNo)}</strong>
          </div>
        </div>
      ) : null}
      <TextField
        id='pay-so-tien'
        label={t('edu.hocPhi.payAmount')}
        type='number'
        value={amount}
        required
        onChange={(soTien) => {
          setTyped(true);
          setPreview(undefined);
          props.onChange({ ...pay, soTien });
        }}
      />
      <TextField
        id='pay-ngay'
        label={t('edu.hocPhi.receivedDay')}
        hint={t('edu.hocPhi.receivedDayHint')}
        type='date'
        value={day}
        required
        onChange={setDay}
      />
      <SelectField
        id='pay-hinh-thuc'
        label={t('edu.hocPhi.method')}
        value={pay.hinhThuc}
        onChange={(hinhThuc) => props.onChange({ ...pay, hinhThuc })}
        options={[
          { value: 'chuyen_khoan', label: t('edu.hocPhi.transfer') },
          { value: 'tien_mat', label: t('edu.hocPhi.cash') },
        ]}
      />
      <TextField
        id='pay-noi-dung'
        label={t('edu.hocPhi.payNote')}
        value={pay.noiDungCk}
        onChange={(noiDungCk) => props.onChange({ ...pay, noiDungCk })}
      />
      {instalments ? (
        <div className='flex flex-col gap-2'>
          <Button
            type='button'
            variant='outline'
            onClick={() => {
              void post(api, '/thanhToan/thuDot', { ...body, xemTruoc: true })
                .then((answer) =>
                  setPreview((answer as { data: Preview }).data),
                )
                .catch(() => setPreview(undefined));
            }}
          >
            {t('edu.thuDot.preview')}
          </Button>
          {preview ? (
            <p className='text-sm' role='status'>
              {t('edu.thuDot.previewLine', {
                n: preview.thuTu,
                book: formatMoney(preview.tienSach),
                tuition: formatMoney(preview.hocPhi),
                sessions: preview.soBuoi,
                debt: formatMoney(preview.conNo),
              })}{' '}
              {preview.congNgay
                ? t('edu.thuDot.creditNow')
                : t('edu.thuDot.creditLater')}
            </p>
          ) : null}
        </div>
      ) : null}
      <Button
        type='button'
        variant='outline'
        onClick={() => props.onQr(pay.goiHocId)}
      >
        <QrCode className='h-4 w-4' />
        {t('edu.hocPhi.showQr')}
      </Button>
    </FormDialog>
  );
}

/** The checkbox that sells a package to be paid in instalments. */
export function InstalmentCheckbox(props: {
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <label
      htmlFor='thu-dot-sell-checkbox'
      className='flex items-start gap-2 text-sm'
    >
      <Checkbox
        id='thu-dot-sell-checkbox'
        className='mt-1'
        checked={props.checked}
        onCheckedChange={(checked) => props.onChange(checked === true)}
      />
      <span>
        {t('edu.thuDot.sell.label')}
        <span className='block text-xs text-muted-foreground'>
          {t('edu.thuDot.sell.hint')}
        </span>
      </span>
    </label>
  );
}
