import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { formatMoney } from './format.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { post, text, todayVn, useRows } from './kit.js';

/** The first day of the ledger (`server/edu/so-quy.ts`). */
const LEDGER_START = '2027-01-01';
/** Categories a person may pick (`MANUAL_CATEGORIES` of `server/edu/so-quy.ts`): tuition comes only from payments. */
const CATEGORIES: Readonly<Record<string, readonly string[]>> = {
  thu: ['sach', 'thu_khac'],
  chi: [
    'luong',
    'thue_mat_bang',
    'dien_nuoc',
    'van_phong_pham',
    'sach_vat_tu',
    'marketing',
    'chi_khac',
  ],
  chuyen: ['chuyen_quy'],
};
const KINDS = ['chi', 'thu', 'chuyen'] as const;

export interface FundChoice {
  readonly id: number;
  readonly ten: string;
  readonly soDu: number;
  readonly coSoId: number | null;
}

/** The choice "the club as a whole" of an expense out of a shared fund. */
const WHOLE_CLUB = 'chung';

/** Records an expense, a receipt that is not tuition, or a transfer between two funds. */
export function EntryDialog(props: {
  readonly funds: readonly FundChoice[];
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [form, setForm] = useState({
    loai: 'chi',
    quyId: props.funds[0] ? String(props.funds[0].id) : '',
    quyDenId: '',
    danhMuc: 'van_phong_pham',
    soTien: '',
    ngay: todayVn() < LEDGER_START ? LEDGER_START : todayVn(),
    ghiChu: '',
    chiuChi: '',
  });
  const branches = useRows('coSo').loaded;
  const branchRows = branches.state === 'ready' ? branches.rows : [];
  const categories = CATEGORIES[form.loai] ?? [];
  const source = props.funds.find((fund) => String(fund.id) === form.quyId);
  // The fund of a branch pays for that branch; out of a shared one the person says whom it is for.
  const askBranch = form.loai === 'chi' && source?.coSoId === null;
  const fundOptions = props.funds.map((fund) => ({
    value: String(fund.id),
    label: `${fund.ten} · ${formatMoney(fund.soDu)}`,
  }));
  return (
    <FormDialog
      open
      title={t('edu.soQuy.entry.title')}
      description={t('edu.soQuy.entry.hint')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/soQuy/ghi', {
          loai: form.loai,
          quyId: Number(form.quyId),
          quyDenId:
            form.loai === 'chuyen' && form.quyDenId !== ''
              ? Number(form.quyDenId)
              : null,
          danhMuc: form.danhMuc,
          soTien: Number(form.soTien),
          ngay: form.ngay,
          ...(askBranch
            ? {
                coSoChiuChiId:
                  form.chiuChi === WHOLE_CLUB ? null : Number(form.chiuChi),
              }
            : {}),
          ...(form.ghiChu.trim() ? { ghiChu: form.ghiChu.trim() } : {}),
        });
        props.onSaved();
      }}
    >
      <div className='grid gap-4 sm:grid-cols-2'>
        <SelectField
          id='tc-loai'
          label={t('edu.soQuy.col.kind')}
          value={form.loai}
          onChange={(loai) =>
            setForm({
              ...form,
              loai,
              danhMuc: CATEGORIES[loai]?.[0] ?? '',
              quyDenId: '',
            })
          }
          options={KINDS.map((kind) => ({
            value: kind,
            label: t(`edu.soQuy.entry.${kind}`),
          }))}
        />
        <SelectField
          id='tc-danh-muc'
          label={t('edu.soQuy.col.category')}
          value={form.danhMuc}
          onChange={(danhMuc) => setForm({ ...form, danhMuc })}
          options={categories.map((key) => ({
            value: key,
            label: t(`edu.soQuy.category.${key}`),
          }))}
        />
        <SelectField
          id='tc-quy'
          label={
            form.loai === 'chuyen'
              ? t('edu.soQuy.entry.from')
              : t('edu.soQuy.col.fund')
          }
          value={form.quyId}
          required
          onChange={(quyId) => setForm({ ...form, quyId })}
          options={fundOptions}
        />
        {askBranch ? (
          <SelectField
            id='tc-chiu-chi'
            label={t('edu.soQuy.entry.costBranch')}
            value={form.chiuChi}
            required
            allowEmpty
            onChange={(chiuChi) => setForm({ ...form, chiuChi })}
            options={[
              { value: WHOLE_CLUB, label: t('edu.soQuy.entry.wholeClub') },
              ...branchRows.map((row) => ({
                value: String(row.id),
                label: `${text(row.ma)} · ${text(row.ten)}`,
              })),
            ]}
          />
        ) : null}
        {form.loai === 'chuyen' ? (
          <SelectField
            id='tc-quy-den'
            label={t('edu.soQuy.entry.to')}
            value={form.quyDenId}
            required
            onChange={(quyDenId) => setForm({ ...form, quyDenId })}
            options={fundOptions.filter(
              (option) => option.value !== form.quyId,
            )}
          />
        ) : null}
        <TextField
          id='tc-so-tien'
          type='number'
          label={t('edu.soQuy.col.amount')}
          hint={
            form.loai !== 'thu' && source
              ? t('edu.soQuy.entry.available', {
                  amount: formatMoney(source.soDu),
                })
              : undefined
          }
          value={form.soTien}
          required
          onChange={(soTien) => setForm({ ...form, soTien })}
        />
        <TextField
          id='tc-ngay'
          type='date'
          label={t('edu.soQuy.col.date')}
          value={form.ngay}
          required
          onChange={(ngay) => setForm({ ...form, ngay })}
        />
      </div>
      <TextField
        id='tc-ghi-chu'
        label={t('edu.soQuy.entry.note')}
        value={form.ghiChu}
        onChange={(ghiChu) => setForm({ ...form, ghiChu })}
      />
    </FormDialog>
  );
}

/** Cancels one entry: the reason is required and stays with the entry, which is never deleted. */
export function CancelDialog(props: {
  readonly entry: { readonly id: number; readonly soChungTu: string };
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.soQuy.cancel.title', { number: props.entry.soChungTu })}
      description={t('edu.soQuy.cancel.hint')}
      submitLabel={t('edu.soQuy.cancel.submit')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/soQuy/huy', {
          id: props.entry.id,
          lyDo: reason.trim(),
        });
        props.onSaved();
      }}
    >
      <TextField
        id='tc-ly-do'
        label={t('edu.soQuy.cancel.reason')}
        value={reason}
        required
        onChange={setReason}
      />
    </FormDialog>
  );
}
