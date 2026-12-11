import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { FileBarChart, Landmark, Plus, ReceiptText } from 'lucide-react';
import { useState, type ReactElement } from 'react';

import { RowActions } from '#components/row-actions';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';

import { FilterSelect } from './filter-select.js';
import { formatDay, formatMoney } from './format.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { PAGE_SIZE, post, text, todayVn, useRequest, useRows } from './kit.js';
import type { Loaded, Row } from './kit.js';
import { ListPage } from './list-page.js';
import { MonthReportDialog } from './so-quy-bao-cao.js';
import { CashCounts } from './so-quy-dem.js';
import { CancelDialog, EntryDialog } from './so-quy-thu-chi.js';
import { useUrlState } from './url-state.js';

/** The first day of the ledger (`server/edu/so-quy.ts`): nothing earlier is recorded in it. */
const LEDGER_START = '2027-01-01';
const FUND_KINDS = ['tien_mat', 'ngan_hang', 'vi'] as const;
const ENTRY_KINDS = ['thu', 'chi', 'chuyen'] as const;

interface FundRow {
  readonly id: number;
  readonly ten: string;
  readonly loai: string;
  readonly coSoId: number | null;
  readonly ngayBatDau: string;
  readonly soDu: number;
}
interface FundList {
  readonly quy: readonly FundRow[];
}
interface EntryList {
  readonly tong: number;
  readonly phieu: readonly Row[];
}
interface BackfillResult {
  readonly chiXem: boolean;
  readonly thanhToan: number;
  readonly tongTien: number;
  readonly taoMoi: number;
  readonly chuaCoQuy: number;
}

/**
 * "Sổ quỹ" (`/so-quy`, L2-1): the funds with their balances, the ledger newest first (25 to a page, read on the server)
 * and the backfill of receipts for payments that have none. The funds and entries a person sees are decided by the
 * server (a branch manager sees their branch); the buttons show only to who holds `edu.soQuy` `manage`.
 */
export default function SoQuyPage(): ReactElement {
  const { t } = useTranslation();
  const url = useUrlState({ quy: '', loai: '' });
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.soQuy' },
    action: 'manage',
  });
  const { can: canVoid } = useCan({
    resource: { type: 'composite', id: 'edu.soQuy' },
    action: 'void',
  });
  const [creating, setCreating] = useState(false);
  const [recording, setRecording] = useState(false);
  const [cancelling, setCancelling] = useState<{
    id: number;
    soChungTu: string;
  }>();
  const [backfilling, setBackfilling] = useState(false);
  const [reporting, setReporting] = useState(false);
  const funds = useRequest<FundList>('/soQuy/quy/danhSach', {});
  const entries = useRequest<EntryList>('/soQuy/danhSach', {
    ...(url.values.quy ? { quyId: Number(url.values.quy) } : {}),
    ...(url.values.loai ? { loai: url.values.loai } : {}),
    trang: url.page,
    limit: PAGE_SIZE,
  });
  const fundRows = funds.result.state === 'ready' ? funds.result.data.quy : [];
  const fundName = (id: number): string =>
    fundRows.find((fund) => fund.id === id)?.ten ?? '';
  const loaded: Loaded<Row> =
    entries.result.state === 'ready'
      ? { state: 'ready', rows: entries.result.data.phieu }
      : { state: entries.result.state };
  const reload = (): void => {
    funds.reload();
    entries.reload();
  };

  return (
    <>
      <ListPage
        title={t('edu.soQuy.title')}
        description={t('edu.soQuy.description')}
        emptyTitle={t('edu.soQuy.empty')}
        emptyHint={
          fundRows.length === 0
            ? t('edu.soQuy.noFunds')
            : t('edu.soQuy.emptyHint')
        }
        loaded={loaded}
        onRetry={reload}
        paging={{
          page: url.page,
          total:
            entries.result.state === 'ready' ? entries.result.data.tong : 0,
          onPage: url.setPage,
        }}
        metrics={fundRows.map((fund) => ({
          label: t('edu.soQuy.fundBalance', { name: fund.ten }),
          value: t('edu.common.money', { amount: formatMoney(fund.soDu) }),
          sub: t('edu.soQuy.fundSub', {
            kind: t(`edu.soQuy.kind.${fund.loai}`),
            day: formatDay(fund.ngayBatDau),
          }),
          icon: Landmark,
          tone: fund.soDu < 0 ? 'destructive' : 'neutral',
        }))}
        filterControls={
          <>
            <FilterSelect
              label={t('edu.soQuy.filter.fund')}
              allLabel={t('edu.soQuy.filter.allFunds')}
              value={url.values.quy}
              onChange={(quy) => url.set({ quy })}
              options={fundRows.map((fund) => ({
                value: String(fund.id),
                label: fund.ten,
              }))}
            />
            <FilterSelect
              label={t('edu.soQuy.col.kind')}
              allLabel={t('edu.soQuy.filter.allKinds')}
              value={url.values.loai}
              onChange={(loai) => url.set({ loai })}
              options={ENTRY_KINDS.map((kind) => ({
                value: kind,
                label: t(`edu.soQuy.entry.${kind}`),
              }))}
            />
          </>
        }
        actions={
          <div className='flex flex-wrap gap-2'>
            <Button
              variant='outline'
              onClick={() => setReporting(true)}
              className='gap-1.5'
            >
              <FileBarChart className='h-4 w-4' />
              <span>{t('edu.soQuy.report.button')}</span>
            </Button>
            {canManage ? (
              <>
                <Button
                  variant='outline'
                  onClick={() => setBackfilling(true)}
                  className='gap-1.5'
                >
                  <ReceiptText className='h-4 w-4' />
                  <span>{t('edu.soQuy.backfill.button')}</span>
                </Button>
                <Button
                  variant='outline'
                  onClick={() => setCreating(true)}
                  className='gap-1.5'
                >
                  <Landmark className='h-4 w-4' />
                  <span>{t('edu.soQuy.newFund')}</span>
                </Button>
                <Button
                  onClick={() => setRecording(true)}
                  disabled={fundRows.length === 0}
                  className='gap-1.5'
                >
                  <Plus className='h-4 w-4' />
                  <span>{t('edu.soQuy.entry.button')}</span>
                </Button>
              </>
            ) : null}
          </div>
        }
        columns={[
          {
            key: 'soChungTu',
            label: t('edu.soQuy.col.number'),
            render: (row) => text(row.soChungTu),
          },
          {
            key: 'ngay',
            label: t('edu.soQuy.col.date'),
            render: (row) => formatDay(row.ngay),
          },
          {
            key: 'loai',
            label: t('edu.soQuy.col.kind'),
            render: (row) => (
              <StatusBadge
                size='sm'
                tone={
                  row.loai === 'thu'
                    ? 'success'
                    : row.loai === 'chi'
                      ? 'warning'
                      : 'info'
                }
              >
                {t(`edu.soQuy.entry.${text(row.loai)}`)}
              </StatusBadge>
            ),
          },
          {
            key: 'quyId',
            label: t('edu.soQuy.col.fund'),
            render: (row) => fundName(Number(row.quyId)),
          },
          {
            key: 'danhMuc',
            label: t('edu.soQuy.col.category'),
            render: (row) => t(`edu.soQuy.category.${text(row.danhMuc)}`),
          },
          {
            key: 'soTien',
            label: t('edu.soQuy.col.amount'),
            render: (row) => formatMoney(row.soTien),
          },
          {
            key: 'trangThai',
            label: t('edu.soQuy.col.status'),
            render: (row) => (
              <StatusBadge
                size='sm'
                tone={row.trangThai === 'da_huy' ? 'warning' : 'neutral'}
              >
                {t(`edu.soQuy.status.${text(row.trangThai)}`)}
              </StatusBadge>
            ),
          },
        ]}
        rowActions={(row) =>
          canVoid && row.trangThai === 'da_ghi' && row.nguon ? (
            // Made by a payment or the payroll: it is undone there, not here (V-01).
            <span className='text-xs text-muted-foreground'>
              {row.nguon === 'luong' ||
              row.nguon === 'chi_luong' ||
              row.nguon === 'ung_luong'
                ? t('edu.soQuy.cancel.fromPayroll')
                : t('edu.soQuy.cancel.fromPayment')}
            </span>
          ) : canVoid && row.trangThai === 'da_ghi' ? (
            <RowActions
              label={t('edu.soQuy.cancel.rowActions', {
                number: text(row.soChungTu),
              })}
              actions={[
                {
                  key: 'cancel',
                  label: t('edu.soQuy.cancel.action'),
                  destructive: true,
                  onClick: () =>
                    setCancelling({
                      id: row.id,
                      soChungTu: text(row.soChungTu),
                    }),
                },
              ]}
            />
          ) : row.trangThai === 'da_huy' ? (
            <span className='text-xs text-muted-foreground'>
              {t('edu.soQuy.cancelled', { reason: text(row.lyDoHuy) })}
            </span>
          ) : null
        }
      />
      <CashCounts canCount={canManage} />
      {creating ? (
        <FundDialog onClose={() => setCreating(false)} onSaved={reload} />
      ) : null}
      {recording ? (
        <EntryDialog
          funds={fundRows}
          onClose={() => setRecording(false)}
          onSaved={reload}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          entry={cancelling}
          onClose={() => setCancelling(undefined)}
          onSaved={reload}
        />
      ) : null}
      {reporting ? (
        <MonthReportDialog
          canClose={canVoid}
          onClose={() => setReporting(false)}
          onChanged={reload}
        />
      ) : null}
      {backfilling ? (
        <BackfillDialog onClose={() => setBackfilling(false)} onDone={reload} />
      ) : null}
    </>
  );
}

/** Opens a fund with its opening balance. */
function FundDialog(props: {
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const branches = useRows('coSo').loaded;
  const branchRows = branches.state === 'ready' ? branches.rows : [];
  const [form, setForm] = useState({
    ten: '',
    loai: 'tien_mat',
    coSoId: '',
    soDuDau: '0',
    ngayBatDau: todayVn() < LEDGER_START ? LEDGER_START : todayVn(),
  });
  return (
    <FormDialog
      open
      title={t('edu.soQuy.form.title')}
      description={t('edu.soQuy.form.hint')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/soQuy/quy/taoMoi', {
          ten: form.ten,
          loai: form.loai,
          coSoId: form.coSoId === '' ? null : Number(form.coSoId),
          soDuDau: Number(form.soDuDau),
          ngayBatDau: form.ngayBatDau,
        });
        props.onSaved();
      }}
    >
      <TextField
        id='sq-ten'
        label={t('edu.soQuy.form.name')}
        value={form.ten}
        required
        onChange={(ten) => setForm({ ...form, ten })}
      />
      <div className='grid gap-4 sm:grid-cols-2'>
        <SelectField
          id='sq-loai'
          label={t('edu.soQuy.form.kind')}
          value={form.loai}
          onChange={(loai) => setForm({ ...form, loai })}
          options={FUND_KINDS.map((kind) => ({
            value: kind,
            label: t(`edu.soQuy.kind.${kind}`),
          }))}
        />
        <SelectField
          id='sq-co-so'
          label={t('edu.soQuy.form.branch')}
          value={form.coSoId}
          allowEmpty
          onChange={(coSoId) => setForm({ ...form, coSoId })}
          options={branchRows.map((row) => ({
            value: String(row.id),
            label: `${text(row.ma)} · ${text(row.ten)}`,
          }))}
        />
        <TextField
          id='sq-du-dau'
          type='number'
          label={t('edu.soQuy.form.opening')}
          value={form.soDuDau}
          required
          onChange={(soDuDau) => setForm({ ...form, soDuDau })}
        />
        <TextField
          id='sq-ngay'
          type='date'
          label={t('edu.soQuy.form.start')}
          value={form.ngayBatDau}
          required
          onChange={(ngayBatDau) => setForm({ ...form, ngayBatDau })}
        />
      </div>
    </FormDialog>
  );
}

/** Shows how many payments have no receipt, then makes the receipts when the person confirms. */
function BackfillDialog(props: {
  readonly onClose: () => void;
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const preview = useRequest<BackfillResult>('/soQuy/nhapBu', {
    chiXem: true,
  }).result;
  const pending = preview.state === 'ready' ? preview.data.thanhToan : 0;
  return (
    <FormDialog
      open
      title={t('edu.soQuy.backfill.title')}
      description={t('edu.soQuy.backfill.hint')}
      submitLabel={t('edu.soQuy.backfill.apply')}
      onClose={props.onClose}
      onSubmit={async () => {
        if (pending === 0) return;
        // The dialog closes when the receipts are made; the ledger behind it reloads and shows them.
        await post(api, '/soQuy/nhapBu', { chiXem: false });
        props.onDone();
      }}
    >
      <p className='text-sm' role='status'>
        {preview.state === 'loading'
          ? t('edu.common.loading')
          : preview.state === 'error'
            ? t('edu.common.loadError')
            : pending === 0
              ? t('edu.soQuy.backfill.none')
              : t('edu.soQuy.backfill.preview', {
                  count: pending,
                  amount: formatMoney(preview.data.tongTien),
                })}
      </p>
    </FormDialog>
  );
}
