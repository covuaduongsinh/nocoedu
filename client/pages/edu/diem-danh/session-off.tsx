import { copyText, useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';
import { RadioGroup, RadioGroupItem } from '#components/ui/radio-group';

import { groupCallOffMessage } from '../../../../shared/edu-mau-tin.js';
import { Field, FormDialog, SelectField, TextField } from '../form-parts.js';
import { post, todayVn } from '../kit.js';

const REASONS = ['sick', 'repair', 'travel', 'other'] as const;

type Kind = 'hoan' | 'huy';
/** How a postponed session is made up (E-03): a make-up session now, or later by a deadline. */
type MakeUpMode = 'now' | 'later';

/**
 * Postpone ("có bù") or cancel ("không bù") one session, always with a reason. Nothing is chosen at first: the person
 * must pick one, and a postponement must also pick a make-up session now or a deadline for a later one (E-03). On a
 * session already postponed, the same dialog sets its make-up, moves its deadline, or changes it to no make-up.
 */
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
  const [kind, setKind] = useState<Kind>();
  const [mode, setMode] = useState<MakeUpMode>();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [day, setDay] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [deadline, setDeadline] = useState('');
  const other = t('edu.diemDanh.off.reason.other');
  const [copied, setCopied] = useState(false);
  const chosen = kind === 'huy' || (kind === 'hoan' && mode !== undefined);
  const makeUpNow = kind === 'hoan' && mode === 'now';
  const copyNotice = async (): Promise<void> => {
    if (!kind) return;
    setCopied(
      await copyText(
        groupCallOffMessage({
          ...props.lesson,
          loai: kind,
          ...(makeUpNow && day && from
            ? { buoiBu: { ngay: day, gioBatDau: from } }
            : {}),
        }),
      ),
    );
  };

  const submit = async (): Promise<void> => {
    if (!kind) return;
    const extra = note.trim();
    await post(api, '/buoiHoc/hoanHuy', {
      buoiHocId: props.sessionId,
      loai: kind,
      lyDo: reason === other ? extra : extra ? `${reason}: ${extra}` : reason,
      ...(makeUpNow
        ? { buoiBu: { ngay: day, gioBatDau: from, gioKetThuc: to } }
        : {}),
      ...(kind === 'hoan' && mode === 'later' ? { buSauHan: deadline } : {}),
    });
    props.onDone();
  };

  return (
    <FormDialog
      open
      title={props.title}
      submitLabel={t(`edu.diemDanh.off.confirm.${kind ?? 'none'}`)}
      submitDisabled={!chosen || (makeUpNow && (!from || !to))}
      onClose={props.onClose}
      onSubmit={submit}
    >
      <fieldset className='flex flex-col gap-2 text-sm'>
        <legend className='mb-1 font-medium'>
          {t('edu.diemDanh.off.kindLegend')}
        </legend>
        <RadioGroup
          className='gap-2'
          value={kind ?? ''}
          onValueChange={(value) => setKind(value as Kind)}
        >
          {(['hoan', 'huy'] as const).map((value) => (
            <label key={value} className='flex items-center gap-2'>
              <RadioGroupItem value={value} />
              {t(`edu.diemDanh.off.kind.${value}`)}
            </label>
          ))}
        </RadioGroup>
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
        <fieldset className='flex flex-col gap-2 text-sm'>
          <legend className='mb-1 font-medium'>
            {t('edu.diemDanh.off.modeLegend')}
          </legend>
          <RadioGroup
            className='gap-2'
            value={mode ?? ''}
            onValueChange={(value) => setMode(value as MakeUpMode)}
          >
            {(['now', 'later'] as const).map((value) => (
              <label key={value} className='flex items-center gap-2'>
                <RadioGroupItem value={value} />
                {t(`edu.diemDanh.off.mode.${value}`)}
              </label>
            ))}
          </RadioGroup>
        </fieldset>
      ) : null}
      {makeUpNow ? (
        <div className='grid grid-cols-1 gap-3 sm:grid-cols-3'>
          <TextField
            id='call-off-day'
            label={t('edu.diemDanh.off.makeupDay')}
            type='date'
            value={day}
            min={todayVn()}
            required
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
                onChange={(event) => set(event.target.value)}
              />
            </Field>
          ))}
        </div>
      ) : null}
      {kind === 'hoan' && mode === 'later' ? (
        <TextField
          id='call-off-deadline'
          label={t('edu.diemDanh.off.makeupDeadline')}
          type='date'
          value={deadline}
          min={todayVn()}
          required
          hint={t('edu.diemDanh.off.makeupLaterHint')}
          onChange={setDeadline}
        />
      ) : null}
      <p className='text-xs text-muted-foreground'>
        {t('edu.diemDanh.off.effect', { count: props.students })}
      </p>
      <Button
        type='button'
        variant='outline'
        size='sm'
        className='self-start'
        disabled={!kind}
        onClick={() => void copyNotice()}
      >
        {copied ? t('edu.mauTin.copied') : t('edu.mauTin.group')}
      </Button>
    </FormDialog>
  );
}
