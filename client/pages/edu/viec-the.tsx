import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { StatusBadge } from '#components/status-badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#components/ui/card';

import { formatDayVn } from './format.js';
import { useRequest } from './kit.js';

/** What `/viec/cuaToi` answers: the caller's own open tasks, the first few of them. */
interface MyTasks {
  readonly tong: number;
  readonly quaHan: number;
  readonly hetHan: number;
  readonly viec: readonly {
    readonly id: number;
    readonly noiDung: string;
    readonly hanXuLy: string | null;
    readonly quaHan: boolean;
  }[];
}

/** The home page card of the tasks given to the caller (E-01), for whoever uses the to-do list. */
export function MyTasksCard(): ReactElement | null {
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.viec' },
    action: 'use',
  });
  return can ? <MyTasks /> : null;
}

function MyTasks(): ReactElement | null {
  const { t } = useTranslation();
  const { result } = useRequest<MyTasks>('/viec/cuaToi', {});
  if (result.state !== 'ready') return null;
  const { tong, quaHan, hetHan, viec } = result.data;
  // Nothing to do and nothing forgotten: the card stays out of the way.
  if (tong === 0 && hetHan === 0) return null;
  return (
    <Card
      className={
        quaHan > 0 ? 'border-(--status-warning)/20 shadow-xs' : 'shadow-xs'
      }
    >
      <CardHeader className='pb-3'>
        <CardTitle className='text-base font-semibold sm:text-lg'>
          {t('edu.viec.home.title')}
        </CardTitle>
        <CardDescription>
          {t('edu.viec.home.count', { count: tong })}
          {quaHan > 0 ? ` · ${t('edu.viec.home.late', { count: quaHan })}` : ''}
          {hetHan > 0
            ? ` · ${t('edu.viec.home.expired', { count: hetHan })}`
            : ''}
        </CardDescription>
      </CardHeader>
      <CardContent className='space-y-2 text-sm'>
        {viec.length > 0 ? (
          <ul className='divide-y'>
            {viec.map((task) => (
              // ui-component-exception: Compact task list inside a home dashboard card, not a standalone record list
              <li
                key={task.id}
                className='flex items-start justify-between gap-2 py-1.5'
              >
                <span className='min-w-0 break-words'>{task.noiDung}</span>
                {task.quaHan ? (
                  <StatusBadge tone='warning' size='sm'>
                    {t('edu.viec.quaHan')}
                  </StatusBadge>
                ) : task.hanXuLy ? (
                  <span className='shrink-0 text-xs text-muted-foreground'>
                    {t('edu.viec.han', { day: formatDayVn(task.hanXuLy) })}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        <Link
          to={tong > 0 ? '/viec' : '/viec?loc=tat_ca'}
          className='text-xs font-medium text-primary hover:underline'
        >
          {t('edu.viec.home.open')} →
        </Link>
      </CardContent>
    </Card>
  );
}
