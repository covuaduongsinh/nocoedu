import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { buttonVariants } from '#components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#components/ui/card';

import { useRequest } from './kit.js';

interface Counts {
  readonly tong: number;
  readonly quaHan: number;
}

/** The count of the care queue on the home page (D2-04b): how many are waiting and how many are late. */
export function CareCountCard(): ReactElement | null {
  const { t } = useTranslation();
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.chamSoc' },
    action: 'view',
  });
  const { can: canOpen } = useCan({
    resource: { type: 'page', id: 'edu.chamSoc' },
    action: 'access',
  });
  const counts = useRequest<Counts>('/chamSoc/dem', {});
  if (!can || counts.result.state !== 'ready') return null;
  const { tong, quaHan } = counts.result.data;
  return (
    <Card className='shadow-xs'>
      <CardHeader className='pb-3'>
        <CardTitle className='text-base font-semibold sm:text-lg'>
          {t('edu.hangDoi.card.title')}
        </CardTitle>
        <CardDescription>
          {t('edu.hangDoi.card.hint', { total: tong, late: quaHan })}
        </CardDescription>
      </CardHeader>
      {canOpen ? (
        <CardContent>
          <Link
            to='/cham-soc'
            className={buttonVariants({ size: 'sm', variant: 'outline' })}
          >
            {t('edu.hangDoi.card.open')}
          </Link>
        </CardContent>
      ) : null}
    </Card>
  );
}
