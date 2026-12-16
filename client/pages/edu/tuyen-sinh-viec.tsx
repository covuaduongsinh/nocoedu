import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';
import { Link } from 'react-router';

import { Button } from '#components/ui/button';

import { AddTask } from './viec.js';

/**
 * The to-do list on the card of an admissions contact (M13, G1): "Tạo việc" opens the ordinary task form already linked
 * to the contact, "Xem việc" lists the tasks of that contact. The staff sets that may read admissions all hold `edu.viec`
 * `use`, and the server decides what a person sees.
 */
export function ContactTaskButtons(props: {
  readonly lienHeId: number;
  readonly name: string;
}): ReactElement {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
  return (
    <div className='flex items-center gap-1'>
      <Button
        size='sm'
        variant='ghost'
        className='h-6 px-1.5 text-xs'
        onClick={() => setAdding(true)}
      >
        {t('edu.viec.contact.add')}
      </Button>
      <Link
        className='text-xs text-primary underline-offset-4 hover:underline'
        to={`/viec?lienHeId=${props.lienHeId}`}
      >
        {t('edu.viec.contact.see')}
      </Link>
      {adding ? (
        <AddTask
          lienHeId={props.lienHeId}
          lienHeName={props.name}
          onClose={() => setAdding(false)}
          onDone={() => undefined}
        />
      ) : null}
    </div>
  );
}
