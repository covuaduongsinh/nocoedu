import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';
import { Link } from 'react-router';

import { formatDayVn } from './format.js';
import { FormDialog, TextField } from './form-parts.js';
import { post, useRequest } from './kit.js';

interface SessionRef {
  readonly id: number;
  readonly lop: string;
  readonly ngay: string;
  readonly gioBatDau: string;
}

interface CoachRef {
  readonly userId: string;
  readonly ten: string;
  readonly soBuoi: number;
}

interface CloseCheck {
  readonly chuaHetThang: boolean;
  readonly chuaDiemDanh: readonly SessionRef[];
  readonly thieuHlv: readonly SessionRef[];
  readonly thieuHoSo: readonly CoachRef[];
  readonly thieuMucTroGiang: readonly CoachRef[];
  readonly khongAiDen: readonly SessionRef[];
  readonly mucBangKhong: readonly CoachRef[];
}

/** The least the server takes as a reason (`SKIP_REASON_MIN`). */
const REASON_MIN = 10;

/**
 * Closing a pay period (V-02): what stands in the way is listed with a link to where it is fixed, the button stays off
 * until nothing blocks, and a missing profile or assistant rate needs a written reason. The server checks it all again.
 */
export function CloseDialog(props: {
  readonly thang: string;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [reason, setReason] = useState('');
  const { result } = useRequest<CloseCheck>('/kyLuong/kiemTra', {
    thang: props.thang,
  });
  const check = result.state === 'ready' ? result.data : undefined;
  const blocked =
    !check ||
    check.chuaHetThang ||
    check.chuaDiemDanh.length > 0 ||
    check.thieuHlv.length > 0;
  const skips =
    check !== undefined &&
    check.thieuHoSo.length + check.thieuMucTroGiang.length > 0;
  const sessions = (title: string, list: readonly SessionRef[]) =>
    list.length > 0 ? (
      <div>
        <p className='font-medium'>
          {title} ({list.length})
        </p>
        <ul className='list-disc pl-5'>
          {list.map((row) => (
            // ui-component-exception: a short list of links to the sessions that block closing the period, navigation, not a record table
            <li key={row.id}>
              <Link
                className='underline'
                to={`/diem-danh?buoi=${String(row.id)}`}
              >
                {formatDayVn(row.ngay)} {row.gioBatDau} · {row.lop}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    ) : null;
  const coaches = (title: string, list: readonly CoachRef[]) =>
    list.length > 0 ? (
      <p>
        <span className='font-medium'>{title}:</span>{' '}
        {list
          .map((row) => `${row.ten || row.userId} (${row.soBuoi})`)
          .join(', ')}
      </p>
    ) : null;
  return (
    <FormDialog
      open
      title={t('edu.kyLuong.closeTitle', { month: props.thang })}
      description={t('edu.kyLuong.closeHint')}
      submitLabel={t('edu.kyLuong.close')}
      submitDisabled={blocked || (skips && reason.trim().length < REASON_MIN)}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/kyLuong/khoa', {
          thang: props.thang,
          ...(skips ? { lyDoBoQua: reason.trim() } : {}),
        });
        props.onSaved();
      }}
    >
      {check ? (
        <div className='flex max-h-72 flex-col gap-2 overflow-y-auto text-sm'>
          {check.chuaHetThang ? (
            <p className='text-destructive'>{t('edu.kyLuong.notEnded')}</p>
          ) : null}
          {sessions(t('edu.kyLuong.unmarked'), check.chuaDiemDanh)}
          {sessions(t('edu.kyLuong.noCoach'), check.thieuHlv)}
          {coaches(t('edu.kyLuong.noProfile'), check.thieuHoSo)}
          {coaches(t('edu.kyLuong.noAssistantRate'), check.thieuMucTroGiang)}
          {coaches(t('edu.kyLuong.zeroRate'), check.mucBangKhong)}
          {sessions(t('edu.kyLuong.nobodyCame'), check.khongAiDen)}
        </div>
      ) : (
        <p className='text-sm text-muted-foreground'>
          {result.state === 'error'
            ? t('edu.kyLuong.checkFailed')
            : t('edu.kyLuong.checking')}
        </p>
      )}
      {skips && !blocked ? (
        <TextField
          id='ky-luong-ly-do-bo-qua'
          label={t('edu.kyLuong.skipReason')}
          value={reason}
          required
          onChange={setReason}
        />
      ) : null}
    </FormDialog>
  );
}
