import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';

import { formatDayVn } from '../format.js';
import { post, todayVn, useErrorMessage, useRequest } from '../kit.js';
import { StudentGifts } from './doi-qua.js';

interface PointRow {
  readonly id: number;
  readonly diem: number;
  readonly loai: string;
  readonly lyDo: string | null;
  readonly ghiChu: string | null;
  readonly ngayBuoiHoc: string | null;
  readonly createdAt: string;
  readonly daDao: boolean;
  readonly coTheDao: boolean;
}

interface Points {
  readonly tuNgay: string | null;
  readonly tong: number;
  readonly dong: readonly PointRow[];
}

/**
 * The reward points of a student (V-26). Shows nothing for a branch that never turned them on. Whoever edits the
 * student adds the points of an event and takes back a mistake; the server checks the same.
 */
export function RewardPoints({
  studentId,
}: {
  readonly studentId: number;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.hocVien' },
    action: 'manage',
  });
  const { result, reload } = useRequest<Points>('/diemThuong/xem', {
    hocVienId: studentId,
  });
  const [event, setEvent] = useState('');
  const [reversing, setReversing] = useState<number>();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (result.state !== 'ready' || !result.data?.dong) return null;
  const { tuNgay, tong, dong } = result.data;
  if (!tuNgay && dong.length === 0) return null;
  const title = t('edu.diemThuong.title');
  const on = tuNgay !== null && tuNgay <= todayVn();

  const send = async (path: string, body: unknown): Promise<void> => {
    setBusy(true);
    setError(undefined);
    try {
      await post(api, path, body);
      setEvent('');
      setReason('');
      setReversing(undefined);
      reload();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={title} className='flex flex-col gap-3'>
      <h3 className='text-base font-semibold'>{title}</h3>
      <p className='text-sm'>{t('edu.diemThuong.total', { count: tong })}</p>
      {dong.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.diemThuong.empty')}
        </p>
      ) : (
        <ul className='flex max-h-80 flex-col gap-2 overflow-y-auto'>
          {dong.map((row) => (
            // ui-component-exception: a point-ledger line with an inline reverse form inside the student file tab, expanded in place rather than as a table row
            <li
              key={row.id}
              className='flex flex-col gap-2 rounded-lg border p-2 text-sm'
            >
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <span>
                  <strong className='mr-2 tabular-nums'>
                    {row.diem > 0 ? `+${row.diem}` : row.diem}
                  </strong>
                  {t(`edu.diemThuong.kind.${row.loai}`)}
                  {row.lyDo
                    ? ` · ${t(`edu.diemThuong.reason.${row.lyDo}`)}`
                    : ''}
                  {(row.loai === 'doi_qua' ? row.diem > 0 : row.diem < 0)
                    ? ` · ${t('edu.diemThuong.reversal')}`
                    : ''}
                  {row.ghiChu ? ` · ${row.ghiChu}` : ''}
                  <span className='ml-2 text-muted-foreground'>
                    {formatDayVn(row.ngayBuoiHoc ?? row.createdAt.slice(0, 10))}
                  </span>
                </span>
                {can && row.coTheDao && reversing !== row.id ? (
                  <Button
                    variant='outline'
                    size='sm'
                    disabled={busy}
                    onClick={() => {
                      setReversing(row.id);
                      setReason('');
                    }}
                  >
                    {t('edu.diemThuong.reverse')}
                  </Button>
                ) : null}
              </div>
              {reversing === row.id ? (
                <div className='flex flex-wrap gap-2'>
                  <Input
                    aria-label={t('edu.diemThuong.reverseReason')}
                    placeholder={t('edu.diemThuong.reverseReason')}
                    maxLength={255}
                    value={reason}
                    onChange={(change) => setReason(change.target.value)}
                    className='min-w-48 flex-1'
                  />
                  <Button
                    size='sm'
                    disabled={busy || !reason.trim()}
                    onClick={() =>
                      void send('/diemThuong/dao', {
                        id: row.id,
                        ghiChu: reason.trim(),
                      })
                    }
                  >
                    {t('edu.diemThuong.reverse')}
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {can ? <StudentGifts studentId={studentId} onChanged={reload} /> : null}
      {can && on ? (
        <div className='flex flex-wrap gap-2'>
          <Input
            aria-label={t('edu.diemThuong.eventName')}
            placeholder={t('edu.diemThuong.eventName')}
            maxLength={255}
            value={event}
            onChange={(change) => setEvent(change.target.value)}
            className='min-w-48 flex-1'
          />
          <Button
            disabled={busy || !event.trim()}
            onClick={() =>
              void send('/diemThuong/suKien', {
                hocVienId: studentId,
                ghiChu: event.trim(),
              })
            }
          >
            {t('edu.diemThuong.eventAdd')}
          </Button>
        </div>
      ) : null}
      {error ? (
        <p role='alert' className='text-sm text-destructive'>
          {error}
        </p>
      ) : null}
    </section>
  );
}
