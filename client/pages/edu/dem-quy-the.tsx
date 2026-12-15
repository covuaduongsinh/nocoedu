import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#components/ui/card';

import { formatDayVn } from './format.js';
import { useRequest } from './kit.js';
import type { CountState } from './so-quy-dem.js';

/** The home page reminder of cash funds not counted for more than 7 days (V-19), for whoever keeps the cash book. */
export function CashCountCard(): ReactElement | null {
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.soQuy' },
    action: 'manage',
  });
  return can ? <Overdue /> : null;
}

function Overdue(): ReactElement | null {
  const { t } = useTranslation();
  const { result } = useRequest<CountState>('/soQuy/demQuy/tinhTrang', {});
  const overdue =
    result.state === 'ready'
      ? result.data.quy.filter((fund) => fund.quaHan)
      : [];
  if (overdue.length === 0) return null;
  return (
    <Card className='border-(--status-warning)/20 shadow-xs'>
      <CardHeader className='pb-3'>
        <CardTitle className='text-base font-semibold sm:text-lg'>
          {t('edu.soQuy.count.homeTitle')}
        </CardTitle>
        <CardDescription>{t('edu.soQuy.count.homeHint')}</CardDescription>
      </CardHeader>
      <CardContent className='space-y-2 text-sm'>
        <ul className='divide-y'>
          {overdue.map((fund) => (
            <li key={fund.quyId} className='py-1.5'>
              <span className='font-medium'>{fund.ten}</span>
              {' · '}
              {fund.lanCuoi
                ? t('edu.soQuy.count.since', {
                    date: formatDayVn(fund.lanCuoi.ngay),
                  })
                : t('edu.soQuy.count.never')}
            </li>
          ))}
        </ul>
        <Link
          to='/so-quy'
          className='text-xs font-medium text-primary hover:underline'
        >
          {t('edu.soQuy.count.open')} →
        </Link>
      </CardContent>
    </Card>
  );
}
