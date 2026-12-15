import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { buildFilter, buildSort } from '@nocobase/repository-input';
import { CheckCircle2, Clock, Phone, Plus } from 'lucide-react';
import { useEffect, useState, type ReactElement } from 'react';
import { Link, useNavigate } from 'react-router';

import { PageContainer } from '#components/page-container';
import { RecordLink } from '#components/record-link';
import { StatusBadge } from '#components/status-badge';
import { Button, buttonVariants } from '#components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#components/ui/card';

import {
  InitialsAvatar,
  LevelBadge,
  SessionBalanceBadge,
} from './edu-ui-parts.js';
import { LIEN_HE_OPEN_STATUSES } from '../../../shared/edu-lien-he-status.js';
import { TodayPanel } from './today-panel.js';
import { CareCountCard } from './cham-soc-the.js';
import { BirthdayCard } from './sinh-nhat-the.js';
import { CashCountCard } from './dem-quy-the.js';
import { MyTasksCard } from './viec-the.js';
import { WaitingMakeUpCard } from './cho-bu-the.js';
import { LEVEL_KEYS, text, todayVn, useRequest, type Row } from './kit.js';

interface SessionView {
  id: number;
  lopId?: number;
  lop: string;
  ngay: string;
  gioBatDau: string;
  gioKetThuc: string;
  daDiemDanh: boolean;
}
interface Summary {
  homNay: SessionView[];
  chuaDiemDanh: SessionView[];
  tongChuaDiemDanh?: number;
}
interface LowBalanceAnswer {
  nguong: number;
  tong: number;
  hocVien: LowStudent[];
}

interface LowStudent {
  id: number;
  ma: string;
  hoTen: string;
  soBuoiConLai: number;
}

/**
 * Modern Executive Dashboard for chess academy management.
 * Provides real-time operational visibility, quick actions, today's schedule,
 * attendance alerts, and tuition collection reminders.
 */
export default function EduHome(): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const summary = useRequest<Summary>('/trangChu/tomTat', {});
  // The same list and threshold as the "Cần thu" tab of the tuition page and the counters of the audit page.
  const low = useRequest<LowBalanceAnswer>('/soDu/canhBao', { limit: 10 });
  const nothing =
    summary.result.state === 'error' && low.result.state === 'error';

  const unmarkedSessions =
    summary.result.state === 'ready' ? summary.result.data.chuaDiemDanh : [];
  // The list is cut at 50; the count is of all of them.
  const unmarkedTotal =
    summary.result.state === 'ready'
      ? (summary.result.data.tongChuaDiemDanh ?? unmarkedSessions.length)
      : 0;
  const lowStudents =
    low.result.state === 'ready' ? low.result.data.hocVien : [];
  const lowTotal = low.result.state === 'ready' ? low.result.data.tong : 0;

  return (
    <PageContainer className='mx-auto max-w-6xl space-y-6'>
      {/* Top Banner & Quick Actions */}
      <div className='flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between'>
        <div>
          <h1 className='text-2xl font-bold tracking-tight text-foreground sm:text-3xl'>
            {t('edu.home.title')}
          </h1>
          <p className='mt-1 text-sm text-muted-foreground'>
            {t('edu.home.intro')}
          </p>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <Button
            size='sm'
            onClick={() => void navigate('/hoc-vien?action=create')}
            className='gap-1.5'
          >
            <Plus className='h-4 w-4' />
            <span>{t('edu.hocVien.new')}</span>
          </Button>
          <Button
            size='sm'
            variant='outline'
            onClick={() => void navigate('/hoc-phi')}
            className='gap-1.5'
          >
            <Plus className='h-4 w-4' />
            <span>{t('edu.hocPhi.sell')}</span>
          </Button>
          <Button
            size='sm'
            variant='outline'
            onClick={() => void navigate('/tuyen-sinh')}
            className='gap-1.5'
          >
            <span>{t('edu.nav.tuyenSinh')}</span>
          </Button>
        </div>
      </div>

      {nothing ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.home.noAccess')}
        </p>
      ) : (
        <>
          <TodayPanel />

          {/* Main 2-column Operational Grid */}
          <div className='grid gap-6 lg:grid-cols-12'>
            {/* Left Column (8 cols): Class Sessions & Attendance */}
            <div className='space-y-6 lg:col-span-8'>
              {/* Unmarked Sessions Requiring Attention */}
              {summary.result.state === 'ready' &&
              unmarkedSessions.length > 0 ? (
                <Card className='border-(--status-warning) shadow-xs'>
                  <CardHeader className='pb-3'>
                    <div className='flex items-center justify-between'>
                      <div>
                        <CardTitle className='text-base font-semibold text-(--status-warning) sm:text-lg'>
                          {t('edu.home.unmarked')}
                        </CardTitle>
                        <CardDescription>
                          {t('edu.home.unmarkedHint')}
                        </CardDescription>
                      </div>
                      <StatusBadge tone='warning'>
                        {t('edu.home.unmarkedCount', { count: unmarkedTotal })}
                      </StatusBadge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <SessionList
                      sessions={unmarkedSessions}
                      empty={t('edu.home.unmarkedEmpty')}
                      showDate
                    />
                  </CardContent>
                </Card>
              ) : null}

              {/* Postponed sessions still waiting for a make-up (E-03) */}
              <WaitingMakeUpCard />

              {/* Students Running Low on Sessions */}
              {low.result.state === 'ready' ? (
                <Card className='shadow-xs'>
                  <CardHeader className='pb-3'>
                    <div className='flex items-center justify-between'>
                      <div>
                        <CardTitle className='text-base font-semibold sm:text-lg'>
                          {t('edu.home.low')}
                        </CardTitle>
                        <CardDescription>
                          {t('edu.home.lowHint')}
                        </CardDescription>
                      </div>
                      <Link
                        to='/hoc-phi?tab=can-thu'
                        className='text-xs font-medium text-primary hover:underline'
                      >
                        {t('edu.home.lowAll', { count: lowTotal })}
                      </Link>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {lowStudents.length === 0 ? (
                      <div className='flex items-center gap-2 py-4 text-sm text-muted-foreground'>
                        <CheckCircle2 className='h-4 w-4 text-(--status-success)' />
                        <span>{t('edu.home.lowEmpty')}</span>
                      </div>
                    ) : (
                      <div className='divide-y'>
                        {lowStudents.map((student) => (
                          // ui-component-exception: compact dashboard list of the few students running low, each a record link with an action, not a table
                          <div
                            key={student.id}
                            className='flex items-center justify-between gap-3 py-2.5 text-sm'
                          >
                            <div className='flex items-center gap-2.5'>
                              <InitialsAvatar name={student.hoTen} size='sm' />
                              <div>
                                <RecordLink to={`/hoc-vien/${student.id}`}>
                                  {student.hoTen}
                                </RecordLink>
                                <span className='ml-2 text-xs text-muted-foreground'>
                                  ({student.ma})
                                </span>
                              </div>
                            </div>
                            <div className='flex items-center gap-2'>
                              <SessionBalanceBadge
                                balance={student.soBuoiConLai}
                                size='sm'
                              />
                              <Link
                                to={`/hoc-phi?search=${encodeURIComponent(student.ma)}`}
                                className='inline-flex items-center rounded-md border px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-muted'
                              >
                                {t('edu.nav.hocPhi')}
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ) : null}
            </div>

            {/* Right Column (4 cols): Follow-ups & Level Distribution */}
            <div className='space-y-6 lg:col-span-4'>
              {/* Admissions CRM Call-Backs */}
              <MyTasksCard />
              <CashCountCard />
              <CareCountCard />
              <BirthdayCard />
              <CallBacks />

              {/* Chess Levels Overview Card */}
              <Card className='shadow-xs'>
                <CardHeader className='pb-3'>
                  <CardTitle className='text-base font-semibold sm:text-lg'>
                    Hệ Thống Cấp Độ Cờ Vua
                  </CardTitle>
                  <CardDescription>
                    Lộ trình đào tạo chuẩn theo chuẩn cờ vua
                  </CardDescription>
                </CardHeader>
                <CardContent className='space-y-2.5'>
                  {LEVEL_KEYS.map((key) => (
                    <div
                      key={key}
                      className='flex items-center justify-between rounded-lg border p-2 text-xs transition-colors hover:bg-muted/50'
                    >
                      <LevelBadge levelKey={key} size='sm' />
                      <span className='font-mono text-muted-foreground'>
                        Cấp {LEVEL_KEYS.indexOf(key) + 1}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* Quick Operation Links */}
              <Card className='shadow-xs'>
                <CardHeader className='pb-3'>
                  <CardTitle className='text-base font-semibold sm:text-lg'>
                    Lối Tắt Vận Hành
                  </CardTitle>
                </CardHeader>
                <CardContent className='grid gap-2'>
                  <Link
                    to='/bao-cao'
                    className='flex items-center justify-between rounded-lg border p-2.5 text-sm font-medium transition-colors hover:bg-muted'
                  >
                    <span>📊 Báo cáo vận hành</span>
                    <span className='text-muted-foreground'>→</span>
                  </Link>
                  <Link
                    to='/giao-vien'
                    className='flex items-center justify-between rounded-lg border p-2.5 text-sm font-medium transition-colors hover:bg-muted'
                  >
                    <span>👨‍🏫 Hồ sơ giáo viên</span>
                    <span className='text-muted-foreground'>→</span>
                  </Link>
                  <Link
                    to='/phat-sach'
                    className='flex items-center justify-between rounded-lg border p-2.5 text-sm font-medium transition-colors hover:bg-muted'
                  >
                    <span>📚 Quản lý giáo trình</span>
                    <span className='text-muted-foreground'>→</span>
                  </Link>
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}
    </PageContainer>
  );
}

/**
 * Families to call back (admissions CRM): contacts still open whose reminder day has come.
 */
const DUE_PAGE_SIZE = 100;
/** Pages of reminders read at most (2,000 contacts). */
const DUE_PAGES = 20;

function CallBacks(): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.tuyenSinh' },
    action: 'view',
  });
  const [due, setDue] = useState<Row[]>();

  useEffect(() => {
    if (!can) return;
    let live = true;
    const today = todayVn();
    // `ngayNhac` is a text column with no range operator, so the server narrows to open contacts that have a reminder
    // day and sorts by it; pages are read until one passes today, so a long list is never cut at the first 100 rows.
    void (async () => {
      const found: Row[] = [];
      for (let page = 0; page < DUE_PAGES; page += 1) {
        const batch = (await api.repository('lienHe').findMany({
          filter: buildFilter((f) =>
            f.and([
              f.or(
                LIEN_HE_OPEN_STATUSES.map((status) =>
                  f.string('trangThai').eq(status),
                ),
              ),
              f.string('ngayNhac').notEmpty(),
            ]),
          ),
          sort: buildSort((sort) => sort.field('ngayNhac').asc()),
          limit: DUE_PAGE_SIZE,
          offset: page * DUE_PAGE_SIZE,
        })) as unknown as Row[];
        found.push(...batch.filter((row) => text(row.ngayNhac) <= today));
        const passedToday = batch.some((row) => text(row.ngayNhac) > today);
        if (batch.length < DUE_PAGE_SIZE || passedToday) break;
      }
      return found;
    })()
      .then((rows) => {
        if (live) setDue(rows);
      })
      .catch(() => {
        if (live) setDue(undefined);
      });
    return () => {
      live = false;
    };
  }, [api, can]);

  if (!can || due === undefined) return null;

  return (
    <Card className='shadow-xs'>
      <CardHeader className='pb-3'>
        <div className='flex items-center justify-between'>
          <CardTitle className='text-base font-semibold sm:text-lg'>
            {t('edu.home.callBack')}
          </CardTitle>
          <StatusBadge>{due.length} liên hệ</StatusBadge>
        </div>
        <CardDescription>{t('edu.home.callBackHint')}</CardDescription>
      </CardHeader>
      <CardContent className='space-y-3'>
        {due.length === 0 ? (
          <div className='flex items-center gap-2 py-3 text-sm text-muted-foreground'>
            <CheckCircle2 className='h-4 w-4 text-(--status-success)' />
            <span>{t('edu.home.callBackEmpty')}</span>
          </div>
        ) : (
          <div className='divide-y'>
            {due.map((row) => (
              // ui-component-exception: compact dashboard list of the few contacts to call back, not a table
              <div
                key={row.id}
                className='flex items-center justify-between gap-3 py-2 text-sm'
              >
                <div className='space-y-0.5'>
                  <div className='font-medium text-foreground'>
                    {text(row.hoTen)}
                  </div>
                  <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
                    <Phone className='h-3 w-3' />
                    <span>{text(row.soDienThoai)}</span>
                  </div>
                </div>
                <StatusBadge tone='warning'>{text(row.ngayNhac)}</StatusBadge>
              </div>
            ))}
          </div>
        )}
        <Link
          className='inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline'
          to='/tuyen-sinh'
        >
          {t('edu.home.callBackOpen')} →
        </Link>
      </CardContent>
    </Card>
  );
}

function SessionList(props: {
  readonly sessions: readonly SessionView[];
  readonly empty: string;
  readonly showDate?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  if (props.sessions.length === 0) {
    return (
      <div className='flex items-center gap-2 py-4 text-sm text-muted-foreground'>
        <CheckCircle2 className='h-4 w-4 text-(--status-success)' />
        <span>{props.empty}</span>
      </div>
    );
  }

  return (
    <div className='divide-y'>
      {props.sessions.map((session) => (
        // ui-component-exception: compact dashboard list of the sessions to attend to, each a link with an action, not a table
        <div
          key={session.id}
          className='flex items-center justify-between gap-3 py-3 text-sm'
        >
          <div className='space-y-1'>
            <div>
              {session.lopId ? (
                <RecordLink to={`/lop/${session.lopId}`}>
                  {session.lop}
                </RecordLink>
              ) : (
                <span className='font-medium text-foreground'>
                  {session.lop}
                </span>
              )}
            </div>
            <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
              <Clock className='h-3.5 w-3.5' />
              <span>
                {props.showDate ? `${session.ngay} · ` : ''}
                {session.gioBatDau} – {session.gioKetThuc}
              </span>
            </div>
          </div>
          <div>
            {session.daDiemDanh ? (
              <StatusBadge tone='success'>
                ✓ {t('edu.diemDanh.done')}
              </StatusBadge>
            ) : (
              <Link
                to={`/diem-danh?buoi=${session.id}`}
                className={buttonVariants({
                  size: 'sm',
                  variant: 'default',
                  className: 'h-8 text-xs',
                })}
              >
                {t('edu.home.markNow')}
              </Link>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
