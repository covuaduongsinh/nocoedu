import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';

import { SelectField } from '../form-parts.js';
import { formatDayVn } from '../format.js';
import { post, useErrorMessage, useRequest } from '../kit.js';

interface Gifts {
  readonly tong: number;
  readonly qua: readonly {
    readonly id: number;
    readonly ten: string;
    readonly diem: number;
    readonly soCon: number;
  }[];
  readonly daDoi: readonly {
    readonly id: number;
    readonly tenQua: string;
    readonly diem: number;
    readonly createdAt: string;
    readonly daHuy: boolean;
    readonly lyDoHuy: string | null;
  }[];
}

/** Giving a gift for points, and cancelling one given by mistake (V-26). For whoever edits the student. */
export function StudentGifts({
  studentId,
  onChanged,
}: {
  readonly studentId: number;
  readonly onChanged: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const { result, reload } = useRequest<Gifts>('/quaTang/cuaHocVien', {
    hocVienId: studentId,
  });
  const [gift, setGift] = useState('');
  const [cancelling, setCancelling] = useState<number>();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (result.state !== 'ready' || !result.data?.qua) return null;
  const { tong, qua, daDoi } = result.data;
  const chosen = qua.find((row) => String(row.id) === gift);

  const send = async (path: string, body: unknown): Promise<void> => {
    setBusy(true);
    setError(undefined);
    try {
      await post(api, path, body);
      setGift('');
      setReason('');
      setCancelling(undefined);
      reload();
      onChanged();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className='flex flex-col gap-2'>
      {qua.length > 0 ? (
        <div className='flex flex-wrap items-end gap-2'>
          <div className='min-w-48 flex-1'>
            <SelectField
              id='doi-qua'
              label={t('edu.quaTang.give')}
              value={gift}
              onChange={setGift}
              options={qua.map((row) => ({
                value: String(row.id),
                label: `${row.ten} · ${t('edu.quaTang.line', { points: row.diem, left: row.soCon })}`,
              }))}
            />
          </div>
          <Button
            disabled={busy || !chosen || chosen.diem > tong}
            onClick={() =>
              void send('/quaTang/doi', {
                hocVienId: studentId,
                quaId: Number(gift),
              })
            }
          >
            {t('edu.quaTang.giveButton')}
          </Button>
        </div>
      ) : null}
      {chosen && chosen.diem > tong ? (
        <p role='status' className='text-xs text-muted-foreground'>
          {t('edu.errors.EDU_POINTS_NOT_ENOUGH')}
        </p>
      ) : null}
      {daDoi.length > 0 ? (
        <ul className='flex flex-col gap-2'>
          {daDoi.map((row) => (
            // ui-component-exception: Short redeemed-gift history inside the student detail panel; each row has an inline cancel form, so it is not a standalone record list
            <li
              key={row.id}
              className='flex flex-col gap-2 rounded-lg border p-2 text-sm'
            >
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <span>
                  {row.tenQua}
                  <span className='ml-2 text-muted-foreground'>
                    {formatDayVn(row.createdAt.slice(0, 10))}
                    {row.daHuy
                      ? ` · ${t('edu.quaTang.cancelled')}: ${row.lyDoHuy ?? ''}`
                      : ''}
                  </span>
                </span>
                {row.daHuy || cancelling === row.id ? null : (
                  <Button
                    variant='outline'
                    size='sm'
                    disabled={busy}
                    onClick={() => {
                      setCancelling(row.id);
                      setReason('');
                    }}
                  >
                    {t('edu.quaTang.cancelGift')}
                  </Button>
                )}
              </div>
              {cancelling === row.id ? (
                <div className='flex flex-wrap gap-2'>
                  <Input
                    aria-label={t('edu.quaTang.cancelReason')}
                    placeholder={t('edu.quaTang.cancelReason')}
                    maxLength={255}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    className='min-w-48 flex-1'
                  />
                  <Button
                    size='sm'
                    disabled={busy || !reason.trim()}
                    onClick={() =>
                      void send('/quaTang/huy', {
                        id: row.id,
                        lyDo: reason.trim(),
                      })
                    }
                  >
                    {t('edu.quaTang.cancelGift')}
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {error ? (
        <p role='alert' className='text-sm text-destructive'>
          {error}
        </p>
      ) : null}
    </div>
  );
}
