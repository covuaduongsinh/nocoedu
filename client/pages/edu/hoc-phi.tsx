import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import {
  listQuery,
  useTableViews,
  type TableViewColumnSpec,
} from '@nocobase/app-plugin-table-views/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import {
  ArrowRight,
  BadgeAlert,
  CalendarClock,
  CreditCard,
  DollarSign,
  Download,
  History,
  QrCode,
  Search,
  Send,
  Snowflake,
  Users,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Link } from 'react-router';

import { DataTable, DataTableColumnHeader } from '#components/data-table';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RecordLink } from '#components/record-link';
import { StatusBadge } from '#components/status-badge';
import { RowActions } from '#components/row-actions';
import { Button, buttonVariants } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import { Card, CardContent, CardHeader, CardTitle } from '#components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import { Input } from '#components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '#components/ui/tabs';

import {
  DEFAULT_PACKAGE,
  STANDARD_PACKAGES,
} from '../../../shared/edu-goi-chuan.js';
import {
  canThuTableSource,
  thanhToanTableSource,
} from '../../../shared/edu-table-sources.js';
import { FreezeSection } from './bao-luu.js';
import { DemandSection } from './de-nghi-thu.js';
import { saveCsvStream } from './download.js';
import { DebtList } from './hoc-phi-cong-no.js';
import { ForecastTab } from './hoc-phi-du-bao.js';
import { RenewalQueue } from './hoc-phi-gia-han.js';
import { FortySection } from './hoc-phi-goi-40.js';
import {
  InstalmentCheckbox,
  PayDialog,
  type PayState,
} from './hoc-phi-thu-dot.js';
import { SessionBalanceBadge } from './edu-ui-parts.js';
import { FilterSelect } from './filter-select.js';
import { FormDialog, TextField } from './form-parts.js';
import { EnrolTrialNotice } from './hoc-thu/chuyen-dang-hoc.js';
import { formatDay, formatDayVn, formatMoney } from './format.js';
import { GenericImportDialog } from './generic-import-dialog.js';
import {
  BulkNoticeDialog,
  MAX_BULK_NOTICES,
  type BulkStudent,
} from './phieu-bao-hang-loat.js';
import { useRenewalQueue } from './use-hang-gia-han.js';
import {
  PAGE_SIZE,
  post,
  text,
  todayVn,
  usePagedRows,
  useRequest,
  useRows,
  useTableViewData,
  type Row,
} from './kit.js';
import { useUrlSearch, useUrlState } from './url-state.js';

interface Qr {
  soTien: number;
  noiDungCk: string;
  url: string;
}

const TABS = [
  'cashier',
  'ledger',
  'can-thu',
  'du-bao',
  'cong-no',
  'de-nghi',
  'bao-luu',
  'gia-han',
] as const;
type Tab = (typeof TABS)[number];

/** What the tab badge reads of `/soDu/canhBao`. */
interface NeedCollection {
  readonly tong: number;
}
/** The "was the parent told" filter of the "Cần thu" tab (`bao` in the address); empty is everybody. */
const TOLD_FILTERS = ['chua_bao', 'da_bao'] as const;
type ToldFilter = (typeof TOLD_FILTERS)[number] | '';

/** A month in the Vietnamese calendar, `YYYY-MM`, counted back from today. */
function recentMonths(count: number): string[] {
  const [year, month] = todayVn().split('-').map(Number) as [number, number];
  return Array.from({ length: count }, (_, back) => {
    const index = year * 12 + (month - 1) - back;
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
  });
}

/**
 * Tuition: the cashier (sell a package, take a payment), the cash book and the list of who has to pay next. The tab, the
 * student being served (`hocVienId`), the search text and the month of the cash book are in the address, so a link such
 * as `/hoc-phi?search=HS00007` (from a student file or the home page) opens on that student.
 */
export default function HocPhiPage(): ReactElement {
  const { t } = useTranslation();
  const month = todayVn().slice(0, 7);
  const url = useUrlState({
    tab: 'cashier',
    search: '',
    hocVienId: '',
    thang: month,
    bao: '',
    // Written by the table views of the cash book and of "Cần thu"; listed here so a change of tab can drop them.
    where: '',
    orderBy: '',
  });
  const tab: Tab = (TABS as readonly string[]).includes(url.values.tab)
    ? (url.values.tab as Tab)
    : 'cashier';
  const told: ToldFilter = (TOLD_FILTERS as readonly string[]).includes(
    url.values.bao,
  )
    ? (url.values.bao as ToldFilter)
    : '';
  // Downloading is a separate action from viewing (`edu.baoCao` `export`).
  const { can: canExport } = useCan({
    resource: { type: 'composite', id: 'edu.baoCao' },
    action: 'export',
  });
  const { can: canFreeze } = useCan({
    resource: { type: 'composite', id: 'edu.baoLuu' },
    action: 'view',
  });
  const api = useApiClient();
  const [reloadKey, setReloadKey] = useState(0);
  // Renewal requests of parents: nothing shows while the parent portal is off.
  const renewals = useRenewalQueue(reloadKey);

  // The number on the "Cần thu" tab is the total of the same list that tab shows (everybody, whatever the "told"
  // filter says: a filtered list is asked for by the tab itself).
  const collect = useRequest<NeedCollection>('/soDu/canhBao', {
    trang: 1,
    limit: PAGE_SIZE,
  });
  const reloadCollect = collect.reload;
  const refresh = (): void => {
    setReloadKey((value) => value + 1);
    reloadCollect();
  };

  const exportCsv = async (): Promise<void> => {
    try {
      const stream = await api.stream({
        path: '/hocPhi/xuatCsv',
        method: 'POST',
        json: {},
      });
      await saveCsvStream(stream, `hoc-phi-${todayVn()}.csv`);
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <PageContainer className='mx-auto max-w-5xl pb-16'>
      <PageHeader
        title={t('edu.hocPhi.pageTitle')}
        description={t('edu.hocPhi.pageDescription')}
        actions={
          <div className='flex flex-wrap items-center gap-2'>
            <GenericImportDialog
              entity='goiHoc'
              title={t('edu.hocPhi.importTitle')}
              buttonLabel={t('edu.hocPhi.importButton')}
              variant='outline'
              onSuccess={refresh}
            />
            {canExport ? (
              <Button
                variant='outline'
                size='sm'
                onClick={() => void exportCsv()}
              >
                <Download className='h-4 w-4' />
                {t('edu.hocPhi.exportCsv')}
              </Button>
            ) : null}
          </div>
        }
      />

      <Tabs
        value={tab}
        onValueChange={(next) =>
          url.set(
            { tab: String(next), where: '', orderBy: '' },
            { replace: false },
          )
        }
        className='mb-6'
      >
        <TabsList>
          <TabsTrigger value='cashier'>
            <CreditCard className='h-4 w-4' />
            {t('edu.hocPhi.tab.cashier')}
          </TabsTrigger>
          <TabsTrigger value='ledger'>
            <History className='h-4 w-4' />
            {t('edu.hocPhi.tab.ledger')}
          </TabsTrigger>
          <TabsTrigger value='can-thu'>
            <BadgeAlert className='h-4 w-4' />
            {t('edu.hocPhi.tab.canThu')}
            {collect.result.state === 'ready' &&
            collect.result.data.tong > 0 ? (
              <StatusBadge tone='warning' size='sm'>
                {collect.result.data.tong}
              </StatusBadge>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value='du-bao'>
            <CalendarClock className='h-4 w-4' />
            {t('edu.hocPhi.tab.duBao')}
          </TabsTrigger>
          <TabsTrigger value='cong-no'>
            <Wallet className='h-4 w-4' />
            {t('edu.hocPhi.tab.congNo')}
          </TabsTrigger>
          <TabsTrigger value='de-nghi'>
            <BadgeAlert className='h-4 w-4' />
            {t('edu.hocPhi.tab.deNghi')}
          </TabsTrigger>
          {renewals.on ? (
            <TabsTrigger value='gia-han'>
              <Send className='h-4 w-4' />
              {t('edu.hocPhi.tab.giaHan')}
              {renewals.open > 0 ? (
                <StatusBadge tone='warning' size='sm'>
                  {renewals.open}
                </StatusBadge>
              ) : null}
            </TabsTrigger>
          ) : null}
          {canFreeze ? (
            <TabsTrigger value='bao-luu'>
              <Snowflake className='h-4 w-4' />
              {t('edu.hocPhi.tab.baoLuu')}
            </TabsTrigger>
          ) : null}
        </TabsList>
      </Tabs>

      {tab === 'cashier' ? (
        <Cashier
          search={url.values.search}
          studentId={url.values.hocVienId}
          onSearch={(search) => url.set({ search }, { keepPage: true })}
          onPick={(hocVienId) =>
            url.set({ hocVienId, search: '' }, { keepPage: true })
          }
          reloadKey={reloadKey}
          onChanged={refresh}
        />
      ) : null}
      {tab === 'ledger' ? (
        <CashBook
          month={url.values.thang}
          canExport={canExport}
          onMonth={(thang) => url.set({ thang })}
          reloadKey={reloadKey}
        />
      ) : null}
      {tab === 'can-thu' ? (
        <NeedToPay
          told={told}
          onTold={(bao) => url.set({ bao })}
          reloadKey={reloadKey}
          onServe={(hocVienId) =>
            url.set(
              {
                tab: 'cashier',
                hocVienId,
                search: '',
                bao: '',
                where: '',
                orderBy: '',
              },
              { replace: false },
            )
          }
        />
      ) : null}
      {tab === 'du-bao' ? <ForecastTab /> : null}
      {tab === 'gia-han' && renewals.on ? (
        <RenewalQueue
          canProcess={renewals.canProcess}
          reloadKey={reloadKey}
          onChanged={refresh}
          onServe={(hocVienId) =>
            url.set(
              {
                tab: 'cashier',
                hocVienId,
                search: '',
                bao: '',
                where: '',
                orderBy: '',
              },
              { replace: false },
            )
          }
        />
      ) : null}
      {tab === 'de-nghi' ? (
        <DemandSection
          studentId={url.values.hocVienId}
          reloadKey={reloadKey}
          onChanged={refresh}
        />
      ) : null}
      {tab === 'bao-luu' ? (
        <FreezeSection
          studentId={url.values.hocVienId}
          reloadKey={reloadKey}
          onChanged={refresh}
        />
      ) : null}
      {tab === 'cong-no' ? (
        <div className='flex flex-col gap-8'>
          <DebtList reloadKey={reloadKey} onChanged={refresh} />
          <FortySection reloadKey={reloadKey} onChanged={refresh} />
        </div>
      ) : null}
    </PageContainer>
  );
}

// --- Cashier ---------------------------------------------------------------------------------------------------

function Cashier(props: {
  readonly search: string;
  readonly studentId: string;
  readonly onSearch: (search: string) => void;
  readonly onPick: (hocVienId: string) => void;
  readonly reloadKey: number;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const [typed, setTyped] = useUrlSearch(props.search, (value) =>
    props.onSearch(value.trim()),
  );
  return (
    <div className='flex flex-col gap-6'>
      <div className='rounded-2xl border bg-card p-5 shadow-sm'>
        <h2 className='mb-3 flex items-center gap-2 text-sm font-bold'>
          <Search className='h-4 w-4 text-primary' />
          {t('edu.hocPhi.findStudent')}
        </h2>
        <div className='relative'>
          <Search className='absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground' />
          <Input
            type='search'
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            aria-label={t('edu.hocPhi.findStudent')}
            placeholder={t('edu.hocPhi.findPlaceholder')}
            className='h-11 pl-10 pr-4 text-sm'
          />
          {props.search !== '' ? (
            <Suggestions search={props.search} onPick={props.onPick} />
          ) : null}
        </div>
      </div>
      {props.studentId !== '' ? (
        <Served
          key={`${props.studentId}:${props.reloadKey}`}
          studentId={Number(props.studentId)}
          onChanged={props.onChanged}
        />
      ) : (
        <div className='rounded-2xl border border-dashed bg-muted/10 p-10 text-center'>
          <Users className='mx-auto mb-2 h-10 w-10 text-muted-foreground opacity-50' />
          <p className='text-sm font-semibold'>{t('edu.hocPhi.noneChosen')}</p>
          <p className='mt-1 text-xs text-muted-foreground'>
            {t('edu.hocPhi.noneChosenHint')}
          </p>
        </div>
      )}
    </div>
  );
}

/** The students the search text finds, read on the server; a code typed in full opens its student at once. */
function Suggestions(props: {
  readonly search: string;
  readonly onPick: (hocVienId: string) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const found = usePagedRows('hocVien', {
    page: 1,
    search: props.search,
    searchFields: ['ma', 'hoTen'],
  });
  const classes = useRows('lop').loaded;
  const rows =
    found.loaded.state === 'ready' ? found.loaded.rows.slice(0, 8) : [];
  const exact = rows.filter(
    (row) => text(row.ma).toLowerCase() === props.search.toLowerCase(),
  );
  const { onPick } = props;
  const onlyId =
    found.loaded.state === 'ready' && exact.length === 1 && exact[0]
      ? String(exact[0].id)
      : '';
  useEffect(() => {
    if (onlyId !== '') onPick(onlyId);
  }, [onlyId, onPick]);
  if (found.loaded.state === 'loading' || rows.length === 0) {
    return found.loaded.state === 'ready' ? (
      <p className='mt-2 text-xs text-muted-foreground'>
        {t('edu.hocPhi.noMatch')}
      </p>
    ) : null;
  }
  const className = (id: unknown): string =>
    classes.state === 'ready'
      ? text(classes.rows.find((row) => row.id === id)?.ten) || '—'
      : '—';
  return (
    <ul className='absolute left-0 right-0 z-20 mt-1 divide-y overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg'>
      {rows.map((row) => (
        <li key={row.id}>
          <Button
            type='button'
            variant='ghost'
            onClick={() => props.onPick(String(row.id))}
            className='h-auto w-full justify-between rounded-none p-3 text-left font-normal hover:bg-muted/50'
          >
            <span>
              <span className='text-sm font-bold'>{text(row.hoTen)}</span>
              <span className='ml-2 font-mono text-xs text-muted-foreground'>
                ({text(row.ma)})
              </span>
              <span className='ml-2 text-xs text-muted-foreground'>
                · {className(row.lopId)}
              </span>
            </span>
            <span className='flex items-center gap-2'>
              <SessionBalanceBadge
                balance={
                  row.soBuoiConLai == null ? null : Number(row.soBuoiConLai)
                }
                size='sm'
              />
              <ArrowRight className='h-4 w-4 text-muted-foreground' />
            </span>
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** A package that can be sold: from the price list in force, or the built-in standard ones while it loads. */
interface SellPack {
  readonly soBuoi: number;
  readonly donGia: number;
  readonly tienSach: number;
}

function sellValues(pack: { soBuoi: number; donGia: number }): {
  soBuoi: string;
  donGia: string;
} {
  return { soBuoi: String(pack.soBuoi), donGia: String(pack.donGia) };
}

/**
 * Tuition of the package being sold, with the book money of a standard session count on its own line. With instalments
 * the book money is collected with the first payment; otherwise it is recorded on the book page once received.
 */
function SellSummary(props: {
  soBuoi: string;
  donGia: string;
  packs: readonly SellPack[];
  instalments: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const listed = props.packs.find(
    (pack) => pack.soBuoi === Number(props.soBuoi),
  );
  // A package on the price list is priced by the server from the list; a typed price counts only outside the list.
  const tuition = listed
    ? listed.soBuoi * listed.donGia
    : Number(props.soBuoi) * Number(props.donGia) || 0;
  const book = listed?.tienSach;
  const money = (amount: number) =>
    t('edu.common.money', { amount: formatMoney(amount) });
  return (
    <div className='space-y-1 rounded-lg bg-muted p-3 text-sm'>
      <div data-testid='sell-tuition'>
        {t('edu.hocPhi.sellTotal')}:{' '}
        <strong className='text-base text-primary'>{money(tuition)}</strong>
      </div>
      {book === undefined ? null : (
        <>
          <div data-testid='sell-book'>
            {t('edu.hocPhi.sellBook')}:{' '}
            <strong>{book ? money(book) : t('edu.hocPhi.sellBookFree')}</strong>
          </div>
          <div data-testid='sell-grand'>
            {t('edu.hocPhi.sellGrand')}:{' '}
            <strong>{money(tuition + book)}</strong>
          </div>
          {book ? (
            <p className='text-xs text-muted-foreground'>
              {t(
                props.instalments
                  ? 'edu.hocPhi.sellBookInPayment'
                  : 'edu.hocPhi.sellBookNote',
              )}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

/** The student being served: their packages, with "sell a package", "take a payment" and the VietQR code. */
function Served(props: {
  readonly studentId: number;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const { can: canSell } = useCan({
    resource: { type: 'composite', id: 'edu.goiHoc' },
    action: 'manage',
  });
  const { can: canPay } = useCan({
    resource: { type: 'composite', id: 'edu.thanhToan' },
    action: 'manage',
  });
  const priceList = useRequest<{
    bangGia: readonly {
      soBuoi: number;
      hocPhi: number;
      tienSach: number;
    }[];
  }>('/bangGia/hienHanh', {});
  const sellPacks: readonly SellPack[] =
    priceList.result.state === 'ready' && priceList.result.data.bangGia.length
      ? priceList.result.data.bangGia.map((price) => ({
          soBuoi: price.soBuoi,
          donGia: price.hocPhi / price.soBuoi,
          tienSach: price.tienSach,
        }))
      : STANDARD_PACKAGES;
  const student = useRequest<Row | null>('hocVien/findOne', {
    filter: { id: props.studentId },
  });
  const packs = usePagedRows('goiHoc', {
    page: 1,
    where: { hocVienId: props.studentId },
    descending: true,
  });
  const classes = useRows('lop').loaded;
  const [sell, setSell] = useState<{
    soBuoi: string;
    donGia: string;
    chiaDot?: boolean;
  }>();
  // A package of the list with book money is paid through instalments unless the person unticks it (V-04), so the
  // books reach the cash book with the payment.
  const inInstalments = (value: {
    soBuoi: string;
    chiaDot?: boolean;
  }): boolean =>
    value.chiaDot ??
    (sellPacks.find((pack) => pack.soBuoi === Number(value.soBuoi))?.tienSach ??
      0) > 0;
  const [pay, setPay] = useState<PayState>();
  const [qr, setQr] = useState<Qr | 'unset' | null>(null);
  const reload = (): void => {
    student.reload();
    packs.reload();
    props.onChanged();
  };

  const row = student.result.state === 'ready' ? student.result.data : null;
  if (student.result.state === 'loading')
    return (
      <p role='status' className='text-sm text-muted-foreground'>
        {t('edu.common.loading')}
      </p>
    );
  if (!row)
    return (
      <p role='alert' className='text-sm text-destructive'>
        {t('edu.hocVien.notFound')}
      </p>
    );
  const className =
    classes.state === 'ready'
      ? text(classes.rows.find((item) => item.id === row.lopId)?.ten) || '—'
      : '—';
  const packRows = packs.loaded.state === 'ready' ? packs.loaded.rows : [];

  const openQr = async (goiHocId: string): Promise<void> => {
    try {
      const answer = (await post(api, '/thanhToan/vietQr', {
        goiHocId: Number(goiHocId),
      })) as { data: Qr };
      setQr(answer.data);
    } catch {
      setQr('unset');
    }
  };

  return (
    <div className='flex flex-col gap-5'>
      <div className='flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-muted/30 p-5'>
        <div className='flex items-center gap-4'>
          <div className='flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-lg font-black text-primary-foreground shadow-sm'>
            {text(row.hoTen).charAt(0)}
          </div>
          <div>
            <div className='flex items-center gap-2'>
              <h3 className='text-lg font-bold'>{text(row.hoTen)}</h3>
              <span className='rounded bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground'>
                {text(row.ma)}
              </span>
            </div>
            <p className='mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
              {t('edu.hocVien.lop')}: <strong>{className}</strong>
              <SessionBalanceBadge
                balance={
                  row.soBuoiConLai == null ? null : Number(row.soBuoiConLai)
                }
                size='sm'
              />
            </p>
          </div>
        </div>
        <div className='flex items-center gap-2'>
          <Link
            to={`/hoc-vien/${row.id}`}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            {t('edu.hocPhi.openFile')}
          </Link>
          {canSell ? (
            <Button
              size='sm'
              onClick={() => setSell(sellValues(DEFAULT_PACKAGE))}
            >
              <DollarSign className='h-3.5 w-3.5' />
              {t('edu.hocPhi.sellNew')}
            </Button>
          ) : null}
        </div>
      </div>

      <div className='rounded-2xl border bg-card p-5 shadow-sm'>
        <h4 className='mb-3 flex items-center gap-2 border-b pb-2.5 text-sm font-bold'>
          <Wallet className='h-4 w-4 text-primary' />
          {t('edu.hocPhi.packagesTitle', { count: packRows.length })}
        </h4>
        {packs.loaded.state === 'loading' ? (
          <p className='py-6 text-center text-xs text-muted-foreground'>
            {t('edu.common.loading')}
          </p>
        ) : packRows.length === 0 ? (
          <p className='py-6 text-center text-xs text-muted-foreground'>
            {t('edu.hocPhi.noPackages')}
          </p>
        ) : (
          <div className='overflow-x-auto rounded-lg border'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('edu.hocVien.ngayMua')}</TableHead>
                  <TableHead className='text-center'>
                    {t('edu.hocPhi.sessions')}
                  </TableHead>
                  <TableHead className='text-right'>
                    {t('edu.hocVien.donGia')}
                  </TableHead>
                  <TableHead className='text-right'>
                    {t('edu.hocVien.thanhTien')}
                  </TableHead>
                  <TableHead className='text-right'>
                    {t('edu.common.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {packRows.map((pack) => (
                  <TableRow key={pack.id}>
                    <TableCell>{formatDay(pack.ngayMua)}</TableCell>
                    <TableCell className='text-center font-bold'>
                      {text(pack.soBuoi)}
                    </TableCell>
                    <TableCell className='text-right'>
                      {formatMoney(pack.donGia)}
                    </TableCell>
                    <TableCell className='text-right font-bold'>
                      {formatMoney(pack.thanhTien)}
                    </TableCell>
                    <TableCell className='text-right'>
                      <div className='flex items-center justify-end gap-2'>
                        <Button
                          size='sm'
                          variant='outline'
                          onClick={() => void openQr(String(pack.id))}
                        >
                          <QrCode className='h-3 w-3' />
                          {t('edu.hocPhi.qrShort')}
                        </Button>
                        {canPay ? (
                          <Button
                            size='sm'
                            onClick={() =>
                              setPay({
                                goiHocId: String(pack.id),
                                // The dialog fills in what is still owed.
                                soTien: '',
                                hinhThuc: 'chuyen_khoan',
                                noiDungCk: `HP ${text(row.ma)} ${text(pack.soBuoi)}B`,
                              })
                            }
                          >
                            {t('edu.hocPhi.collect')}
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {sell ? (
        <FormDialog
          open
          title={t('edu.hocPhi.sellTitle')}
          description={t('edu.hocPhi.forStudent', {
            name: text(row.hoTen),
            code: text(row.ma),
          })}
          onClose={() => setSell(undefined)}
          onSubmit={async () => {
            await post(api, '/goiHoc/taoMoi', {
              hocVienId: row.id,
              soBuoi: Number(sell.soBuoi),
              donGia: Number(sell.donGia),
              ngayMua: todayVn(),
              chiaDot: inInstalments(sell),
            });
            reload();
          }}
        >
          <div
            role='group'
            aria-label={t('edu.hocPhi.sellPresets')}
            className='grid grid-cols-3 gap-2'
          >
            {sellPacks.map((pack) => {
              const values = sellValues(pack);
              const selected =
                sell.soBuoi === values.soBuoi && sell.donGia === values.donGia;
              return (
                <Button
                  key={pack.soBuoi}
                  type='button'
                  variant={selected ? 'default' : 'outline'}
                  aria-pressed={selected}
                  onClick={() => setSell({ ...values, chiaDot: sell.chiaDot })}
                >
                  {t('edu.hocPhi.sellPreset', { count: pack.soBuoi })}
                </Button>
              );
            })}
          </div>
          <TextField
            id='sell-so-buoi'
            label={t('edu.hocPhi.sellSessions')}
            type='number'
            value={sell.soBuoi}
            required
            onChange={(soBuoi) => setSell({ ...sell, soBuoi })}
          />
          <TextField
            id='sell-don-gia'
            label={t('edu.hocPhi.sellPrice')}
            type='number'
            value={sell.donGia}
            required
            onChange={(donGia) => setSell({ ...sell, donGia })}
          />
          {Number(row.soBuoiConLai) < 0 ? (
            <p role='status' className='text-sm text-destructive'>
              {t('edu.hocPhi.sellOwes', { count: -Number(row.soBuoiConLai) })}
            </p>
          ) : null}
          <InstalmentCheckbox
            checked={inInstalments(sell)}
            onChange={(chiaDot) => setSell({ ...sell, chiaDot })}
          />
          <SellSummary
            soBuoi={sell.soBuoi}
            donGia={sell.donGia}
            packs={sellPacks}
            instalments={inInstalments(sell)}
          />
          {text(row.trangThai) === 'hoc_thu' ? (
            <EnrolTrialNotice studentId={row.id} onDone={reload} />
          ) : null}
        </FormDialog>
      ) : null}

      {pay ? (
        <PayDialog
          studentName={text(row.hoTen)}
          pay={pay}
          onChange={setPay}
          onClose={() => setPay(undefined)}
          onDone={reload}
          onQr={(goiHocId) => void openQr(goiHocId)}
        />
      ) : null}

      <Dialog open={qr !== null} onOpenChange={(open) => !open && setQr(null)}>
        <DialogContent className='max-w-md'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2'>
              <QrCode className='h-5 w-5 text-primary' />
              {t('edu.hocPhi.qr')}
            </DialogTitle>
            <DialogDescription>{t('edu.hocPhi.qrHint')}</DialogDescription>
          </DialogHeader>
          {qr === 'unset' ? (
            <p className='py-6 text-center text-sm text-destructive'>
              {t('edu.hocPhi.qrUnset')}
            </p>
          ) : qr ? (
            <div className='flex flex-col items-center gap-4 py-2'>
              <img
                src={qr.url}
                alt={t('edu.hocPhi.qr')}
                className='max-h-72 rounded-xl border shadow-md'
              />
              <div className='w-full space-y-1.5 rounded-xl bg-muted p-3 text-xs'>
                <div className='flex justify-between'>
                  <span className='text-muted-foreground'>
                    {t('edu.hocPhi.amount')}:
                  </span>
                  <span className='text-sm font-bold'>
                    {t('edu.common.money', { amount: formatMoney(qr.soTien) })}
                  </span>
                </div>
                <div className='flex justify-between'>
                  <span className='text-muted-foreground'>
                    {t('edu.hocPhi.content')}:
                  </span>
                  <span className='font-mono font-bold text-primary'>
                    {qr.noiDungCk}
                  </span>
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// --- Cash book -------------------------------------------------------------------------------------------------

/** The payments of one month (or all) with Table Views settings, filters, sort and CSV export. */
function CashBook(props: {
  readonly month: string;
  readonly canExport: boolean;
  readonly onMonth: (month: string) => void;
  readonly reloadKey: number;
}): ReactElement {
  const { t } = useTranslation();
  const all = props.month === 'all';
  const basePath = all
    ? 'thanhToan/bang'
    : `thanhToan/bang?thang=${encodeURIComponent(props.month)}`;

  const viewColumns = useMemo<readonly TableViewColumnSpec<Row>[]>(
    () => [
      { id: 'ngay', label: t('edu.hocPhi.paidOn') },
      {
        id: 'hocVienId',
        label: t('edu.hocVien.hoTen'),
        exportValue: (row) =>
          row.hocVienTen
            ? `${text(row.hocVienTen)} (${text(row.hocVienMa)})`
            : text(row.hocVienId),
      },
      { id: 'soTien', label: t('edu.hocPhi.amount') },
      {
        id: 'hinhThuc',
        label: t('edu.hocPhi.method'),
        options: [
          { value: 'chuyen_khoan', label: t('edu.hocPhi.transfer') },
          { value: 'tien_mat', label: t('edu.hocPhi.cash') },
        ],
      },
      { id: 'noiDungCk', label: t('edu.hocPhi.content') },
    ],
    [t],
  );

  const views = useTableViews<Row>({
    source: thanhToanTableSource,
    columns: viewColumns,
    defaultSort: [{ id: 'ngay', desc: true }],
    defaultPageSize: 20,
    export: props.canExport
      ? {
          path: basePath,
          fileName: `so-thu-chi-${props.month}.csv`,
        }
      : undefined,
  });

  const requestPath = listQuery(basePath, views.request);
  const { rows, total, listState, loading, reload } = useTableViewData<Row>(
    requestPath,
    {
      filtered: views.tableProps.filtered || !all,
      reloadKey: props.reloadKey,
    },
  );

  const columns: ColumnDef<Row>[] = [
    {
      id: 'ngay',
      accessorKey: 'ngay',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('edu.hocPhi.paidOn')} />
      ),
      cell: ({ row }) => formatDay(row.original.ngay),
    },
    {
      id: 'hocVienId',
      accessorKey: 'hocVienId',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('edu.hocVien.hoTen')} />
      ),
      cell: ({ row }) => (
        <RecordLink to={`/hoc-vien/${text(row.original.hocVienId)}`}>
          {row.original.hocVienTen
            ? `${text(row.original.hocVienTen)} (${text(row.original.hocVienMa)})`
            : t('edu.hocPhi.studentFallback', {
                id: text(row.original.hocVienId),
              })}
        </RecordLink>
      ),
    },
    {
      id: 'soTien',
      accessorKey: 'soTien',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('edu.hocPhi.amount')} />
      ),
      cell: ({ row }) => (
        <span className='tabular-nums font-semibold'>
          {formatMoney(row.original.soTien)}
        </span>
      ),
    },
    {
      id: 'hinhThuc',
      accessorKey: 'hinhThuc',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('edu.hocPhi.method')} />
      ),
      cell: ({ row }) => (
        <StatusBadge
          tone={row.original.hinhThuc === 'chuyen_khoan' ? 'info' : 'success'}
          size='sm'
        >
          {row.original.hinhThuc === 'chuyen_khoan'
            ? t('edu.hocPhi.transfer')
            : t('edu.hocPhi.cash')}
        </StatusBadge>
      ),
    },
    {
      id: 'noiDungCk',
      accessorKey: 'noiDungCk',
      enableSorting: false,
      header: t('edu.hocPhi.content'),
      cell: ({ row }) => text(row.original.noiDungCk) || '—',
    },
  ];

  const months = recentMonths(12);
  return (
    <div className='flex flex-col gap-5'>
      <div className='flex flex-wrap items-center gap-3'>
        <FilterSelect
          label={t('edu.hocPhi.month')}
          value={props.month}
          allValue='all'
          allLabel={t('edu.hocPhi.allMonths')}
          options={(months.includes(props.month) || all
            ? months
            : [props.month, ...months]
          ).map((month) => ({ value: month, label: month }))}
          onChange={props.onMonth}
        />
        <span className='text-xs text-muted-foreground'>
          {t('edu.hocPhi.paymentsCount', { count: total })}
        </span>
      </div>
      {all ? null : <MonthTotal month={props.month} />}
      <DataTable
        columns={columns}
        data={rows}
        rowCount={total}
        listState={listState}
        loading={loading}
        loadingIdentity={requestPath}
        onRetry={reload}
        getRowId={(row) => String(row.id)}
        getColumnLabel={(col) =>
          views.tableProps.views.labelOf(col.id) ??
          views.tableProps.views.nameOf(col.id)
        }
        showSelectedCount={false}
        emptyMessage={t('edu.hocPhi.noPayments')}
        {...views.tableProps}
      />
    </div>
  );
}

/** Revenue of the month from the revenue report, which has the same grant as the payments themselves. */
function MonthTotal({
  month,
}: {
  readonly month: string;
}): ReactElement | null {
  const { t } = useTranslation();
  const report = useRequest<{ rows: { doanhThu: number; soKhoan: number }[] }>(
    '/baoCao/xem',
    { loai: 'doanhThu', tuThang: month, denThang: month },
  );
  if (report.result.state !== 'ready') return null;
  const rows = report.result.data.rows;
  const total = rows.reduce((sum, row) => sum + Number(row.doanhThu), 0);
  const count = rows.reduce((sum, row) => sum + Number(row.soKhoan), 0);
  return (
    <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
      <Card className='border-primary/20 bg-primary/5 shadow-sm'>
        <CardHeader className='pb-2'>
          <CardTitle className='text-xs font-bold uppercase tracking-wider text-muted-foreground'>
            {t('edu.hocPhi.monthTotal', { month })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-black text-primary'>
            {t('edu.common.money', { amount: formatMoney(total) })}
          </div>
        </CardContent>
      </Card>
      <Card className='shadow-sm'>
        <CardHeader className='pb-2'>
          <CardTitle className='text-xs font-bold uppercase tracking-wider text-muted-foreground'>
            {t('edu.hocPhi.monthCount')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold'>{count}</div>
        </CardContent>
      </Card>
    </div>
  );
}

// --- Who has to pay next -------------------------------------------------------------------------------------------

/** "Told on 19/11" or "Not told": the mark of the term the student is on, as the server worked it out. */
function ToldBadge({ mark }: { readonly mark: unknown }): ReactElement {
  const { t } = useTranslation();
  const day =
    mark && typeof mark === 'object' && 'ngay' in mark ? text(mark.ngay) : '';
  return day ? (
    <StatusBadge tone='success' size='sm'>
      {t('edu.phieuBao.told.on', { date: formatDayVn(day).slice(0, 5) })}
    </StatusBadge>
  ) : (
    <StatusBadge tone='neutral' size='sm'>
      {t('edu.phieuBao.told.chua_bao')}
    </StatusBadge>
  );
}

/**
 * The students who are studying and have `nguong` sessions left or fewer (or owe sessions): the same students the home
 * page warns about and the audit page counts, filtered, sorted and paged by the server (`/soDu/canThu/bang`).
 */
function NeedToPay(props: {
  readonly told: ToldFilter;
  readonly onTold: (told: string) => void;
  readonly reloadKey: number;
  readonly onServe: (hocVienId: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const classes = useRows('lop').loaded;
  const classRows = useMemo(
    () => (classes.state === 'ready' ? classes.rows : []),
    [classes],
  );
  const className = (id: unknown): string =>
    text(classRows.find((row) => row.id === id)?.ten) || '—';
  // Whether this person sees "was the parent told" is learnt from the answer; a told filter implies they do.
  const [seesTold, setSeesTold] = useState(false);
  const showsTold = seesTold || props.told !== '';

  const viewColumns = useMemo<readonly TableViewColumnSpec<Row>[]>(
    () => [
      { id: 'ma', label: t('edu.hocVien.ma') },
      { id: 'hoTen', label: t('edu.hocVien.hoTen') },
      {
        id: 'lopId',
        label: t('edu.hocVien.lop'),
        options: classRows.map((row) => ({
          value: String(row.id),
          label: text(row.ten),
        })),
      },
      { id: 'soBuoiConLai', label: t('edu.diemDanh.balance') },
      { id: 'ngayHetBuoi', label: t('edu.hocPhi.canThuCol.ngayHetBuoi') },
      ...(showsTold
        ? [{ id: 'daBao', label: t('edu.phieuBao.told.column') }]
        : []),
    ],
    [classRows, showsTold, t],
  );
  const views = useTableViews<Row>({
    source: canThuTableSource,
    columns: viewColumns,
    defaultSort: [{ id: 'soBuoiConLai', desc: false }],
    defaultPageSize: 20,
  });
  const requestPath = listQuery(
    props.told === ''
      ? 'soDu/canThu/bang'
      : `soDu/canThu/bang?bao=${props.told}`,
    views.request,
  );
  const { rows, total, summary, listState, loading, reload } =
    useTableViewData<Row>(requestPath, {
      // The "told" filter is left out so an empty answer says what it means (`edu.phieuBao.told.empty`).
      filtered: views.tableProps.filtered,
      reloadKey: props.reloadKey,
    });
  // Notices for many students at once (D1-11): who collects tuition selects rows of this page.
  const { can: canMark } = useCan({
    resource: { type: 'composite', id: 'edu.thanhToan' },
    action: 'manage',
  });
  const [bulk, setBulk] = useState<readonly BulkStudent[] | null>(null);
  const marksSent = summary?.coBaoPhuHuynh === 1;
  // Adjusted during render: the column set follows the latest answer.
  if (summary && marksSent !== seesTold) setSeesTold(marksSent);

  const header =
    (title: string): ColumnDef<Row>['header'] =>
    ({ column }) => <DataTableColumnHeader column={column} title={title} />;
  const columns: ColumnDef<Row>[] = [
    ...(canMark
      ? [
          {
            id: 'select',
            enableSorting: false,
            enableHiding: false,
            header: ({ table }) => (
              <Checkbox
                aria-label={t('edu.phieuBao.bulk.selectPage')}
                checked={table.getIsAllPageRowsSelected()}
                indeterminate={table.getIsSomePageRowsSelected()}
                onCheckedChange={(checked) =>
                  table.toggleAllPageRowsSelected(checked === true)
                }
              />
            ),
            cell: ({ row }) => (
              <Checkbox
                aria-label={t('edu.phieuBao.bulk.select', {
                  name: text(row.original.hoTen),
                })}
                checked={row.getIsSelected()}
                onCheckedChange={(checked) =>
                  row.toggleSelected(checked === true)
                }
              />
            ),
          } satisfies ColumnDef<Row>,
        ]
      : []),
    {
      id: 'ma',
      accessorKey: 'ma',
      enableHiding: false,
      header: header(t('edu.hocVien.ma')),
      cell: ({ row }) => (
        <span className='font-mono font-bold'>{text(row.original.ma)}</span>
      ),
    },
    {
      id: 'hoTen',
      accessorKey: 'hoTen',
      header: header(t('edu.hocVien.hoTen')),
      cell: ({ row }) => (
        <RecordLink to={`/hoc-vien/${row.original.id}`}>
          {text(row.original.hoTen)}
        </RecordLink>
      ),
    },
    {
      id: 'lopId',
      accessorKey: 'lopId',
      enableSorting: false,
      header: t('edu.hocVien.lop'),
      cell: ({ row }) => className(row.original.lopId),
    },
    {
      id: 'soBuoiConLai',
      accessorKey: 'soBuoiConLai',
      header: header(t('edu.diemDanh.balance')),
      cell: ({ row }) => (
        <SessionBalanceBadge
          balance={Number(row.original.soBuoiConLai)}
          size='sm'
        />
      ),
    },
    {
      id: 'ngayHetBuoi',
      accessorKey: 'ngayHetBuoi',
      enableSorting: false,
      header: t('edu.hocPhi.canThuCol.ngayHetBuoi'),
      cell: ({ row }) => {
        const day = row.original.ngayHetBuoi;
        if (typeof day === 'string' && day !== '') return formatDayVn(day);
        const why = text(row.original.trangThaiDuBao);
        if (why === 'qua_han') return t('edu.duBao.overdue');
        if (why === 'khong_lich') return t('edu.duBao.runOut.khongLich');
        return why === 'xa' ? t('edu.duBao.runOut.xa') : '—';
      },
    } satisfies ColumnDef<Row>,
    ...(showsTold
      ? [
          {
            id: 'daBao',
            accessorKey: 'daBao',
            enableSorting: false,
            header: t('edu.phieuBao.told.column'),
            cell: ({ row }) => <ToldBadge mark={row.original.daBao} />,
          } satisfies ColumnDef<Row>,
        ]
      : []),
    {
      id: 'actions',
      enableSorting: false,
      enableHiding: false,
      header: () => <span className='sr-only'>{t('edu.common.actions')}</span>,
      cell: ({ row }) => (
        <RowActions
          label={`${t('edu.common.actions')}: ${text(row.original.hoTen)}`}
          exposed={['collect']}
          actions={[
            {
              key: 'collect',
              label: t('edu.hocPhi.collectNow'),
              onClick: () => props.onServe(String(row.original.id)),
            },
            // The notice of the term in use, ready to send to the parent (the student file opens it).
            {
              key: 'notice',
              label: t('edu.phieuBao.link'),
              render: (
                <Link
                  to={`/hoc-vien/${row.original.id}?tab=hoc-phi&phieu=hien-tai`}
                />
              ),
            },
            {
              key: 'file',
              label: t('edu.hocPhi.openFile'),
              render: <Link to={`/hoc-vien/${row.original.id}?tab=hoc-phi`} />,
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className='rounded-2xl border bg-card p-5 shadow-sm'>
      <div className='mb-3 flex flex-wrap items-start justify-between gap-3 border-b pb-2.5'>
        <div>
          <h3 className='flex items-center gap-2 text-sm font-bold'>
            <BadgeAlert className='h-4 w-4 text-primary' />
            {t('edu.hocPhi.canThuTitle', { count: total })}
          </h3>
          {summary ? (
            <p className='mt-0.5 text-xs text-muted-foreground'>
              {t('edu.hocPhi.canThuHint', { count: summary.nguong })}
              {summary.coLichNghi === 0
                ? ` ${t('edu.hocPhi.canThuNoHoliday')}`
                : ''}
            </p>
          ) : null}
        </div>
        {showsTold ? (
          <FilterSelect
            label={t('edu.phieuBao.told.column')}
            value={props.told}
            onChange={props.onTold}
            allLabel={t('edu.phieuBao.told.all')}
            options={TOLD_FILTERS.map((value) => ({
              value,
              label: t(`edu.phieuBao.told.${value}`),
            }))}
          />
        ) : null}
      </div>
      <DataTable
        columns={columns}
        data={rows}
        rowCount={total}
        listState={listState}
        loading={loading}
        loadingIdentity={requestPath}
        onRetry={reload}
        getRowId={(row) => String(row.id)}
        getColumnLabel={(col) =>
          views.tableProps.views.labelOf(col.id) ??
          views.tableProps.views.nameOf(col.id)
        }
        showSelectedCount={false}
        toolbar={(table) => {
          const selected = table.getSelectedRowModel().rows.map((row) => ({
            id: Number(row.original.id),
            hoTen: text(row.original.hoTen),
          }));
          return canMark && selected.length > 0 ? (
            <Button
              size='sm'
              disabled={selected.length > MAX_BULK_NOTICES}
              title={
                selected.length > MAX_BULK_NOTICES
                  ? t('edu.phieuBao.bulk.tooMany', { max: MAX_BULK_NOTICES })
                  : undefined
              }
              onClick={() => setBulk(selected)}
            >
              <Send className='h-3 w-3' />
              {t('edu.phieuBao.bulk.button', { count: selected.length })}
            </Button>
          ) : null;
        }}
        emptyMessage={
          props.told === ''
            ? t('edu.hocPhi.canThuEmpty')
            : t('edu.phieuBao.told.empty')
        }
        {...views.tableProps}
      />
      {bulk ? (
        <BulkNoticeDialog
          students={bulk}
          onClose={() => setBulk(null)}
          onChanged={reload}
        />
      ) : null}
    </div>
  );
}
