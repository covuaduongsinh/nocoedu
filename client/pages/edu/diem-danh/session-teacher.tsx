import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { FormDialog, SelectField, TextField } from '../form-parts.js';
import { post } from '../kit.js';
import { useFreeCoaches } from './free-coaches.js';

/** "N coaches are not shown because they teach at that time." */
export function BusyCoachesNote({
  busy,
}: {
  readonly busy: number;
}): ReactElement | null {
  const { t } = useTranslation();
  return busy > 0 ? (
    <p role='note' className='text-xs text-muted-foreground'>
      {t('edu.diemDanh.teacher.busyHidden', { n: busy })}
    </p>
  ) : null;
}

/**
 * Change the coach who teaches one session (D3-01a). The new coach then opens the register from yesterday to tomorrow.
 * A session whose register was taken asks for a reason: only an administrator may change it.
 */
export function ChangeTeacherDialog(props: {
  readonly sessionId: number;
  readonly title: string;
  readonly current: string;
  readonly marked: boolean;
  readonly onClose: () => void;
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const choices = useFreeCoaches(props.sessionId);
  const [coach, setCoach] = useState(props.current);
  const [reason, setReason] = useState('');

  const submit = async (): Promise<void> => {
    await post(api, '/buoiHoc/doiGiaoVien', {
      buoiHocId: props.sessionId,
      hlvId: coach,
      ...(props.marked ? { lyDo: reason } : {}),
    });
    props.onDone();
  };

  return (
    <FormDialog
      open
      title={props.title}
      submitLabel={t('edu.diemDanh.teacher.confirm')}
      onClose={props.onClose}
      onSubmit={submit}
    >
      <SelectField
        id='change-teacher-coach'
        label={t('edu.diemDanh.teacher.label')}
        value={coach}
        required
        onChange={setCoach}
        options={choices.coaches.map((row) => ({
          value: row.id,
          label: row.ten || row.id,
        }))}
      />
      <BusyCoachesNote busy={choices.busy} />
      {props.marked ? (
        <TextField
          id='change-teacher-reason'
          label={t('edu.diemDanh.teacher.reason')}
          value={reason}
          required
          onChange={setReason}
        />
      ) : null}
      <p className='text-xs text-muted-foreground'>
        {t(
          props.marked
            ? 'edu.diemDanh.teacher.effectMarked'
            : 'edu.diemDanh.teacher.effect',
        )}
      </p>
    </FormDialog>
  );
}
