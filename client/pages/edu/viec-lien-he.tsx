import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';
import { Link } from 'react-router';

import { Button } from '#components/ui/button';
import { Textarea } from '#components/ui/textarea';

import { VIEC_TEXT_MAX } from '../../../shared/edu-viec.js';
import { Field, FormDialog, SelectField, TextField } from './form-parts.js';
import { post, todayVn, useRequest } from './kit.js';

interface Assignees {
  readonly giaoChoNguoiKhac: boolean;
  readonly nguoi: readonly {
    id: string;
    ten: string;
    laToi: boolean;
    laTroLy?: boolean;
  }[];
}

/**
 * "Tạo việc" on the card of an admissions contact (G1, M13): a task about that contact, kept in the to-do list
 * (`/viec`) and listed there under the contact (`?lienHeId=`). Shown only to who holds the to-do list (`edu.viec` `use`);
 * the server takes the branch of the task from the contact and refuses a contact the caller does not see.
 */
export function ContactTaskButton(props: {
  readonly lienHeId: number;
}): ReactElement | null {
  const { t } = useTranslation();
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.viec' },
    action: 'use',
  });
  const [open, setOpen] = useState(false);
  if (!can) return null;
  return (
    <div className='flex items-center gap-1'>
      <Button
        size='sm'
        variant='ghost'
        className='h-6 px-1.5 text-xs'
        onClick={() => setOpen(true)}
      >
        {t('edu.viec.lienHe.tao')}
      </Button>
      <Link
        className='text-xs text-primary underline-offset-4 hover:underline'
        to={`/viec?lienHeId=${props.lienHeId}&loc=tat_ca`}
      >
        {t('edu.viec.lienHe.xem')}
      </Link>
      {open ? (
        <ContactTaskDialog
          lienHeId={props.lienHeId}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}

function ContactTaskDialog(props: {
  readonly lienHeId: number;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const people = useRequest<Assignees>('/viec/nguoiNhan', {});
  const [content, setContent] = useState('');
  const [person, setPerson] = useState('');
  const [deadline, setDeadline] = useState('');
  const choices = people.result.state === 'ready' ? people.result.data : null;
  const me = choices?.nguoi.find((p) => p.laToi);
  const chosen = choices?.nguoi.find((p) => p.id === (person || me?.id));

  return (
    <FormDialog
      open
      title={t('edu.viec.lienHe.title')}
      description={t('edu.viec.lienHe.hint')}
      onClose={props.onClose}
      submitDisabled={content.trim() === ''}
      onSubmit={async () => {
        await post(api, '/viec/tao', {
          noiDung: content.trim(),
          nguoiDuocGiaoId: person || me?.id || null,
          hanXuLy: deadline || null,
          lienHeId: props.lienHeId,
        });
      }}
    >
      {choices?.giaoChoNguoiKhac ? (
        <SelectField
          id='viec-lh-nguoi'
          label={t('edu.viec.form.nguoi')}
          value={person || me?.id || ''}
          onChange={setPerson}
          options={choices.nguoi.map((p) => ({
            value: p.id,
            label: p.laToi ? t('edu.viec.form.toi', { name: p.ten }) : p.ten,
          }))}
        />
      ) : null}
      <Field
        id='viec-lh-noi-dung'
        label={t('edu.viec.form.noiDung')}
        hint={t(
          chosen?.laTroLy
            ? 'edu.viec.lienHe.troLy'
            : 'edu.viec.form.noiDungHint',
        )}
      >
        <Textarea
          id='viec-lh-noi-dung'
          aria-describedby='viec-lh-noi-dung-hint'
          value={content}
          maxLength={VIEC_TEXT_MAX}
          // ui-component-exception: FormDialog's FeedbackForm reads this constraint and shows its failure in the interface language, never the browser's wording
          required
          onChange={(event) => setContent(event.target.value)}
        />
      </Field>
      <TextField
        id='viec-lh-han'
        label={t('edu.viec.form.han')}
        type='date'
        min={todayVn()}
        value={deadline}
        onChange={setDeadline}
      />
    </FormDialog>
  );
}
