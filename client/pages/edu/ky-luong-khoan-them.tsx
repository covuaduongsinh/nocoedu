import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';

import { formatMoney } from './format.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { post, useErrorMessage } from './kit.js';

export interface ExtraRow {
  readonly id: number;
  readonly userId: string;
  readonly loai: string;
  readonly soTien: number;
  readonly ghiChu: string | null;
  readonly daoNguocId: number | null;
}

interface Person {
  readonly userId: string;
  readonly ten: string;
}

const KINDS = ['dan_giai', 'trong_tai', 'khac'] as const;

/**
 * Pay for work outside lessons in a pay period (V-24): the amounts added, and the form to add one while the month is
 * open. A mistake is undone by an opposite row, so nothing here is edited or deleted.
 */
export function ExtraPay(props: {
  readonly thang: string;
  readonly people: readonly Person[];
  readonly rows: readonly ExtraRow[];
  readonly canWrite: boolean;
  readonly onSaved: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string>();
  const nameOf = (userId: string) =>
    props.people.find((person) => person.userId === userId)?.ten ?? '';
  const undone = new Set(props.rows.map((row) => row.daoNguocId));
  const shown = props.rows.filter((row) => row.daoNguocId === null);
  if (!props.canWrite && shown.length === 0) return null;
  return (
    <div className='mt-4 flex flex-col items-start gap-2'>
      {shown.length > 0 ? (
        <ul className='w-full divide-y rounded-lg border text-sm'>
          {shown.map((row) => (
            // ui-component-exception: Few extra pay lines embedded in the payroll period detail, each with an inline undo action, not a standalone record list
            <li
              key={row.id}
              className='flex flex-wrap items-center justify-between gap-2 p-2'
            >
              <span>
                {nameOf(row.userId)} · {t(`edu.kyLuong.extra.kind.${row.loai}`)}{' '}
                · {formatMoney(row.soTien)}
                {row.ghiChu ? ` · ${row.ghiChu}` : ''}
              </span>
              {undone.has(row.id) ? (
                <span className='text-muted-foreground'>
                  {t('edu.kyLuong.extra.undone')}
                </span>
              ) : props.canWrite ? (
                <Button
                  size='sm'
                  variant='ghost'
                  onClick={() => {
                    setError(undefined);
                    void post(api, '/kyLuong/khoanThem/huy', { id: row.id })
                      .then(props.onSaved)
                      .catch((cause: unknown) => setError(message(cause)));
                  }}
                >
                  {t('edu.kyLuong.extra.undo')}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {error ? (
        <p role='alert' className='text-sm text-destructive'>
          {error}
        </p>
      ) : null}
      {props.canWrite && props.people.length > 0 ? (
        <Button variant='outline' onClick={() => setAdding(true)}>
          {t('edu.kyLuong.extra.add')}
        </Button>
      ) : null}
      {adding ? (
        <ExtraDialog
          thang={props.thang}
          people={props.people}
          onClose={() => setAdding(false)}
          onSaved={props.onSaved}
        />
      ) : null}
    </div>
  );
}

function ExtraDialog(props: {
  readonly thang: string;
  readonly people: readonly Person[];
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [userId, setUserId] = useState('');
  const [kind, setKind] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.kyLuong.extra.add')}
      description={t('edu.kyLuong.extra.hint')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/kyLuong/khoanThem', {
          thang: props.thang,
          userId,
          loai: kind,
          soTien: Number(amount),
          ...(note.trim() ? { ghiChu: note.trim() } : {}),
        });
        props.onSaved();
      }}
    >
      <SelectField
        id='khoan-them-nguoi'
        label={t('edu.kyLuong.extra.coach')}
        value={userId}
        required
        onChange={setUserId}
        options={props.people.map((person) => ({
          value: person.userId,
          label: person.ten,
        }))}
      />
      <SelectField
        id='khoan-them-loai'
        label={t('edu.kyLuong.extra.kindLabel')}
        value={kind}
        required
        onChange={setKind}
        options={KINDS.map((value) => ({
          value,
          label: t(`edu.kyLuong.extra.kind.${value}`),
        }))}
      />
      <TextField
        id='khoan-them-tien'
        label={t('edu.kyLuong.extra.amount')}
        type='number'
        value={amount}
        required
        onChange={setAmount}
      />
      <TextField
        id='khoan-them-ghi-chu'
        label={t('edu.kyLuong.extra.note')}
        value={note}
        required={kind === 'khac'}
        onChange={setNote}
      />
    </FormDialog>
  );
}
