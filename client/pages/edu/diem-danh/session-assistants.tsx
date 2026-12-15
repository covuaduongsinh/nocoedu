import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';

import { FormDialog, SelectField, TextField } from '../form-parts.js';
import { post, useErrorMessage, useRequest } from '../kit.js';
import { useFreeCoaches } from './free-coaches.js';
import { BusyCoachesNote } from './session-teacher.js';

interface Assistant {
  readonly id: number;
  readonly userId: string;
  readonly ten: string;
  readonly vaiTro: 'tro_giang' | 'chinh';
}

/**
 * The assistants and co-teachers of one session (D3-01b): who they are, add one, take one off. The rules are the
 * server's (the same right as changing the teacher; a session whose register was taken asks for a reason, because who
 * taught it is what a coach is paid for).
 */
export function SessionAssistantsDialog(props: {
  readonly sessionId: number;
  readonly title: string;
  readonly marked: boolean;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const errorMessage = useErrorMessage();
  const list = useRequest<readonly Assistant[]>('/buoiHoc/troGiang/danhSach', {
    buoiHocId: props.sessionId,
  });
  const choices = useFreeCoaches(props.sessionId);
  const [coach, setCoach] = useState('');
  const [role, setRole] = useState('tro_giang');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const why = props.marked ? { lyDo: reason } : {};
  const assistants = list.result.state === 'ready' ? list.result.data : [];

  const remove = async (userId: string): Promise<void> => {
    setError('');
    try {
      await post(api, '/buoiHoc/troGiang/bo', {
        buoiHocId: props.sessionId,
        userId,
        ...why,
      });
      list.reload();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  };

  return (
    <FormDialog
      open
      title={props.title}
      description={t('edu.diemDanh.assistants.hint')}
      submitLabel={t('edu.diemDanh.assistants.add')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/buoiHoc/troGiang/dat', {
          buoiHocId: props.sessionId,
          userId: coach,
          vaiTro: role,
          ...why,
        });
      }}
    >
      {list.result.state === 'ready' && assistants.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.diemDanh.assistants.none')}
        </p>
      ) : (
        <ul className='flex flex-col gap-2'>
          {assistants.map((row) => (
            // ui-component-exception: the few assistants of one session inside a dialog, each with a remove button, no paging, sorting or selection to give a DataTable
            <li
              key={row.id}
              className='flex items-center justify-between gap-2 text-sm'
            >
              <span>
                {row.ten || row.userId} (
                {t(`edu.diemDanh.assistants.role.${row.vaiTro}`)})
              </span>
              <Button
                type='button'
                size='sm'
                variant='outline'
                disabled={props.marked && reason.trim().length < 5}
                onClick={() => void remove(row.userId)}
              >
                {t('edu.diemDanh.assistants.remove', {
                  name: row.ten || row.userId,
                })}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error ? (
        <p role='alert' className='text-sm text-destructive'>
          {error}
        </p>
      ) : null}
      <SelectField
        id='assistant-coach'
        label={t('edu.diemDanh.assistants.coach')}
        value={coach}
        required
        allowEmpty
        onChange={setCoach}
        options={choices.coaches.map((row) => ({
          value: row.id,
          label: row.ten || row.id,
        }))}
      />
      <BusyCoachesNote busy={choices.busy} />
      <SelectField
        id='assistant-role'
        label={t('edu.diemDanh.assistants.roleLabel')}
        value={role}
        required
        onChange={setRole}
        options={['tro_giang', 'chinh'].map((value) => ({
          value,
          label: t(`edu.diemDanh.assistants.role.${value}`),
        }))}
      />
      {props.marked ? (
        <TextField
          id='assistant-reason'
          label={t('edu.diemDanh.teacher.reason')}
          value={reason}
          required
          onChange={setReason}
        />
      ) : null}
    </FormDialog>
  );
}
