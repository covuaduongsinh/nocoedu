import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { Textarea } from '#components/ui/textarea';

import { isOpenLienHe } from '../../../shared/edu-lien-he-status.js';
import { Field, FormDialog, SelectField } from './form-parts.js';
import { post, useErrorMessage, useRequest } from './kit.js';
import type { LeadOwner } from './kho-lead-nguoi.js';

/** Longest reason of putting a lead back (the server's limit). */
const REASON_MAX = 200;

/**
 * The lead pool on the card of an open contact (G5): who has it, or "nobody has it" with a button to take it; the person
 * in charge (or a manager) may put it back with a reason, and a manager may give it to somebody else. The server decides
 * every one of these again; the buttons only follow what the viewer holds.
 */
export function LeadPoolControls(props: {
  readonly lienHeId: number;
  readonly status: string;
  readonly owner: LeadOwner | undefined;
  readonly onChanged: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const { can: canTake } = useCan({
    resource: { type: 'composite', id: 'edu.khoLead' },
    action: 'nhan',
  });
  const { can: canGive } = useCan({
    resource: { type: 'composite', id: 'edu.khoLead' },
    action: 'giao',
  });
  const [dialog, setDialog] = useState<'giao' | 'tha'>();
  const errorMessage = useErrorMessage();
  const [error, setError] = useState<string>();
  if (!isOpenLienHe(props.status)) return null;
  const mine = props.owner?.laToi === true;
  const canRelease = props.owner != null && (canGive || (canTake && mine));
  return (
    <div className='flex flex-wrap items-center gap-1'>
      {props.owner ? (
        <span className='text-xs text-muted-foreground'>
          {t('edu.khoLead.phuTrach', {
            name: mine ? t('edu.khoLead.toi') : props.owner.ten,
          })}
        </span>
      ) : (
        <StatusBadge tone='warning'>{t('edu.khoLead.chuaAi')}</StatusBadge>
      )}
      {!props.owner && canTake ? (
        <Button
          size='sm'
          variant='ghost'
          className='h-6 px-1.5 text-xs text-primary'
          onClick={() => {
            setError(undefined);
            // On a refusal the card stays as it is so the message can be read; the message itself says to reload.
            void post(api, '/khoLead/nhan', { lienHeId: props.lienHeId }).then(
              props.onChanged,
              (cause: unknown) => setError(errorMessage(cause)),
            );
          }}
        >
          {t('edu.khoLead.nhan')}
        </Button>
      ) : null}
      {canGive ? (
        <Button
          size='sm'
          variant='ghost'
          className='h-6 px-1.5 text-xs text-muted-foreground'
          onClick={() => setDialog('giao')}
        >
          {t('edu.khoLead.giao')}
        </Button>
      ) : null}
      {canRelease ? (
        <Button
          size='sm'
          variant='ghost'
          className='h-6 px-1.5 text-xs text-muted-foreground'
          onClick={() => setDialog('tha')}
        >
          {t('edu.khoLead.tha')}
        </Button>
      ) : null}
      {error ? <span className='text-xs text-destructive'>{error}</span> : null}
      {dialog === 'giao' ? (
        <GiveDialog
          lienHeId={props.lienHeId}
          onClose={() => setDialog(undefined)}
          onChanged={props.onChanged}
        />
      ) : null}
      {dialog === 'tha' ? (
        <ReleaseDialog
          lienHeId={props.lienHeId}
          onClose={() => setDialog(undefined)}
          onChanged={props.onChanged}
        />
      ) : null}
    </div>
  );
}

function GiveDialog(props: {
  readonly lienHeId: number;
  readonly onClose: () => void;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const people = useRequest<{ nguoi: { id: string; ten: string }[] }>(
    '/khoLead/nguoiNhan',
    { lienHeId: props.lienHeId },
  );
  const [person, setPerson] = useState('');
  const choices =
    people.result.state === 'ready' ? people.result.data.nguoi : [];
  const chosen = person || choices[0]?.id || '';
  return (
    <FormDialog
      open
      title={t('edu.khoLead.giaoTitle')}
      description={t('edu.khoLead.giaoHint')}
      onClose={props.onClose}
      submitDisabled={chosen === ''}
      onSubmit={async () => {
        await post(api, '/khoLead/giao', {
          lienHeId: props.lienHeId,
          nguoiId: chosen,
        });
        props.onChanged();
      }}
    >
      <SelectField
        id='kho-lead-giao'
        label={t('edu.khoLead.giaoNguoi')}
        value={chosen}
        onChange={setPerson}
        options={choices.map((p) => ({ value: p.id, label: p.ten }))}
      />
    </FormDialog>
  );
}

function ReleaseDialog(props: {
  readonly lienHeId: number;
  readonly onClose: () => void;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.khoLead.thaTitle')}
      description={t('edu.khoLead.thaHint')}
      onClose={props.onClose}
      submitDisabled={reason.trim() === ''}
      onSubmit={async () => {
        await post(api, '/khoLead/tha', {
          lienHeId: props.lienHeId,
          lyDo: reason.trim(),
        });
        props.onChanged();
      }}
    >
      <Field id='kho-lead-ly-do' label={t('edu.khoLead.thaLyDo')}>
        <Textarea
          id='kho-lead-ly-do'
          value={reason}
          maxLength={REASON_MAX}
          // ui-component-exception: FormDialog's FeedbackForm reads this constraint and shows its failure in the interface language, never the browser's wording
          required
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
    </FormDialog>
  );
}
