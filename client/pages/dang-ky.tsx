import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useState, type ReactElement } from 'react';

import { FeedbackForm } from '#components/feedback-form';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import { Input } from '#components/ui/input';
import { Label } from '#components/ui/label';

import { AuthPage } from './auth/shared.js';
import { SelectField, TextField } from './edu/form-parts.js';
import { useErrorMessage } from './edu/kit.js';

interface Open {
  readonly bat: boolean;
  readonly phienBanDieuKhoan?: string;
  readonly coSo?: readonly { ma: string; ten: string }[];
}

/**
 * `/dang-ky`: the public registration page (D2-03b). It is open to anyone who has the link and is closed unless the
 * administrator turns it on (`EDU_INTAKE_PUBLIC_PAGE`): the server then answers `bat: false` and the page says so.
 * It asks for a parent's name and phone and the branch, never anything about the child, and the consent names the
 * version of its text. The field `website` is a trap for bots: a person never sees it.
 */
export default function RegistrationPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const [state, setState] = useState<
    'loading' | 'closed' | 'form' | 'done' | 'error'
  >('loading');
  const [open, setOpen] = useState<Open>({ bat: false });
  const [hoTen, setHoTen] = useState('');
  const [soDienThoai, setSoDienThoai] = useState('');
  const [coSoMa, setCoSoMa] = useState('');
  const [agree, setAgree] = useState(false);
  const [trap, setTrap] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let alive = true;
    api
      .request<{ data: Open }>({ path: 'tiepNhan/congKhai', method: 'GET' })
      .then((body) => {
        if (!alive) return;
        setOpen(body.data);
        setCoSoMa(body.data.coSo?.[0]?.ma ?? '');
        setState(body.data.bat ? 'form' : 'closed');
      })
      .catch(() => {
        if (alive) setState('error');
      });
    return () => {
      alive = false;
    };
  }, [api]);

  const submit = async (): Promise<void> => {
    if (busy || !agree) return;
    setBusy(true);
    setError(undefined);
    try {
      await api.request({
        path: 'tiepNhan/dangKyCongKhai',
        method: 'POST',
        json: {
          hoTen,
          soDienThoai,
          ...(coSoMa ? { coSoMa } : {}),
          dongY: true,
          phienBanDieuKhoan: open.phienBanDieuKhoan,
          website: trap,
        },
      });
      setState('done');
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  const branches = open.coSo ?? [];
  return (
    <AuthPage
      description={t('edu.dangKy.description')}
      title={t('edu.dangKy.title')}
    >
      {state === 'loading' ? null : state === 'closed' ? (
        <p role='status'>{t('edu.dangKy.closed')}</p>
      ) : state === 'error' ? (
        <p role='alert'>{t('edu.dangKy.loadError')}</p>
      ) : state === 'done' ? (
        <p role='status'>{t('edu.dangKy.done')}</p>
      ) : (
        <FeedbackForm
          className='flex flex-col gap-4'
          onSubmit={submit}
          submitting={busy}
        >
          <TextField
            id='dang-ky-ho-ten'
            label={t('edu.dangKy.hoTen')}
            value={hoTen}
            onChange={setHoTen}
            required
          />
          <TextField
            id='dang-ky-so-dien-thoai'
            label={t('edu.dangKy.soDienThoai')}
            value={soDienThoai}
            onChange={setSoDienThoai}
            required
          />
          {branches.length > 1 ? (
            <SelectField
              id='dang-ky-co-so'
              label={t('edu.dangKy.coSo')}
              value={coSoMa}
              onChange={setCoSoMa}
              options={branches.map((b) => ({ value: b.ma, label: b.ten }))}
              required
            />
          ) : null}
          {/* The trap: out of sight and out of the tab order. */}
          <div
            aria-hidden='true'
            style={{ position: 'absolute', left: '-10000px' }}
          >
            <Input
              autoComplete='off'
              name='website'
              tabIndex={-1}
              value={trap}
              onChange={(event) => setTrap(event.target.value)}
            />
          </div>
          <div className='flex items-start gap-2 text-sm'>
            <Checkbox
              checked={agree}
              className='mt-1'
              id='dang-ky-dong-y'
              onCheckedChange={(checked) => setAgree(checked === true)}
            />
            <Label
              className='font-normal leading-normal'
              htmlFor='dang-ky-dong-y'
            >
              <span>
                {t('edu.dangKy.dongY')}{' '}
                <span className='text-muted-foreground'>
                  ({t('edu.dangKy.phienBan')} {open.phienBanDieuKhoan})
                </span>
              </span>
            </Label>
          </div>
          {error ? <p role='alert'>{error}</p> : null}
          <Button disabled={busy || !agree} type='submit'>
            {t('edu.dangKy.gui')}
          </Button>
        </FeedbackForm>
      )}
    </AuthPage>
  );
}
