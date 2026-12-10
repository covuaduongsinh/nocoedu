import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';

import { post, useErrorMessage } from '../kit.js';

/**
 * In the sell dialog, for a child who is still on trial (D2-02b): selling never changes the status by itself, so the
 * person who sells can press it here. It calls `/hocVien/batDauHoc`; no money is touched.
 */
export function EnrolTrialNotice(props: {
  readonly studentId: number;
  readonly onDone: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.hocVien' },
    action: 'manage',
  });
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<string>();
  if (!can) return null;
  return (
    <div className='flex flex-col gap-2 rounded-md border p-3 text-sm'>
      {state === 'done' ? (
        <p role='status'>{t('edu.hocThu.enrolled')}</p>
      ) : (
        <>
          <p>{t('edu.hocThu.stillTrial')}</p>
          <Button
            type='button'
            variant='outline'
            disabled={state === 'busy'}
            onClick={() => {
              setState('busy');
              setError(undefined);
              post(api, '/hocVien/batDauHoc', { id: props.studentId })
                .then(() => {
                  setState('done');
                  props.onDone();
                })
                .catch((cause: unknown) => {
                  setState('idle');
                  setError(message(cause));
                });
            }}
          >
            {t('edu.hocThu.makeStudent')}
          </Button>
        </>
      )}
      {error ? (
        <p role='alert' className='text-destructive'>
          {error}
        </p>
      ) : null}
    </div>
  );
}
