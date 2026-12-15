import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { StatusBadge } from '#components/status-badge';
import { buttonVariants } from '#components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#components/ui/card';

import { formatDayVn } from './format.js';
import { useRequest } from './kit.js';

/** One row of `/buoiHoc/choBu`. */
export interface WaitingMakeUp {
  readonly id: number;
  readonly lopId: number;
  readonly lop: string;
  readonly ngay: string;
  readonly gioBatDau: string;
  readonly gioKetThuc: string;
  readonly lyDoNghi: string | null;
  readonly buSauHan: string | null;
  readonly quaHan: boolean;
}

/**
 * The home page list of postponed sessions with no make-up yet (E-03), for whoever may call sessions off in a branch.
 * A session leaves it when it gets a make-up or is changed to no make-up, both from its register.
 */
export function WaitingMakeUpCard(): ReactElement | null {
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.buoiHoc' },
    action: 'nghi',
  });
  return can ? <Waiting /> : null;
}

function Waiting(): ReactElement | null {
  const { t } = useTranslation();
  const { result } = useRequest<{ tong: number; buoi: WaitingMakeUp[] }>(
    '/buoiHoc/choBu',
    {},
  );
  if (result.state !== 'ready' || result.data.tong === 0) return null;
  const { tong, buoi } = result.data;
  return (
    <Card className='border-(--status-warning)/20 shadow-xs'>
      <CardHeader className='pb-3'>
        <div className='flex items-center justify-between'>
          <CardTitle className='text-base font-semibold sm:text-lg'>
            {t('edu.home.choBu.title')}
          </CardTitle>
          <StatusBadge>
            {t('edu.home.choBu.count', { count: tong })}
          </StatusBadge>
        </div>
        <CardDescription>{t('edu.home.choBu.hint')}</CardDescription>
      </CardHeader>
      <CardContent className='space-y-2 text-sm'>
        <ul className='divide-y'>
          {buoi.map((row) => (
            // ui-component-exception: a short home-page reminder list inside a card, no paging, sorting or selection to give a DataTable
            <li
              key={row.id}
              className='flex items-center justify-between gap-3 py-2'
            >
              <div className='space-y-0.5'>
                <div className='font-medium text-foreground'>{row.lop}</div>
                <div className='text-xs text-muted-foreground'>
                  {formatDayVn(row.ngay)} · {row.gioBatDau} – {row.gioKetThuc}
                </div>
                {row.buSauHan ? (
                  <StatusBadge tone='warning'>
                    {t(
                      row.quaHan
                        ? 'edu.home.choBu.overdue'
                        : 'edu.home.choBu.deadline',
                      { date: formatDayVn(row.buSauHan) },
                    )}
                  </StatusBadge>
                ) : (
                  <StatusBadge tone='neutral'>
                    {t('edu.home.choBu.noDeadline')}
                  </StatusBadge>
                )}
              </div>
              <Link
                to={`/diem-danh?buoi=${row.id}`}
                className={buttonVariants({
                  size: 'sm',
                  variant: 'outline',
                  className: 'h-8 text-xs',
                })}
              >
                {t('edu.home.choBu.open')}
              </Link>
            </li>
          ))}
        </ul>
        {tong > buoi.length ? (
          <p className='text-xs text-muted-foreground'>
            {t('edu.home.choBu.more', { count: tong - buoi.length })}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
