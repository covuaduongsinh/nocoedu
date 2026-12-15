import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useState, type ReactElement } from 'react';

import { formatDay } from '../format.js';
import { FormDialog, TextField } from '../form-parts.js';
import { post, text, todayVn } from '../kit.js';
import type { Payment } from './types.js';

interface Change {
  readonly id: number;
  readonly ngayCu: string;
  readonly ngayMoi: string;
  readonly nguoiThucHien: string | null;
  readonly luc: unknown;
}

/**
 * Puts the day money was really received on a payment (`POST /thanhToan/doiNgay`), for the administrator and the
 * accountant. The corrections made before are listed below the field (`POST /thanhToan/lichSuDoiNgay`); the server keeps
 * every change and does not touch the cash-book receipt.
 */
export function ChangeDayDialog(props: {
  readonly payment: Payment;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [day, setDay] = useState(props.payment.ngay);
  const [history, setHistory] = useState<readonly Change[]>();
  useEffect(() => {
    let alive = true;
    post(api, '/thanhToan/lichSuDoiNgay', { id: props.payment.id })
      .then((answer) => {
        if (alive) setHistory((answer as { data: Change[] }).data);
      })
      .catch(() => {
        if (alive) setHistory([]);
      });
    return () => {
      alive = false;
    };
  }, [api, props.payment.id]);
  return (
    <FormDialog
      open
      title={t('edu.thanhToan.doiNgay.title', {
        number: props.payment.soPhieu ?? `#${props.payment.id}`,
      })}
      description={t('edu.thanhToan.doiNgay.hint')}
      submitLabel={t('edu.thanhToan.doiNgay.submit')}
      submitDisabled={!day || day === props.payment.ngay || day > todayVn()}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/thanhToan/doiNgay', {
          id: props.payment.id,
          ngay: day,
        });
        props.onSaved();
      }}
    >
      <TextField
        id='tt-doi-ngay'
        label={t('edu.thanhToan.doiNgay.field')}
        type='date'
        value={day}
        required
        onChange={setDay}
      />
      {history && history.length > 0 ? (
        <div className='flex flex-col gap-1 text-sm'>
          <strong>{t('edu.thanhToan.doiNgay.history')}</strong>
          <ul className='flex flex-col gap-1 text-muted-foreground'>
            {history.map((change) => (
              // ui-component-exception: a read-only timeline of earlier date changes inside a dialog, each a single line with no paging, sorting or selection
              <li key={change.id}>
                {t('edu.thanhToan.doiNgay.line', {
                  from: formatDay(change.ngayCu),
                  to: formatDay(change.ngayMoi),
                  who: change.nguoiThucHien ?? '—',
                  at: formatDay(text(change.luc).slice(0, 10)),
                })}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </FormDialog>
  );
}
