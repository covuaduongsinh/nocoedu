import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';
import { Link, useSearchParams } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { StatusBadge } from '#components/status-badge';
import { Button, buttonVariants } from '#components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#components/ui/collapsible';

import { formatDayVn, formatTime } from '../format.js';
import { todayVn, useRequest } from '../kit.js';
import type { PayExplanation } from '../phieu-luong-cau.js';
import { PaySentence } from '../phieu-luong.js';
import { Forgotten, Upcoming, type ListedSession } from './lich.js';
import { SessionRegister, type TodaySession } from './register.js';

interface Day {
  readonly ngay: string;
  readonly buoi: readonly TodaySession[];
  readonly quen?: {
    readonly tong: number;
    readonly buoi: readonly ListedSession[];
  };
  readonly sapToi?: readonly ListedSession[];
}

interface MyWork {
  readonly truocKyLuong: boolean;
  readonly buoi?: readonly {
    readonly buoiHocId: number;
    readonly ngay: string;
    readonly gioBatDau: string;
    readonly lop: string;
    readonly vaiTro: string;
  }[];
  readonly rows: readonly {
    readonly soBuoiChinh: number;
    readonly soBuoiTroGiang: number;
    readonly chinhTayChinh: number;
    readonly chinhTayTroGiang: number;
    /** How the sessions add up (E-08). */
    readonly phepTinh?: PayExplanation;
  }[];
}

const isOff = (session: TodaySession): boolean =>
  session.trangThai === 'hoan' ||
  session.trangThai === 'huy' ||
  session.trangThai === 'nghi_le';

/** The work of this month (L5): sessions only, from `/chamCong/cuaToi`, which answers for the signed-in coach alone. */
function MonthWork({ month }: { readonly month: string }): ReactElement | null {
  const { t } = useTranslation();
  const { result } = useRequest<MyWork>('/chamCong/cuaToi', { thang: month });
  if (result.state !== 'ready') return null;
  // No coach profile: there is no work to count, so nothing is shown.
  const row = result.data.rows[0];
  if (!row) return null;
  return (
    <section
      aria-label={t('edu.homNayCuaToi.work.title')}
      className='rounded-xl border bg-card p-3'
    >
      <h2 className='text-sm font-semibold'>
        {t('edu.homNayCuaToi.work.title')}
      </h2>
      <dl className='mt-2 grid grid-cols-2 gap-2'>
        <div>
          <dt className='text-xs text-muted-foreground'>
            {t('edu.homNayCuaToi.work.main')}
          </dt>
          <dd className='text-2xl font-semibold tabular-nums'>
            {row.soBuoiChinh + row.chinhTayChinh}
          </dd>
        </div>
        <div>
          <dt className='text-xs text-muted-foreground'>
            {t('edu.homNayCuaToi.work.assistant')}
          </dt>
          <dd className='text-2xl font-semibold tabular-nums'>
            {row.soBuoiTroGiang + row.chinhTayTroGiang}
          </dd>
        </div>
      </dl>
      {/* Sessions only, no money: this screen never showed the coach an amount (E-08 keeps it so). */}
      <div className='mt-2'>
        <PaySentence line={row.phepTinh} withMoney={false} showFlag={false} />
      </div>
      {result.data.buoi?.length ? (
        <Collapsible className='mt-2 text-sm'>
          <CollapsibleTrigger className='min-h-[44px] cursor-pointer content-center text-left font-medium'>
            {t('edu.homNayCuaToi.work.lessons')}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className='divide-y'>
              {result.data.buoi.map((lesson) => (
                <li
                  key={`${lesson.buoiHocId}:${lesson.vaiTro}`}
                  className='py-1.5'
                >
                  {formatDayVn(lesson.ngay)} · {formatTime(lesson.gioBatDau)} ·{' '}
                  {lesson.lop}
                  {lesson.vaiTro === 'tro_giang'
                    ? ` · ${t('edu.homNayCuaToi.assistant')}`
                    : ''}
                </li>
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      ) : null}
      {result.data.truocKyLuong ? (
        <p className='mt-1 text-xs text-muted-foreground'>
          {t('edu.homNayCuaToi.work.reference')}
        </p>
      ) : null}
    </section>
  );
}

/**
 * "Hôm nay của tôi" (L7): the phone screen of a coach. The sessions they teach today, the register of the chosen one
 * with a single "save" for everything, the sessions they forgot to take and those of the next 14 days (V-08), and
 * their sessions of the month.
 */
export default function HomNayCuaToiPage(): ReactElement {
  const { t } = useTranslation();
  const today = todayVn();
  const { session: auth } = useAuthentication();
  const userId = String(auth?.user?.id ?? '');
  const [params, setParams] = useSearchParams();
  const { result, reload } = useRequest<Day>('/homNay/cuaToi', {});
  // Saved in this visit: the list is not read again, which would take the open register off the screen.
  const [saved, setSaved] = useState<ReadonlySet<number>>(() => new Set());
  const [workVersion, setWorkVersion] = useState(0);
  const { can: canRecord } = useCan({
    resource: { type: 'composite', id: 'edu.diemDanh' },
    action: 'record',
  });

  const sessions = result.state === 'ready' ? result.data.buoi : [];
  const open = sessions.filter((session) => !isOff(session));
  const asked = Number(params.get('buoi')) || 0;
  // A day with one lesson needs no tap to choose it.
  const selected =
    open.find((session) => session.id === asked) ??
    (!asked && open.length === 1 ? open[0] : undefined);

  return (
    <PageContainer className='mx-auto max-w-xl'>
      <PageHeader
        title={t('edu.homNayCuaToi.title')}
        description={formatDayVn(today)}
      />

      {result.state === 'loading' ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      ) : result.state === 'error' ? (
        <div role='alert' className='flex flex-col items-start gap-3'>
          <p className='text-sm text-destructive'>
            {t('edu.common.loadError')}
          </p>
          <Button variant='outline' onClick={reload}>
            {t('edu.common.retry')}
          </Button>
        </div>
      ) : sessions.length === 0 ? (
        <p className='rounded-xl border border-dashed p-4 text-sm text-muted-foreground'>
          {t('edu.homNayCuaToi.none')}
        </p>
      ) : (
        <ul
          aria-label={t('edu.homNayCuaToi.sessions')}
          className='flex flex-col gap-2'
        >
          {sessions.map((session) => {
            const done =
              session.trangThai === 'da_diem_danh' || saved.has(session.id);
            const off = isOff(session);
            const body = (
              <>
                <span className='flex min-w-0 flex-col'>
                  <span className='truncate font-semibold'>{session.lop}</span>
                  <span className='text-xs text-muted-foreground'>
                    {formatTime(session.gioBatDau)}
                    {session.gioKetThuc
                      ? ` - ${formatTime(session.gioKetThuc)}`
                      : ''}
                    {' · '}
                    {t('edu.homNayCuaToi.students', { count: session.siSo })}
                    {session.vaiTro === 'tro_giang'
                      ? ` · ${t('edu.homNayCuaToi.assistant')}`
                      : ''}
                  </span>
                </span>
                <StatusBadge
                  tone={off ? 'neutral' : done ? 'success' : 'warning'}
                >
                  {off
                    ? t(`edu.diemDanh.off.status.${session.trangThai}`)
                    : done
                      ? t('edu.diemDanh.take.marked')
                      : t('edu.diemDanh.take.notMarked')}
                </StatusBadge>
              </>
            );
            return (
              // ui-component-exception: Phone list of today's sessions where each row is a selection button that opens its register, not record browsing
              <li key={session.id}>
                {off ? (
                  // Postponed, cancelled or a holiday: shown so the coach knows, with no register to open.
                  <div className='flex min-h-14 items-center justify-between gap-2 rounded-xl border border-dashed p-3 opacity-70'>
                    {body}
                  </div>
                ) : (
                  <Button
                    type='button'
                    variant='outline'
                    aria-pressed={selected?.id === session.id}
                    onClick={() => setParams({ buoi: String(session.id) })}
                    className={`h-auto min-h-14 w-full justify-between gap-2 rounded-xl p-3 text-left font-normal whitespace-normal ${
                      selected?.id === session.id
                        ? 'border-primary bg-primary/10 hover:bg-primary/10 dark:bg-primary/10'
                        : 'bg-card hover:bg-card dark:bg-card'
                    }`}
                  >
                    {body}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {selected ? (
        <SessionRegister
          key={`${userId}:${selected.id}`}
          userId={userId}
          session={selected}
          today={today}
          canRecord={canRecord}
          onSaved={() => {
            setSaved((current) => new Set(current).add(selected.id));
            setWorkVersion((value) => value + 1);
          }}
        />
      ) : null}

      {result.state === 'ready' ? (
        <>
          <Forgotten
            total={result.data.quen?.tong ?? 0}
            sessions={result.data.quen?.buoi ?? []}
          />
          <Upcoming sessions={result.data.sapToi ?? []} />
        </>
      ) : null}

      <MonthWork key={workVersion} month={today.slice(0, 7)} />

      <Link
        to='/diem-danh'
        className={buttonVariants({
          variant: 'outline',
          className: 'min-h-[44px] w-full',
        })}
      >
        {t('edu.homNayCuaToi.fullPage')}
      </Link>
    </PageContainer>
  );
}
