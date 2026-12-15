import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  AlertCircle,
  CalendarCheck,
  CheckCircle2,
  Circle,
  UserX,
  Snowflake,
  Wallet,
} from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { Link, useNavigate } from 'react-router';

import { RecordLink } from '#components/record-link';
import { StatusBadge } from '#components/status-badge';
import { buttonVariants } from '#components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '#components/ui/card';

import { MetricCard } from './edu-ui-parts.js';
import { FilterSelect } from './filter-select.js';
import { formatTime } from './format.js';
import { useRequest } from './kit.js';

type Status = 'du_kien' | 'da_diem_danh' | 'hoan' | 'huy' | 'nghi_le';
const STEPS = ['lop', 'lich', 'hlv', 'hocVien', 'buoiHoc'] as const;
const STEP_LINKS: Record<(typeof STEPS)[number], string> = {
  lop: '/lop',
  lich: '/lop',
  hlv: '/lop',
  hocVien: '/hoc-vien',
  buoiHoc: '/diem-danh',
};

interface Today {
  ngay: string;
  coSo: { id: number; ten: string }[];
  lich: {
    id: number;
    lopId: number;
    lop: string;
    gioBatDau: string;
    gioKetThuc: string;
    siSo: number;
    trangThai: Status;
    lyDo: string | null;
  }[];
  diemDanh: { daDiemDanh: number; tong: number };
  sapHet: { tong: number; conIt: number; vuotGoi: number; nguong: number };
  nghiNhieu: {
    tong: number;
    hocVien: { id: number; hoTen: string; soBuoiVang: number }[];
  };
  canThu: { tong: number; chuaBao: number } | null;
  duLieuThieu?: { tong: number } | null;
  deNghiThu?: { tong: number; quaHan: number } | null;
  baoLuu?: { dangBaoLuu: number; sapHetHan: number; quaHan: number } | null;
  goi40?: { sapDenHan: number; quaHan: number } | null;
  phieuChoVaoQuy?: number | null;
  thietLap: {
    coSoId: number;
    ten: string;
    buoc: Record<(typeof STEPS)[number], boolean>;
  }[];
}

/** The top of the home page: what needs doing today, in the branches this person works in. */
export function TodayPanel(): ReactElement | null {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [branch, setBranch] = useState('');
  const [showAbsent, setShowAbsent] = useState(false);
  const { result } = useRequest<Today>(
    '/trangChu/homNay',
    branch ? { coSoId: Number(branch) } : {},
  );
  const { can: canSeeHolidays } = useCan({
    resource: { type: 'composite', id: 'edu.buoiHoc' },
    action: 'view',
  });

  if (result.state === 'loading')
    return (
      <p role='status' className='text-sm text-muted-foreground'>
        {t('edu.common.loading')}
      </p>
    );
  if (result.state === 'error') return null;
  const data = result.data;
  const toCollect = '/hoc-phi?tab=can-thu';

  return (
    <div className='space-y-4'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <h2 className='text-lg font-semibold'>
          {t('edu.homNay.title', { date: data.ngay })}
        </h2>
        <div className='flex items-center gap-3'>
          {data.coSo.length > 1 ? (
            <FilterSelect
              label={t('edu.homNay.branch')}
              value={branch}
              onChange={setBranch}
              allLabel={t('edu.homNay.allBranches')}
              options={data.coSo.map((item) => ({
                value: String(item.id),
                label: item.ten,
              }))}
            />
          ) : null}
          {canSeeHolidays ? (
            <Link
              to='/lich-nghi'
              className='text-sm font-medium text-primary hover:underline'
            >
              {t('edu.homNay.holidays')}
            </Link>
          ) : null}
        </div>
      </div>

      <div className='grid grid-cols-2 gap-3 lg:grid-cols-4'>
        <MetricCard
          title={t('edu.homNay.marked')}
          value={`${data.diemDanh.daDiemDanh}/${data.diemDanh.tong}`}
          icon={CalendarCheck}
          tone='success'
          onClick={() => void navigate('/diem-danh')}
        />
        <MetricCard
          title={t('edu.homNay.low')}
          value={data.sapHet.tong}
          subtitle={t('edu.homNay.lowSplit', {
            low: data.sapHet.conIt,
            threshold: data.sapHet.nguong,
            over: data.sapHet.vuotGoi,
          })}
          icon={AlertCircle}
          tone={data.sapHet.tong > 0 ? 'warning' : 'neutral'}
          onClick={() => void navigate(toCollect)}
        />
        {data.canThu ? (
          <MetricCard
            title={t('edu.homNay.collect')}
            value={data.canThu.tong}
            subtitle={t('edu.homNay.notTold', { count: data.canThu.chuaBao })}
            icon={Wallet}
            tone='info'
            onClick={() => void navigate(toCollect)}
          />
        ) : null}
        {data.duLieuThieu ? (
          <MetricCard
            title={t('edu.homNay.dataGaps')}
            value={data.duLieuThieu.tong}
            subtitle={t('edu.homNay.dataGapsHint')}
            icon={AlertCircle}
            tone={data.duLieuThieu.tong > 0 ? 'warning' : 'neutral'}
            onClick={() => void navigate('/bao-cao?kind=duLieuThieu')}
          />
        ) : null}
        {data.deNghiThu ? (
          <MetricCard
            title={t('edu.homNay.demands')}
            value={data.deNghiThu.tong}
            subtitle={t('edu.homNay.demandsOverdue', {
              count: data.deNghiThu.quaHan,
            })}
            icon={Wallet}
            tone={data.deNghiThu.quaHan > 0 ? 'warning' : 'neutral'}
            onClick={() => void navigate('/hoc-phi?tab=de-nghi')}
          />
        ) : null}
        {data.baoLuu ? (
          <MetricCard
            title={t('edu.homNay.freezes')}
            value={data.baoLuu.dangBaoLuu}
            subtitle={t('edu.homNay.freezesSoon', {
              soon: data.baoLuu.sapHetHan,
              late: data.baoLuu.quaHan,
            })}
            icon={Snowflake}
            tone={
              data.baoLuu.sapHetHan + data.baoLuu.quaHan > 0
                ? 'warning'
                : 'neutral'
            }
            onClick={() => void navigate('/hoc-phi?tab=bao-luu')}
          />
        ) : null}
        {data.goi40 && data.goi40.sapDenHan + data.goi40.quaHan > 0 ? (
          <MetricCard
            title={t('edu.homNay.forty')}
            value={data.goi40.sapDenHan + data.goi40.quaHan}
            subtitle={t('edu.homNay.fortySplit', {
              soon: data.goi40.sapDenHan,
              late: data.goi40.quaHan,
            })}
            icon={Wallet}
            tone='warning'
            onClick={() => void navigate('/hoc-phi?tab=cong-no')}
          />
        ) : null}
        {data.phieuChoVaoQuy ? (
          <MetricCard
            title={t('edu.homNay.notInFund')}
            value={data.phieuChoVaoQuy}
            subtitle={t('edu.homNay.notInFundHint')}
            icon={Wallet}
            tone='warning'
            onClick={() => void navigate('/so-quy')}
          />
        ) : null}
        <MetricCard
          title={t('edu.homNay.absent')}
          value={data.nghiNhieu.tong}
          subtitle={t('edu.homNay.absentHint')}
          icon={UserX}
          tone={data.nghiNhieu.tong > 0 ? 'warning' : 'neutral'}
          onClick={() => setShowAbsent((value) => !value)}
        />
      </div>

      {showAbsent && data.nghiNhieu.hocVien.length > 0 ? (
        <Card>
          <CardContent className='divide-y'>
            {data.nghiNhieu.hocVien.map((student) => (
              // ui-component-exception: a short drill-down of linked students inside a metric card, no paging, sorting or selection to give a DataTable
              <div
                key={student.id}
                className='flex justify-between gap-3 py-2 text-sm'
              >
                <RecordLink to={`/hoc-vien/${student.id}`}>
                  {student.hoTen}
                </RecordLink>
                <span>
                  {t('edu.homNay.absentCount', { count: student.soBuoiVang })}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {data.thietLap.map((item) => (
        <Card key={item.coSoId} className='border-primary/30'>
          <CardHeader className='pb-2'>
            <CardTitle className='text-base'>
              {t('edu.homNay.setup', { name: item.ten })}
            </CardTitle>
          </CardHeader>
          <CardContent className='flex flex-wrap gap-x-5 gap-y-2 text-sm'>
            {STEPS.map((step) => (
              <Link
                key={step}
                to={STEP_LINKS[step]}
                className='flex items-center gap-1.5 hover:underline'
              >
                {item.buoc[step] ? (
                  <CheckCircle2
                    aria-label={t('edu.homNay.done')}
                    className='h-4 w-4 text-(--status-success)'
                  />
                ) : (
                  <Circle
                    aria-label={t('edu.homNay.todo')}
                    className='h-4 w-4 text-muted-foreground'
                  />
                )}
                {t(`edu.homNay.step.${step}`)}
              </Link>
            ))}
          </CardContent>
        </Card>
      ))}

      <Card className='shadow-xs'>
        <CardHeader className='pb-2'>
          <CardTitle className='text-base'>
            {t('edu.homNay.schedule')}
          </CardTitle>
        </CardHeader>
        <CardContent className='divide-y'>
          {data.lich.length === 0 ? (
            <p className='py-3 text-sm text-muted-foreground'>
              {t('edu.home.todayEmpty')}
            </p>
          ) : (
            data.lich.map((item) => <SessionRow key={item.id} item={item} />)
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/** One session of the day with its one thing to do. */
function SessionRow({
  item,
}: {
  readonly item: Today['lich'][number];
}): ReactElement {
  const { t } = useTranslation();
  const off =
    item.trangThai === 'hoan' ||
    item.trangThai === 'huy' ||
    item.trangThai === 'nghi_le';
  return (
    <div className='flex flex-wrap items-center justify-between gap-2 py-3 text-sm'>
      <div>
        <RecordLink to={`/lop/${item.lopId}`}>{item.lop}</RecordLink>
        <p className='text-xs text-muted-foreground'>
          {formatTime(item.gioBatDau)} - {formatTime(item.gioKetThuc)} ·{' '}
          {t('edu.homNay.students', { count: item.siSo })}
        </p>
      </div>
      {off ? (
        <StatusBadge tone='warning'>
          {t(`edu.diemDanh.off.status.${item.trangThai}`)}
          {item.lyDo ? `: ${item.lyDo}` : ''}
        </StatusBadge>
      ) : (
        <div className='flex items-center gap-2'>
          {item.trangThai === 'da_diem_danh' ? (
            <StatusBadge tone='success'>
              {t('edu.diemDanh.take.marked')}
            </StatusBadge>
          ) : null}
          <Link
            to={`/diem-danh?buoi=${item.id}`}
            className={buttonVariants({
              size: 'sm',
              variant:
                item.trangThai === 'da_diem_danh' ? 'outline' : 'default',
            })}
          >
            {item.trangThai === 'da_diem_danh'
              ? t('edu.homNay.view')
              : t('edu.homNay.mark')}
          </Link>
        </div>
      )}
    </div>
  );
}
