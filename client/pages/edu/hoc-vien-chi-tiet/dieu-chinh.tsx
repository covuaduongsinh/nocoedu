import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';

import { FormDialog, SelectField, TextField } from '../form-parts.js';
import { post } from '../kit.js';

/** The kinds of manual adjustment the server accepts (`ADJUSTMENT_KINDS`). */
const KINDS = ['tang_buoi', 'sua_nham', 'khop_lark', 'khac'] as const;

/**
 * "Adjust the sessions" of a student (D1-01): a change of 1 to 100 sessions, a kind and a reason, written by
 * `POST /soDu/dieuChinh`. The balance and the ledger row are written together on the server; the dialog only collects the
 * three values. The reason is not shown on the ledger of the file: only `/soDu/nhatKy` returns it.
 */
export function AdjustButton(props: {
  readonly studentId: number;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant='outline' size='sm' onClick={() => setOpen(true)}>
        {t('edu.dieuChinh.action')}
      </Button>
      {open ? (
        <AdjustDialog
          studentId={props.studentId}
          onClose={() => setOpen(false)}
          onSaved={props.onChanged}
        />
      ) : null}
    </>
  );
}

function AdjustDialog(props: {
  readonly studentId: number;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [change, setChange] = useState('');
  const [kind, setKind] = useState<string>(KINDS[0]);
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.dieuChinh.title')}
      description={t('edu.dieuChinh.hint')}
      submitLabel={t('edu.dieuChinh.submit')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/soDu/dieuChinh', {
          hocVienId: props.studentId,
          thayDoi: Number(change),
          loai: kind,
          lyDo: reason.trim(),
        });
        props.onSaved();
      }}
    >
      <TextField
        id='dc-thay-doi'
        label={t('edu.dieuChinh.change')}
        hint={t('edu.dieuChinh.changeHint')}
        type='number'
        value={change}
        required
        onChange={setChange}
      />
      <SelectField
        id='dc-loai'
        label={t('edu.dieuChinh.kindLabel')}
        value={kind}
        required
        onChange={setKind}
        options={KINDS.map((value) => ({
          value,
          label: t(`edu.dieuChinh.kinds.${value}`),
        }))}
      />
      <TextField
        id='dc-ly-do'
        label={t('edu.dieuChinh.reason')}
        value={reason}
        required
        onChange={setReason}
      />
    </FormDialog>
  );
}

/** Reverses one adjustment with a reason (`POST /soDu/daoNguoc`): a new row of the opposite sign, never an edit. */
export function ReverseDialog(props: {
  readonly rowId: number;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.dieuChinh.reverseTitle')}
      description={t('edu.dieuChinh.reverseHint')}
      submitLabel={t('edu.dieuChinh.reverseSubmit')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/soDu/daoNguoc', {
          id: props.rowId,
          lyDo: reason.trim(),
        });
        props.onSaved();
      }}
    >
      <TextField
        id='dc-dao-ly-do'
        label={t('edu.dieuChinh.reason')}
        value={reason}
        required
        onChange={setReason}
      />
    </FormDialog>
  );
}
