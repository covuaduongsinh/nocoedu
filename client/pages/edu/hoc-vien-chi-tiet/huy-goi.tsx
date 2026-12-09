import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';

import { FormDialog, TextField } from '../form-parts.js';
import { post } from '../kit.js';

/**
 * Voids a package sold by mistake (`POST /goiHoc/huy`, D1-06a). The row stays, marked as voided with a reason; the
 * server refuses a package with a session used or a receipt in force, and the dialog shows its answer.
 */
export function VoidPackageButton(props: {
  readonly goiHocId: number;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  return (
    <>
      <Button
        type='button'
        variant='outline'
        size='sm'
        onClick={() => setOpen(true)}
      >
        {t('edu.huyGoi.action')}
      </Button>
      {open ? (
        <FormDialog
          open
          title={t('edu.huyGoi.title')}
          description={t('edu.huyGoi.hint')}
          submitLabel={t('edu.huyGoi.submit')}
          onClose={() => setOpen(false)}
          onSubmit={async () => {
            await post(api, '/goiHoc/huy', {
              goiHocId: props.goiHocId,
              lyDo: reason.trim(),
            });
            setOpen(false);
            setReason('');
            props.onSaved();
          }}
        >
          <TextField
            id={`huy-goi-ly-do-${props.goiHocId}`}
            label={t('edu.huyGoi.reason')}
            value={reason}
            required
            onChange={setReason}
          />
        </FormDialog>
      ) : null}
    </>
  );
}
