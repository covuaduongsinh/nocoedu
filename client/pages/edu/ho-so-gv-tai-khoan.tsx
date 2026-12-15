import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { FeedbackForm } from '#components/feedback-form';
import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';

import { TextField } from './form-parts.js';
import { useErrorMessage, useRequest } from './kit.js';

/** What `/hoSoGv/taiKhoan/xem` answers: the number is masked, never whole. */
interface PayeeAccount {
  readonly userId: string;
  readonly taiKhoan: {
    readonly maNganHang: string;
    readonly soTaiKhoanCuoi: string;
    readonly tenChuTaiKhoan: string;
    readonly ghiLuc: string;
  } | null;
}

/**
 * The bank account a coach is paid into (E-09 PR1): the bank code (6-digit BIN), the last four digits of the number and
 * the holder; a form that replaces it, and forgetting it. Only the administrator holds `edu.hoSoGv` `manage`, so only
 * the administrator opens this; the server refuses anyone else. The whole number is typed again to change it: it is
 * never sent back to a screen.
 */
export function PayeeAccountDialog(props: {
  readonly userId: string;
  readonly name: string;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const { result, reload } = useRequest<PayeeAccount>('/hoSoGv/taiKhoan/xem', {
    userId: props.userId,
  });
  const [maNganHang, setMaNganHang] = useState('');
  const [soTaiKhoan, setSoTaiKhoan] = useState('');
  const [tenChuTaiKhoan, setTenChuTaiKhoan] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const send = async (path: string, json: unknown) => {
    if (busy) return false;
    setBusy(true);
    setError(undefined);
    try {
      await api.request({ path, method: 'POST', json });
      reload();
      return true;
    } catch (cause) {
      setError(message(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const account = result.state === 'ready' ? result.data.taiKhoan : null;
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : props.onClose())}>
      <DialogContent className='max-w-lg'>
        <DialogHeader>
          <DialogTitle>
            {t('edu.hoSoGv.taiKhoan.title', { name: props.name })}
          </DialogTitle>
          <DialogDescription>{t('edu.hoSoGv.taiKhoan.hint')}</DialogDescription>
        </DialogHeader>
        {result.state === 'loading' ? (
          <p role='status' className='text-sm text-muted-foreground'>
            {t('edu.common.loading')}
          </p>
        ) : result.state === 'error' ? (
          <p role='alert' className='text-sm text-destructive'>
            {t('edu.common.loadError')}
          </p>
        ) : account ? (
          <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm'>
            <dt className='text-muted-foreground'>
              {t('edu.hoSoGv.taiKhoan.bank')}
            </dt>
            <dd>{account.maNganHang}</dd>
            <dt className='text-muted-foreground'>
              {t('edu.hoSoGv.taiKhoan.number')}
            </dt>
            <dd>{account.soTaiKhoanCuoi}</dd>
            <dt className='text-muted-foreground'>
              {t('edu.hoSoGv.taiKhoan.holder')}
            </dt>
            <dd>{account.tenChuTaiKhoan}</dd>
            <dd className='col-span-2 flex items-center gap-2 pt-2'>
              {/* Two steps: forgetting the account asks once more. */}
              {confirming ? (
                <>
                  <span className='text-muted-foreground'>
                    {t('edu.hoSoGv.taiKhoan.removeConfirm')}
                  </span>
                  <Button
                    size='sm'
                    variant='destructive'
                    disabled={busy}
                    onClick={() =>
                      void send('/hoSoGv/taiKhoan/xoa', {
                        userId: props.userId,
                      }).then(() => setConfirming(false))
                    }
                  >
                    {t('edu.hoSoGv.taiKhoan.remove')}
                  </Button>
                  <Button
                    size='sm'
                    variant='ghost'
                    disabled={busy}
                    onClick={() => setConfirming(false)}
                  >
                    {t('edu.common.cancel')}
                  </Button>
                </>
              ) : (
                <Button
                  size='sm'
                  variant='outline'
                  disabled={busy}
                  onClick={() => setConfirming(true)}
                >
                  {t('edu.hoSoGv.taiKhoan.remove')}
                </Button>
              )}
            </dd>
          </dl>
        ) : (
          <p className='text-sm text-muted-foreground'>
            {t('edu.hoSoGv.taiKhoan.empty')}
          </p>
        )}
        <FeedbackForm
          className='grid gap-3 border-t pt-3'
          onSubmit={(event) => {
            event.preventDefault();
            void send('/hoSoGv/taiKhoan/luu', {
              userId: props.userId,
              maNganHang,
              soTaiKhoan,
              tenChuTaiKhoan,
            }).then((done) => {
              if (done) {
                setMaNganHang('');
                setSoTaiKhoan('');
                setTenChuTaiKhoan('');
              }
            });
          }}
        >
          <h3 className='text-sm font-semibold'>
            {account
              ? t('edu.hoSoGv.taiKhoan.replace')
              : t('edu.hoSoGv.taiKhoan.add')}
          </h3>
          <TextField
            id='tai-khoan-ngan-hang'
            label={t('edu.hoSoGv.taiKhoan.bank')}
            hint={t('edu.hoSoGv.taiKhoan.bankHint')}
            value={maNganHang}
            required
            onChange={setMaNganHang}
          />
          <TextField
            id='tai-khoan-so'
            label={t('edu.hoSoGv.taiKhoan.number')}
            value={soTaiKhoan}
            required
            onChange={setSoTaiKhoan}
          />
          <TextField
            id='tai-khoan-chu'
            label={t('edu.hoSoGv.taiKhoan.holder')}
            hint={t('edu.hoSoGv.taiKhoan.holderHint')}
            value={tenChuTaiKhoan}
            required
            onChange={setTenChuTaiKhoan}
          />
          <div>
            <Button type='submit' disabled={busy}>
              {t('edu.hoSoGv.taiKhoan.save')}
            </Button>
          </div>
        </FeedbackForm>
        {error ? (
          <p role='alert' className='text-sm text-destructive'>
            {error}
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
