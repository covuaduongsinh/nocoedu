import { copyText, useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';

import { groupCallOffMessage } from '../../../../shared/edu-mau-tin.js';
import { Field, FormDialog, SelectField, TextField } from '../form-parts.js';
import { post, todayVn } from '../kit.js';

const REASONS = ['sick', 'repair', 'travel', 'other'] as const;

/** Postpone (to be made up) or cancel one session, always with a reason. */
export function CallOffDialog(props: {
  readonly sessionId: number;
  readonly title: string;
  readonly students: number;
  /** What the notice for the branch group names (V-14). */
  readonly lesson: {
    readonly lop: string;
    readonly ngay: string;
    readonly gioBatDau: string;
    readonly gioKetThuc: string;
  };
  readonly onClose: () => void;
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [kind, setKind] = useState<'hoan' | 'huy'>('hoan');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [day, setDay] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const other = t('edu.diemDanh.off.reason.other');
  const [copied, setCopied] = useState(false);
  const copyNotice = async (): Promise<void> => {
    setCopied(
      await copyText(
        groupCallOffMessage({
          ...props.lesson,
          loai: kind,
          ...(kind === 'hoan' && day && from
            ? { buoiBu: { ngay: day, gioBatDau: from } }
            : {}),
        }),
      ),
    );
  };

  const submit = async (): Promise<void> => {
    const extra = note.trim();
    await post(api, '/buoiHoc/hoanHuy', {
      buoiHocId: props.sessionId,
      loai: kind,
      lyDo: reason === other ? extra : extra ? `${reason}: ${extra}` : reason,
      ...(kind === 'hoan' && day
        ? { buoiBu: { ngay: day, gioBatDau: from, gioKetThuc: to } }
        : {}),
    });
    props.onDone();
  };

  return (
    <FormDialog
      open
      title={props.title}
      submitLabel={t(`edu.diemDanh.off.confirm.${kind}`)}
      onClose={props.onClose}
      onSubmit={submit}
    >
      <fieldset className='flex flex-col gap-2 text-sm'>
        {(['hoan', 'huy'] as const).map((value) => (
          <label key={value} className='flex items-center gap-2'>
            <input
              type='radio'
              name='call-off-kind'
              checked={kind === value}
              onChange={() => setKind(value)}
            />
            {t(`edu.diemDanh.off.kind.${value}`)}
          </label>
        ))}
      </fieldset>
      <SelectField
        id='call-off-reason'
        label={t('edu.diemDanh.off.reasonLabel')}
        value={reason}
        required
        onChange={setReason}
        options={REASONS.map((key) => {
          const label = t(`edu.diemDanh.off.reason.${key}`);
          return { value: label, label };
        })}
      />
      <TextField
        id='call-off-note'
        label={t('edu.diemDanh.off.note')}
        value={note}
        required={reason === other}
        onChange={setNote}
      />
      {kind === 'hoan' ? (
        <div className='grid grid-cols-1 gap-3 sm:grid-cols-3'>
          <TextField
            id='call-off-day'
            label={t('edu.diemDanh.off.makeupDay')}
            type='date'
            value={day}
            min={todayVn()}
            required={from !== '' || to !== ''}
            onChange={setDay}
          />
          {(
            [
              ['call-off-from', 'makeupFrom', from, setFrom],
              ['call-off-to', 'makeupTo', to, setTo],
            ] as const
          ).map(([id, key, value, set]) => (
            <Field key={id} id={id} label={t(`edu.diemDanh.off.${key}`)}>
              <Input
                id={id}
                type='time'
                value={value}
                required={day !== ''}
                onChange={(event) => set(event.target.value)}
              />
            </Field>
          ))}
        </div>
      ) : null}
      <p className='text-xs text-muted-foreground'>
        {t('edu.diemDanh.off.effect', { count: props.students })}
      </p>
      <Button
        type='button'
        variant='outline'
        size='sm'
        className='self-start'
        onClick={() => void copyNotice()}
      >
        {copied ? t('edu.mauTin.copied') : t('edu.mauTin.group')}
      </Button>
    </FormDialog>
  );
}
