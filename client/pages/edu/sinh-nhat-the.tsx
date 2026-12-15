import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { RecordLink } from '#components/record-link';
import { Card, CardContent, CardHeader, CardTitle } from '#components/ui/card';

import { todayVn, useRequest } from './kit.js';

interface Birthdays {
  readonly hocVien?: readonly {
    readonly id: number;
    readonly hoTen: string;
    readonly lopTen: string;
    readonly ngay: string;
  }[];
}

function BirthdayList(): ReactElement | null {
  const { t } = useTranslation();
  const { result } = useRequest<Birthdays>('/hocVien/sinhNhat', {});
  const rows =
    result.state === 'ready' ? (result.data?.hocVien ?? []) : undefined;
  if (!rows || rows.length === 0) return null;
  const today = todayVn();
  return (
    <Card className='shadow-xs'>
      <CardHeader className='pb-3'>
        <CardTitle className='text-base font-semibold sm:text-lg'>
          {t('edu.sinhNhat.title')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className='flex flex-col gap-1 text-sm'>
          {rows.map((row) => (
            // ui-component-exception: Compact birthday list inside a home dashboard card, not a standalone record list
            <li key={row.id} className='flex flex-wrap justify-between gap-2'>
              <span>
                <RecordLink
                  to={`/hoc-vien/${row.id}`}
                  className='font-medium hover:underline'
                >
                  {row.hoTen}
                </RecordLink>
                {row.lopTen ? (
                  <span className='text-muted-foreground'> · {row.lopTen}</span>
                ) : null}
              </span>
              <span className='text-muted-foreground'>
                {row.ngay === today
                  ? t('edu.sinhNhat.today')
                  : `${row.ngay.slice(8)}/${row.ngay.slice(5, 7)}`}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/** The birthdays of the coming week on the home page (D2-11), for those who manage the students. */
export function BirthdayCard(): ReactElement | null {
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.hocVien' },
    action: 'manage',
  });
  return can ? <BirthdayList /> : null;
}
