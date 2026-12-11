import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import { FormDialog, SelectField, TextField } from './form-parts.js';
import { post, text, useRequest, useRows } from './kit.js';

interface StockRow {
  readonly sachId: number;
  readonly coSoId: number;
  readonly ton: number;
}

const KINDS = ['nhap', 'kiem_ke', 'chuyen'] as const;

function useStock(version: number) {
  const { result, reload } = useRequest<{ rows?: readonly StockRow[] }>(
    '/tonSach/xem',
    { v: version },
  );
  return {
    rows: result.state === 'ready' ? (result.data.rows ?? []) : [],
    reload,
  };
}

/** Books on the shelf of each branch (V-23), below the catalogue, with the form that writes them down. */
export function BookStock(props: {
  readonly canRecord: boolean;
}): ReactElement | null {
  const { t } = useTranslation();
  const stock = useStock(0);
  const books = useRows('sach').loaded;
  const branches = useRows('coSo').loaded;
  const bookRows = books.state === 'ready' ? books.rows : [];
  const branchRows = branches.state === 'ready' ? branches.rows : [];
  const [recording, setRecording] = useState(false);
  const bookName = (id: number): string => {
    const book = bookRows.find((row) => row.id === id);
    return book ? `${text(book.kyHieu)} · ${text(book.ten)}` : `#${id}`;
  };
  const branchName = (id: number): string =>
    text(branchRows.find((row) => row.id === id)?.ten) || `#${id}`;
  if (!props.canRecord && stock.rows.length === 0) return null;
  return (
    <section className='mx-auto flex w-full max-w-6xl flex-col items-start gap-3 px-4 pb-8'>
      <h2 className='text-lg font-semibold'>{t('edu.tonSach.title')}</h2>
      <p className='text-sm text-muted-foreground'>
        {t('edu.tonSach.description')}
      </p>
      {stock.rows.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('edu.phatSach.sach')}</TableHead>
              <TableHead>{t('edu.tonSach.branch')}</TableHead>
              <TableHead>{t('edu.tonSach.left')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...stock.rows]
              .sort((a, b) => a.ton - b.ton)
              .map((row) => (
                <TableRow key={`${row.coSoId}-${row.sachId}`}>
                  <TableCell>{bookName(row.sachId)}</TableCell>
                  <TableCell>{branchName(row.coSoId)}</TableCell>
                  <TableCell
                    className={row.ton <= 0 ? 'text-destructive' : undefined}
                  >
                    {row.ton}
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
      ) : null}
      {props.canRecord ? (
        <Button variant='outline' onClick={() => setRecording(true)}>
          {t('edu.tonSach.record')}
        </Button>
      ) : null}
      {recording ? (
        <RecordDialog
          books={bookRows.map((row) => ({
            value: String(row.id),
            label: bookName(row.id),
          }))}
          branches={branchRows.map((row) => ({
            value: String(row.id),
            label: text(row.ten),
          }))}
          onClose={() => setRecording(false)}
          onSaved={stock.reload}
        />
      ) : null}
    </section>
  );
}

type Options = readonly { value: string; label: string }[];

function RecordDialog(props: {
  readonly books: Options;
  readonly branches: Options;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [kind, setKind] = useState<string>('nhap');
  const [book, setBook] = useState('');
  const [branch, setBranch] = useState('');
  const [target, setTarget] = useState('');
  const [quantity, setQuantity] = useState('');
  const [note, setNote] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.tonSach.record')}
      description={t(`edu.tonSach.hint.${kind}`)}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/tonSach/ghi', {
          loai: kind,
          sachId: Number(book),
          coSoId: Number(branch),
          soLuong: Number(quantity),
          ...(kind === 'chuyen' ? { denCoSoId: Number(target) } : {}),
          ...(note.trim() ? { ghiChu: note.trim() } : {}),
        });
        props.onSaved();
      }}
    >
      <SelectField
        id='ton-loai'
        label={t('edu.tonSach.kindLabel')}
        value={kind}
        onChange={setKind}
        options={KINDS.map((value) => ({
          value,
          label: t(`edu.tonSach.kind.${value}`),
        }))}
      />
      <SelectField
        id='ton-sach'
        label={t('edu.phatSach.sach')}
        value={book}
        required
        onChange={setBook}
        options={props.books}
      />
      <SelectField
        id='ton-co-so'
        label={t('edu.tonSach.branch')}
        value={branch}
        required
        onChange={setBranch}
        options={props.branches}
      />
      {kind === 'chuyen' ? (
        <SelectField
          id='ton-den-co-so'
          label={t('edu.tonSach.target')}
          value={target}
          required
          onChange={setTarget}
          options={props.branches.filter((option) => option.value !== branch)}
        />
      ) : null}
      <TextField
        id='ton-so-luong'
        label={t('edu.tonSach.quantity')}
        type='number'
        min='0'
        value={quantity}
        required
        onChange={setQuantity}
      />
      <TextField
        id='ton-ghi-chu'
        label={t('edu.phatSach.ghiChu')}
        value={note}
        onChange={setNote}
      />
    </FormDialog>
  );
}

/** What the handout form says when the shelf of the student's branch is empty (V-23). The handout is still taken. */
export function StockNotice(props: {
  readonly sachId: number;
  readonly coSoId: number;
}): ReactElement | null {
  const { t } = useTranslation();
  const stock = useStock(0);
  const row = stock.rows.find(
    (item) => item.sachId === props.sachId && item.coSoId === props.coSoId,
  );
  if (!row) return null;
  return (
    <p
      role='status'
      className={
        row.ton <= 0
          ? 'text-sm text-amber-700 dark:text-amber-400'
          : 'text-sm text-muted-foreground'
      }
    >
      {row.ton <= 0
        ? t('edu.tonSach.empty')
        : t('edu.tonSach.has', { count: row.ton })}
    </p>
  );
}

/** Cancels a handout made by mistake, with a reason. */
export function CancelHandoutDialog(props: {
  readonly id: number;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.tonSach.cancel')}
      description={t('edu.tonSach.cancelHint')}
      submitLabel={t('edu.tonSach.cancel')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/phatSach/huy', { id: props.id, lyDo: reason });
        props.onSaved();
      }}
    >
      <TextField
        id='huy-phat-ly-do'
        label={t('edu.tonSach.reason')}
        value={reason}
        required
        onChange={setReason}
      />
    </FormDialog>
  );
}
