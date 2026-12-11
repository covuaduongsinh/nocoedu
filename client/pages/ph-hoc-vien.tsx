import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router';

import { Button } from '#components/ui/button';

import type { ParentChildPage } from '../../shared/edu-cong-phu-huynh.js';
import { AbsenceButton } from './edu/cong-phu-huynh/absence-button.js';
import { ParentConsents } from './edu/cong-phu-huynh/consent-block.js';
import { ParentRenewalRequest } from './edu/cong-phu-huynh/renewal-block.js';
import {
  PORTAL_MESSAGE_KEYS,
  portalRefusal,
  type PortalRefusal,
} from './edu/cong-phu-huynh/portal-refusal.js';
import { formatDayVn } from './edu/format.js';

type Loaded =
  | { readonly state: 'loading' }
  | { readonly state: PortalRefusal }
  | { readonly state: 'ready'; readonly data: ParentChildPage };

/** `eduLopLich.thu` of a calendar day: 2 = Monday … 7 = Saturday, 8 = Sunday. */
function weekdayNumber(date: string): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? 8 : day + 1;
}

const CALLED_OFF_KEYS = {
  hoan: 'edu.ph.schedule.postponed',
  huy: 'edu.ph.schedule.cancelled',
  nghi_le: 'edu.ph.schedule.holiday',
} as const;

function Block({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <section
      aria-label={title}
      className='flex flex-col gap-3 rounded-lg border bg-card p-4 text-card-foreground'
    >
      <h2 className='text-base font-semibold'>{title}</h2>
      {children}
    </section>
  );
}

function Count({
  label,
  value,
}: {
  readonly label: string;
  readonly value: number;
}): ReactElement {
  return (
    <div className='flex flex-col-reverse rounded-md bg-muted p-3'>
      <dt className='text-sm text-muted-foreground'>{label}</dt>
      <dd className='text-3xl font-semibold tabular-nums'>{value}</dd>
    </div>
  );
}

function Sessions({
  data: { soBuoi },
}: {
  readonly data: ParentChildPage;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <Block title={t('edu.ph.sessions.title')}>
      <dl className='grid grid-cols-2 gap-2'>
        <Count
          label={t('edu.ph.sessions.current')}
          value={Math.max(0, soBuoi.dangHoc)}
        />
        <Count label={t('edu.ph.sessions.waiting')} value={soBuoi.choCong} />
      </dl>
      {soBuoi.dangHoc < 0 ? (
        <p className='text-sm font-medium'>
          {t('edu.ph.sessions.over', { count: -soBuoi.dangHoc })}
        </p>
      ) : null}
      {soBuoi.ky ? (
        <p className='text-sm'>
          {t('edu.ph.sessions.term', {
            no: soBuoi.ky.kySo,
            used: soBuoi.ky.daHoc,
            total: soBuoi.ky.soBuoi,
            left: soBuoi.ky.conLai,
          })}
        </p>
      ) : null}
      {soBuoi.choCong > 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.ph.sessions.waitingHint')}
        </p>
      ) : null}
    </Block>
  );
}

function Recent({ data }: { readonly data: ParentChildPage }): ReactElement {
  const { t } = useTranslation();
  return (
    <Block title={t('edu.ph.recent.title')}>
      {data.buoiGanDay.length ? (
        <ul className='flex flex-col divide-y'>
          {data.buoiGanDay.map((row) => (
            <li
              key={`${row.ngay} ${row.gioBatDau}`}
              className='flex justify-between gap-3 py-2 text-sm'
            >
              <span className='tabular-nums'>
                {formatDayVn(row.ngay)} · {row.gioBatDau}
              </span>
              <span className='text-right font-medium'>
                {t(`edu.ph.status.${row.trangThai}`)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className='text-sm text-muted-foreground'>
          {t('edu.ph.recent.none')}
        </p>
      )}
    </Block>
  );
}

function Comments({ data }: { readonly data: ParentChildPage }): ReactElement {
  const { t } = useTranslation();
  /** `2026-05` a month, `2026-K3` the third periodic review, `2026-CN` the year. */
  const period = (key: string): string => {
    const [year = '', rest = ''] = key.split('-');
    if (rest === 'CN') return t('edu.ph.comments.year', { year });
    if (rest.startsWith('K'))
      return t('edu.ph.comments.review', { year, no: rest.slice(1) });
    return t('edu.ph.comments.month', { year, month: rest });
  };
  return (
    <Block title={t('edu.ph.comments.title')}>
      {data.nhanXetThang.length ? (
        <ul className='flex flex-col gap-3'>
          {data.nhanXetThang.map((comment) => (
            // One period may have a comment from each coach: the text tells them apart.
            <li
              key={`${comment.ky} ${comment.noiDung}`}
              className='flex flex-col gap-1'
            >
              <h3 className='text-sm font-medium'>{period(comment.ky)}</h3>
              <p className='text-sm break-words whitespace-pre-line'>
                {comment.noiDung}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className='text-sm text-muted-foreground'>
          {t('edu.ph.comments.none')}
        </p>
      )}
    </Block>
  );
}

function Schedule({
  data,
  onSent,
}: {
  readonly data: ParentChildPage;
  readonly onSent: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <Block title={t('edu.ph.schedule.title')}>
      {data.con.lichTuan.length ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.ph.schedule.weekly')}:{' '}
          {data.con.lichTuan
            .map(
              (slot) =>
                `${t(`edu.ph.day.${slot.thu}`)} ${slot.gioBatDau}–${slot.gioKetThuc}`,
            )
            .join(', ')}
        </p>
      ) : null}
      {data.lichSapToi.length ? (
        <ul className='flex flex-col divide-y'>
          {data.lichSapToi.map((lesson) => {
            const off = lesson.trangThai !== 'du_kien';
            return (
              <li
                key={`${lesson.ngay} ${lesson.gioBatDau}`}
                className='flex flex-wrap items-center justify-between gap-3 py-2 text-sm'
              >
                <span
                  className={`tabular-nums ${off ? 'text-muted-foreground line-through' : ''}`}
                >
                  {t(`edu.ph.day.${weekdayNumber(lesson.ngay)}`)}{' '}
                  {formatDayVn(lesson.ngay)} · {lesson.gioBatDau}–
                  {lesson.gioKetThuc}
                </span>
                {lesson.trangThai !== 'du_kien' ? (
                  <span className='text-right font-medium text-destructive'>
                    {t(CALLED_OFF_KEYS[lesson.trangThai])}
                  </span>
                ) : lesson.hocBu ? (
                  <span className='text-right font-medium'>
                    {t('edu.ph.schedule.makeUp')}
                  </span>
                ) : null}
                <AbsenceButton
                  hocVienId={data.con.id}
                  lesson={lesson}
                  onSent={onSent}
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className='text-sm text-muted-foreground'>
          {t('edu.ph.schedule.none')}
        </p>
      )}
    </Block>
  );
}

/**
 * `/ph/hoc-vien/:id`: one child in the parent portal (D4-03b): sessions, recent attendance, published comments and the
 * coming lessons, and the consents the parent gives (D4-07). No money (decision 26). The session cookie of `/ph` is the only key; the server checks the child
 * belongs to this family at every request. Nothing is kept in browser storage.
 */
export default function ParentChildPortalPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const { id = '' } = useParams();
  const hocVienId = /^[1-9]\d{0,8}$/u.test(id) ? Number(id) : null;
  const [version, setVersion] = useState(0);
  const request = `${id} ${version}`;
  const [answer, setAnswer] = useState<{ request: string; loaded: Loaded }>();

  useEffect(() => {
    if (hocVienId === null) return;
    let live = true;
    void api
      .request<{ data: ParentChildPage }>({
        path: 'congPhuHuynh/hocVien',
        method: 'POST',
        json: { hocVienId },
      })
      .then((body): Loaded => ({ state: 'ready', data: body.data }))
      .catch((error: unknown): Loaded => ({ state: portalRefusal(error) }))
      .then((loaded) => {
        if (live) setAnswer({ request, loaded });
      });
    return () => {
      live = false;
    };
  }, [api, hocVienId, request]);

  // An answer for another child (or an earlier try) is never shown.
  const loaded: Loaded =
    hocVienId === null
      ? { state: 'noChild' }
      : answer?.request === request
        ? answer.loaded
        : { state: 'loading' };

  if (loaded.state === 'off') return <Navigate to='/' replace />;

  return (
    <main className='min-h-svh bg-background text-foreground'>
      <div className='mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-6'>
        <Link to='/ph' className='text-sm font-medium underline'>
          {t('edu.ph.back')}
        </Link>
        {loaded.state === 'ready' ? (
          <>
            <header className='flex flex-col gap-1'>
              <h1 className='text-xl font-semibold break-words'>
                {loaded.data.con.ten}
              </h1>
              <p className='text-sm text-muted-foreground'>
                {loaded.data.con.lop
                  ? t('edu.ph.class', { name: loaded.data.con.lop })
                  : t('edu.ph.noClass')}
              </p>
            </header>
            <Sessions data={loaded.data} />
            <ParentRenewalRequest
              key={`giaHan-${loaded.data.con.id}`}
              hocVienId={loaded.data.con.id}
            />
            <Schedule
              data={loaded.data}
              onSent={() => setVersion((value) => value + 1)}
            />
            <Recent data={loaded.data} />
            <Comments data={loaded.data} />
            {/* Keyed by the child, so nothing ticked for one child is carried to another. */}
            <ParentConsents
              key={loaded.data.con.id}
              hocVienId={loaded.data.con.id}
            />
          </>
        ) : loaded.state === 'loading' ? (
          <p role='status' className='text-muted-foreground'>
            {t('edu.common.loading')}
          </p>
        ) : (
          <>
            <p role='alert'>{t(PORTAL_MESSAGE_KEYS[loaded.state])}</p>
            {loaded.state === 'failed' || loaded.state === 'limited' ? (
              <Button
                variant='outline'
                size='lg'
                onClick={() => setVersion((value) => value + 1)}
              >
                {t('edu.common.retry')}
              </Button>
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}
