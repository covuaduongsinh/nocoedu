import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useState, type ReactElement } from 'react';

import { FeedbackForm } from '#components/feedback-form';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import { Input } from '#components/ui/input';

import { AuthPage } from './auth/shared.js';
import { formatDayVn } from './edu/format.js';
import { SelectField, TextField } from './edu/form-parts.js';
import { useErrorMessage } from './edu/kit.js';

interface PublicEvent {
  readonly id: number;
  readonly ten: string;
  readonly ngay: string;
  readonly gio: string | null;
  readonly diaDiem: string | null;
  readonly moTa: string | null;
  readonly conCho: number;
  readonly nhanDangKy: boolean;
  readonly danhSach: readonly string[];
}

interface Open {
  readonly bat: boolean;
  readonly phienBanDieuKhoan?: string;
  readonly suKien?: readonly PublicEvent[];
}

/**
 * `/su-kien-dang-ky`: the public page of the events (D2-10a). Anyone with the link; closed unless the deployment turns
 * it on (`EDU_EVENT_PUBLIC_PAGE`). It shows the events the club chose to publish and, of who registered, only the
 * shortened names of those who agreed. The field `website` is a trap for bots.
 */
export default function EventRegistrationPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const [open, setOpen] = useState<Open>();
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState('');
  const [thamGia, setThamGia] = useState('');
  const [namSinh, setNamSinh] = useState('');
  const [hoTen, setHoTen] = useState('');
  const [soDienThoai, setSoDienThoai] = useState('');
  const [agree, setAgree] = useState(false);
  const [showName, setShowName] = useState(false);
  const [trap, setTrap] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let alive = true;
    api
      .request<{ data: Open }>({ path: 'suKien/congKhai', method: 'GET' })
      .then((body) => {
        if (alive) setOpen(body.data);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [api]);

  const events = open?.suKien ?? [];
  const joinable = events.filter((event) => event.nhanDangKy);
  const eventId = picked || String(joinable[0]?.id ?? '');
  const event = events.find((item) => String(item.id) === eventId);

  const submit = async (): Promise<void> => {
    if (busy || !agree || !eventId) return;
    setBusy(true);
    setError(undefined);
    try {
      await api.request({
        path: 'suKien/dangKyCongKhai',
        method: 'POST',
        json: {
          suKienId: Number(eventId),
          hoTen,
          soDienThoai,
          hoTenThamGia: thamGia,
          ...(namSinh ? { namSinh: Number(namSinh) } : {}),
          dongY: true,
          congKhaiTen: showName,
          phienBanDieuKhoan: open?.phienBanDieuKhoan,
          website: trap,
        },
      });
      setDone(true);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthPage
      description={t('edu.suKienCongKhai.description')}
      title={t('edu.suKienCongKhai.title')}
    >
      {failed ? (
        <p role='alert'>{t('edu.suKien.loadError')}</p>
      ) : !open ? null : !open.bat ? (
        <p role='status'>{t('edu.suKienCongKhai.closed')}</p>
      ) : done ? (
        <p role='status'>{t('edu.suKienCongKhai.done')}</p>
      ) : joinable.length === 0 || !event ? (
        <p role='status'>{t('edu.suKienCongKhai.none')}</p>
      ) : (
        <FeedbackForm
          className='flex flex-col gap-4'
          onSubmit={(submitted) => {
            submitted.preventDefault();
            void submit();
          }}
        >
          <SelectField
            id='skck-su-kien'
            label={t('edu.suKienCongKhai.event')}
            value={eventId}
            onChange={setPicked}
            options={joinable.map((item) => ({
              value: String(item.id),
              label: `${item.ten} (${formatDayVn(item.ngay)})`,
            }))}
            required
          />
          <div className='text-sm text-muted-foreground'>
            {event.gio ? <p>{event.gio}</p> : null}
            {event.diaDiem ? <p>{event.diaDiem}</p> : null}
            {event.moTa ? <p>{event.moTa}</p> : null}
            <p>
              {event.conCho > 0
                ? t('edu.suKienCongKhai.seatsLeft', { count: event.conCho })
                : t('edu.suKienCongKhai.full')}
            </p>
            {event.danhSach.length > 0 ? (
              <p>
                {t('edu.suKienCongKhai.registered')} {event.danhSach.join(', ')}
              </p>
            ) : null}
          </div>
          <TextField
            id='skck-tham-gia'
            label={t('edu.suKien.participant')}
            value={thamGia}
            onChange={setThamGia}
            required
          />
          <TextField
            id='skck-nam-sinh'
            label={t('edu.suKien.birthYear')}
            type='number'
            value={namSinh}
            onChange={setNamSinh}
          />
          <TextField
            id='skck-phu-huynh'
            label={t('edu.suKien.parent')}
            value={hoTen}
            onChange={setHoTen}
            required
          />
          <TextField
            id='skck-sdt'
            label={t('edu.suKien.phone')}
            type='tel'
            value={soDienThoai}
            onChange={setSoDienThoai}
            required
          />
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
              onChange={(changed) => setTrap(changed.target.value)}
            />
          </div>
          <label className='flex items-start gap-2 text-sm'>
            <Checkbox
              checked={agree}
              className='mt-1'
              onCheckedChange={(checked) => setAgree(checked === true)}
            />
            <span>
              {t('edu.suKien.consent')}{' '}
              <span className='text-muted-foreground'>
                ({t('edu.dangKy.phienBan')} {open.phienBanDieuKhoan})
              </span>
            </span>
          </label>
          <label className='flex items-start gap-2 text-sm'>
            <Checkbox
              checked={showName}
              className='mt-1'
              onCheckedChange={(checked) => setShowName(checked === true)}
            />
            <span>{t('edu.suKien.publicName')}</span>
          </label>
          {error ? <p role='alert'>{error}</p> : null}
          <Button disabled={busy || !agree} type='submit'>
            {t('edu.suKien.register')}
          </Button>
        </FeedbackForm>
      )}
    </AuthPage>
  );
}
