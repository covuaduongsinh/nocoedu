import { useTranslation } from '@nocobase/i18n/client';
import { useMemo, useState, type ReactElement } from 'react';
import { Link } from 'react-router';

import { RecordLink } from '#components/record-link';
import { StatusBadge } from '#components/status-badge';
import { Button, buttonVariants } from '#components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import { FilterSelect } from './filter-select.js';
import { formatDayVn, formatMoney } from './format.js';
import { PAGE_SIZE, text, useRequest, useRows } from './kit.js';

interface Week {
  readonly tuan: string;
  readonly soHocVien: number;
  /** Absent for a caller who sees no tuition. */
  readonly duKienThu?: number;
  readonly chuaCoGia?: number;
}
interface ForecastRow {
  readonly id: number;
  readonly ma: string;
  readonly hoTen: string;
  readonly lopId: number | null;
  readonly soBuoiConLai: number;
  readonly choCong: number;
  readonly ngayHetBuoi: string | null;
  readonly duKienThu?: number | null;
}
interface Forecast {
  readonly soTuan: number;
  readonly coTien: boolean;
  readonly coLichNghi: boolean;
  readonly quaHan: number;
  readonly khongCoLich: number;
  readonly tuan: readonly Week[];
  readonly tong: number;
  readonly hocVien: readonly ForecastRow[];
}

const WEEK_CHOICES = [4, 8, 12] as const;

/**
 * "Dự báo thu" (D1-07): who runs out of sessions in the next weeks and how much is expected, by week and student. The
 * money is shown only when the server sends it (a coach gets the days only).
 */
export function ForecastTab(): ReactElement {
  const { t } = useTranslation();
  const [weeks, setWeeks] = useState<number>(4);
  const [page, setPage] = useState(1);
  const forecast = useRequest<Forecast>('/hocPhi/duBao', {
    soTuan: weeks,
    trang: page,
    limit: PAGE_SIZE,
  });
  const classes = useRows('lop').loaded;
  const classRows = useMemo(
    () => (classes.state === 'ready' ? classes.rows : []),
    [classes],
  );
  const className = (id: unknown): string =>
    text(classRows.find((row) => row.id === id)?.ten) || '—';

  if (forecast.result.state === 'loading')
    return (
      <p className='text-sm text-muted-foreground'>{t('edu.common.loading')}</p>
    );
  if (forecast.result.state === 'error')
    return (
      <div className='flex items-center gap-3 text-sm'>
        <span>{t('edu.common.loadError')}</span>
        <Button variant='outline' size='sm' onClick={forecast.reload}>
          {t('edu.common.retry')}
        </Button>
      </div>
    );
  const data = forecast.result.data;
  const maxStudents = Math.max(...data.tuan.map((w) => w.soHocVien), 1);
  const pages = Math.max(1, Math.ceil(data.tong / PAGE_SIZE));

  return (
    <div className='flex flex-col gap-4'>
      <div className='rounded-2xl border bg-card p-5 shadow-sm'>
        <div className='mb-3 flex flex-wrap items-start justify-between gap-3'>
          <div>
            <h3 className='text-sm font-bold'>{t('edu.duBao.title')}</h3>
            <p className='mt-0.5 text-xs text-muted-foreground'>
              {t('edu.duBao.hint')}
            </p>
          </div>
          <FilterSelect
            label={t('edu.duBao.weeks')}
            value={String(weeks)}
            onChange={(value) => {
              setWeeks(Number(value));
              setPage(1);
            }}
            allValue='4'
            allLabel={t('edu.duBao.weeksOption', { count: 4 })}
            options={WEEK_CHOICES.filter((count) => count !== 4).map(
              (count) => ({
                value: String(count),
                label: t('edu.duBao.weeksOption', { count }),
              }),
            )}
          />
        </div>
        <p className='mb-3 text-sm'>
          {t('edu.duBao.summary', {
            count: data.tuan.reduce((sum, w) => sum + w.soHocVien, 0),
            weeks: data.soTuan,
            overdue: data.quaHan,
          })}
        </p>
        {!data.coLichNghi ? (
          <p className='mb-2 text-xs text-muted-foreground'>
            {t('edu.duBao.noHoliday')}
          </p>
        ) : null}
        {data.khongCoLich > 0 ? (
          <p className='mb-2 text-xs text-muted-foreground'>
            {t('edu.duBao.noSchedule', { count: data.khongCoLich })}
          </p>
        ) : null}
        <figure className='mb-4 rounded-lg border p-4'>
          <figcaption className='mb-3 text-sm font-medium'>
            {data.coTien
              ? t('edu.duBao.chartTitleMoney')
              : t('edu.duBao.chartTitle')}
          </figcaption>
          <ul className='flex h-40 items-end gap-2'>
            {data.tuan.map((week) => (
              <li
                key={week.tuan}
                className='flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1'
              >
                <span className='text-xs text-muted-foreground'>
                  {week.soHocVien}
                </span>
                <div
                  role='img'
                  aria-label={`${formatDayVn(week.tuan)}: ${week.soHocVien}`}
                  className='w-full rounded-t bg-primary'
                  style={{
                    height: `${Math.min(Math.max((week.soHocVien / maxStudents) * 100, 2), 100)}%`,
                  }}
                />
                <span className='w-full truncate text-center text-xs'>
                  {formatDayVn(week.tuan).slice(0, 5)}
                </span>
              </li>
            ))}
          </ul>
        </figure>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('edu.duBao.col.tuan')}</TableHead>
              <TableHead className='text-right'>
                {t('edu.duBao.col.soHocVien')}
              </TableHead>
              {data.coTien ? (
                <>
                  <TableHead className='text-right'>
                    {t('edu.duBao.col.duKienThu')}
                  </TableHead>
                  <TableHead className='text-right'>
                    {t('edu.duBao.col.chuaCoGia')}
                  </TableHead>
                </>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.tuan.map((week) => (
              <TableRow key={week.tuan}>
                <TableCell>
                  {t('edu.duBao.week', { day: formatDayVn(week.tuan) })}
                </TableCell>
                <TableCell className='text-right tabular-nums'>
                  {week.soHocVien}
                </TableCell>
                {data.coTien ? (
                  <>
                    <TableCell className='text-right tabular-nums'>
                      {formatMoney(week.duKienThu)}
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>
                      {week.chuaCoGia ?? 0}
                    </TableCell>
                  </>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className='rounded-2xl border bg-card p-5 shadow-sm'>
        {data.hocVien.length === 0 ? (
          <p className='text-sm text-muted-foreground'>
            {t('edu.duBao.empty')}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('edu.duBao.col.ma')}</TableHead>
                <TableHead>{t('edu.duBao.col.hoTen')}</TableHead>
                <TableHead>{t('edu.duBao.col.lop')}</TableHead>
                <TableHead className='text-right'>
                  {t('edu.duBao.col.conLai')}
                </TableHead>
                <TableHead className='text-right'>
                  {t('edu.duBao.col.choCong')}
                </TableHead>
                <TableHead>{t('edu.duBao.col.ngayHetBuoi')}</TableHead>
                {data.coTien ? (
                  <TableHead className='text-right'>
                    {t('edu.duBao.col.tien')}
                  </TableHead>
                ) : null}
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.hocVien.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className='font-mono font-bold'>
                    {row.ma}
                  </TableCell>
                  <TableCell>
                    <RecordLink to={`/hoc-vien/${row.id}`}>
                      {row.hoTen}
                    </RecordLink>
                  </TableCell>
                  <TableCell>{className(row.lopId)}</TableCell>
                  <TableCell className='text-right tabular-nums'>
                    {row.soBuoiConLai}
                  </TableCell>
                  <TableCell className='text-right tabular-nums'>
                    {row.choCong}
                  </TableCell>
                  <TableCell>
                    {row.ngayHetBuoi === null ? (
                      <StatusBadge tone='warning' size='sm'>
                        {t('edu.duBao.overdue')}
                      </StatusBadge>
                    ) : (
                      formatDayVn(row.ngayHetBuoi)
                    )}
                  </TableCell>
                  {data.coTien ? (
                    <TableCell className='text-right tabular-nums'>
                      {row.duKienThu == null ? '—' : formatMoney(row.duKienThu)}
                    </TableCell>
                  ) : null}
                  <TableCell className='text-right'>
                    {data.coTien ? (
                      <Link
                        to={`/hoc-vien/${row.id}?tab=hoc-phi&phieu=hien-tai`}
                        className={buttonVariants({
                          variant: 'outline',
                          size: 'sm',
                        })}
                      >
                        {t('edu.duBao.col.phieu')}
                      </Link>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {pages > 1 ? (
          <div className='mt-3 flex items-center justify-end gap-2 text-sm'>
            <Button
              variant='outline'
              size='sm'
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              ‹
            </Button>
            <span>
              {page} / {pages}
            </span>
            <Button
              variant='outline'
              size='sm'
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
            >
              ›
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
