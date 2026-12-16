import { useTranslation } from '@nocobase/i18n/client';
import { History } from 'lucide-react';
import { useState, type ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';

import {
  TIMELINE_KINDS,
  type TimelineKind,
} from '../../../shared/edu-dong-thoi-gian.js';
import { text, useRequest } from './kit.js';

const PAGE_SIZE = 20;

interface Event {
  readonly khoa: string;
  readonly loai: TimelineKind;
  readonly ngay: string;
  readonly gio: string | null;
  readonly chiTiet: Readonly<Record<string, string | number | null>>;
}

interface Answer {
  readonly tong: number;
  readonly dem: Readonly<Record<TimelineKind, number>>;
  readonly rows: readonly Event[];
}

/**
 * "Dòng thời gian" on the card of an admissions contact (G2, M14): the care log, the trial lessons, the tasks and the
 * changes of status of one contact on one screen, with a filter by kind. The quick log stays on its own button.
 */
export function ContactTimelineButton(props: {
  readonly lienHeId: number;
  readonly name: string;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size='sm'
        variant='ghost'
        className='h-6 gap-1 px-1.5 text-xs'
        onClick={() => setOpen(true)}
      >
        <History className='size-3' aria-hidden />
        {t('edu.dongThoiGian.open')}
      </Button>
      {open ? (
        <Dialog
          open
          onOpenChange={(next) => (next ? undefined : setOpen(false))}
        >
          <DialogContent className='max-h-[85vh] overflow-y-auto sm:max-w-xl'>
            <DialogHeader>
              <DialogTitle>
                {t('edu.dongThoiGian.title', { name: props.name })}
              </DialogTitle>
              <DialogDescription>
                {t('edu.dongThoiGian.hint')}
              </DialogDescription>
            </DialogHeader>
            <Timeline lienHeId={props.lienHeId} />
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

function Timeline({ lienHeId }: { readonly lienHeId: number }): ReactElement {
  const { t } = useTranslation();
  const [kind, setKind] = useState<TimelineKind | ''>('');
  const [page, setPage] = useState(1);
  const { result } = useRequest<Answer>('/lienHe/dongThoiGian', {
    lienHeId,
    trang: page,
    limit: PAGE_SIZE,
    ...(kind ? { loai: kind } : {}),
  });
  const pick = (next: TimelineKind | ''): void => {
    setKind(next);
    setPage(1);
  };
  return (
    <div className='flex flex-col gap-3'>
      <div
        role='tablist'
        aria-label={t('edu.dongThoiGian.filter')}
        className='flex flex-wrap gap-1.5'
      >
        {(['', ...TIMELINE_KINDS] as const).map((key) => (
          <Button
            key={key || 'all'}
            role='tab'
            size='sm'
            aria-selected={kind === key}
            variant={kind === key ? 'default' : 'outline'}
            onClick={() => pick(key)}
          >
            {key === ''
              ? t('edu.dongThoiGian.loai.tat_ca')
              : t(`edu.dongThoiGian.loai.${key}`)}
            {result.state === 'ready' && key !== ''
              ? ` (${result.data.dem[key]})`
              : ''}
          </Button>
        ))}
      </div>
      {result.state === 'loading' ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      ) : result.state === 'error' ? (
        <p role='alert' className='text-sm text-destructive'>
          {t('edu.common.loadError')}
        </p>
      ) : result.data.rows.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.dongThoiGian.empty')}
        </p>
      ) : (
        <>
          <ul className='flex flex-col gap-2' data-testid='dong-thoi-gian'>
            {result.data.rows.map((event) => (
              <EventRow key={event.khoa} event={event} />
            ))}
          </ul>
          {result.data.tong > page * PAGE_SIZE ? (
            <Button
              type='button'
              variant='ghost'
              size='sm'
              onClick={() => setPage(page + 1)}
            >
              {t('edu.chamSoc.more')}
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}

function EventRow({ event }: { readonly event: Event }): ReactElement {
  const { t } = useTranslation();
  const d = event.chiTiet;
  return (
    <li className='rounded-md border bg-card p-2.5 text-sm'>
      <div className='flex flex-wrap items-center gap-1.5'>
        <span className='font-medium'>
          {event.ngay}
          {event.gio ? ` ${event.gio}` : ''}
        </span>
        <StatusBadge tone='info'>
          {t(`edu.dongThoiGian.loai.${event.loai}`)}
        </StatusBadge>
        {event.loai === 'cham_soc' ? (
          <>
            <StatusBadge>{t(`edu.chamSoc.kenh.${text(d.kenh)}`)}</StatusBadge>
            <StatusBadge>
              {t(`edu.chamSoc.ketQua.${text(d.ketQua)}`)}
            </StatusBadge>
          </>
        ) : null}
        {event.loai === 'hoc_thu' ? (
          <StatusBadge>
            {t(`edu.dongThoiGian.hocThu.${text(d.trangThai)}`)}
          </StatusBadge>
        ) : null}
        {event.loai === 'viec' ? (
          <StatusBadge>
            {t(`edu.dongThoiGian.viec.${text(d.trangThai)}`)}
          </StatusBadge>
        ) : null}
      </div>
      {event.loai === 'trang_thai' ? (
        <p className='mt-1'>
          {d.tu
            ? t('edu.dongThoiGian.doi', {
                from: t(`edu.status.${text(d.tu)}`),
                to: t(`edu.status.${text(d.den)}`),
              })
            : t('edu.dongThoiGian.doiDen', {
                to: t(`edu.status.${text(d.den)}`),
              })}
          {d.lyDo ? ` · ${t(`edu.hocThu.lyDo.${text(d.lyDo)}`)}` : ''}
          {d.nguoi ? ` · ${text(d.nguoi)}` : ''}
        </p>
      ) : null}
      {event.loai === 'hoc_thu' && d.ketQua ? (
        <p className='mt-1 text-muted-foreground'>
          {t(`edu.hocThu.ketQua.${text(d.ketQua)}`)}
        </p>
      ) : null}
      {event.loai === 'cham_soc' ? (
        <>
          {d.noiDung ? (
            <p className='mt-1 whitespace-pre-wrap text-muted-foreground'>
              {text(d.noiDung)}
            </p>
          ) : null}
          {d.henLai ? (
            <p className='mt-1 text-xs text-(--status-warning)'>
              {t('edu.chamSoc.henLai')}: {text(d.henLai)}
            </p>
          ) : null}
          {d.nguoi ? (
            <p className='mt-1 text-xs text-muted-foreground'>
              {text(d.nguoi)}
            </p>
          ) : null}
        </>
      ) : null}
      {event.loai === 'viec' ? (
        <p className='mt-1 whitespace-pre-wrap break-words text-muted-foreground'>
          {text(d.noiDung)}
          {d.hanXuLy ? ` · ${t('edu.viec.han', { day: text(d.hanXuLy) })}` : ''}
        </p>
      ) : null}
    </li>
  );
}
