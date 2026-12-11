import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { buttonVariants } from '#components/ui/button';

import { formatDayVn, formatTime } from '../format.js';

export interface ListedSession {
  readonly id: number;
  readonly lop: string;
  readonly ngay: string;
  readonly gioBatDau: string;
  readonly gioKetThuc: string;
  readonly vaiTro: string;
  readonly trangThai: string;
}

function When({ session }: { readonly session: ListedSession }): ReactElement {
  const { t } = useTranslation();
  return (
    <span className='flex min-w-0 flex-col'>
      <span className='truncate font-medium'>{session.lop}</span>
      <span className='text-xs text-muted-foreground'>
        {formatDayVn(session.ngay)} · {formatTime(session.gioBatDau)}
        {session.gioKetThuc ? ` - ${formatTime(session.gioKetThuc)}` : ''}
        {session.vaiTro === 'tro_giang'
          ? ` · ${t('edu.homNayCuaToi.assistant')}`
          : ''}
      </span>
    </span>
  );
}

/** The sessions the coach forgot to take (V-08): the oldest first, with the real total. */
export function Forgotten({
  total,
  sessions,
}: {
  readonly total: number;
  readonly sessions: readonly ListedSession[];
}): ReactElement | null {
  const { t } = useTranslation();
  if (total === 0) return null;
  return (
    <section
      aria-label={t('edu.homNayCuaToi.forgotten.title')}
      className='rounded-xl border border-amber-500/40 bg-card p-3'
    >
      <h2 className='text-sm font-semibold'>
        {t('edu.homNayCuaToi.forgotten.title')} ({total})
      </h2>
      <ul className='mt-2 divide-y'>
        {sessions.map((session) => (
          <li
            key={session.id}
            className='flex items-center justify-between gap-2 py-2 text-sm'
          >
            <When session={session} />
            <Link
              to={`/diem-danh?buoi=${session.id}`}
              className={buttonVariants({
                size: 'sm',
                className: 'min-h-[44px] shrink-0',
              })}
            >
              {t('edu.home.markNow')}
            </Link>
          </li>
        ))}
      </ul>
      {total > sessions.length ? (
        <p className='mt-1 text-xs text-muted-foreground'>
          {t('edu.homNayCuaToi.forgotten.more', {
            count: total - sessions.length,
          })}
        </p>
      ) : null}
    </section>
  );
}

/** The sessions of the next 14 days, folded away until asked for. */
export function Upcoming({
  sessions,
}: {
  readonly sessions: readonly ListedSession[];
}): ReactElement {
  const { t } = useTranslation();
  return (
    <details className='rounded-xl border bg-card p-3'>
      <summary className='min-h-[44px] cursor-pointer content-center text-sm font-semibold'>
        {t('edu.homNayCuaToi.upcoming.title', { count: sessions.length })}
      </summary>
      {sessions.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.homNayCuaToi.upcoming.none')}
        </p>
      ) : (
        <ul className='divide-y'>
          {sessions.map((session) => (
            <li
              key={session.id}
              className='flex items-center justify-between gap-2 py-2 text-sm'
            >
              <When session={session} />
              {['hoan', 'huy', 'nghi_le'].includes(session.trangThai) ? (
                <span className='shrink-0 text-xs text-muted-foreground'>
                  {t(`edu.diemDanh.off.status.${session.trangThai}`)}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
