import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  CheckCircle2,
  Clock,
  Kanban,
  LayoutList,
  MessageCircle,
  Phone,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { useEffect, useState, type ReactElement } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { Card, CardContent } from '#components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';

import { LY_DO_KHONG_CHOT } from '../../../shared/edu-hoc-thu.js';
import {
  LIEN_HE_OPEN_STATUSES,
  LIEN_HE_STATUSES,
  isOpenLienHe,
} from '../../../shared/edu-lien-he-status.js';
import { InitialsAvatar } from './edu-ui-parts.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { GenericImportDialog } from './generic-import-dialog.js';
import { TrialActions } from './hoc-thu/hen-hoc-thu.js';
import {
  createOne,
  post,
  text,
  todayVn,
  updateOne,
  useErrorMessage,
  useListState,
  usePagedRows,
  useRows,
  type Row,
} from './kit.js';
import { LeadPoolControls } from './kho-lead.js';
import { useLeadOwners } from './kho-lead-nguoi.js';
import { ListPage } from './list-page.js';
import { CareLogButton } from './tuong-tac/cham-soc.js';
import { useLienHeCounts } from './tuyen-sinh-counts.js';
import { ContactTimelineButton } from './tuyen-sinh-dong-thoi-gian.js';
import { ContactTaskButton } from './viec-lien-he.js';
import { ReferrerField } from './tuyen-sinh-gioi-thieu.js';
import { SamePhoneNotice } from './tuyen-sinh-trung-so.js';

const STATUSES = LIEN_HE_STATUSES;

interface Form {
  id?: number;
  hoTen: string;
  soDienThoai: string;
  coSoId: string;
  kenh: string;
  gioiThieuPhuHuynhId: string;
  ngayNhac: string;
  ghiChu: string;
}

const CHANNEL_TONES: Record<
  string,
  'neutral' | 'info' | 'warning' | 'success'
> = {
  facebook: 'info',
  fb: 'info',
  zalo: 'info',
  gioi_thieu: 'success',
  vang_lai: 'warning',
  website: 'success',
};

function channelBadge(channel: string): ReactElement {
  const normalized = channel.toLowerCase().trim();
  return (
    <StatusBadge tone={CHANNEL_TONES[normalized] ?? 'neutral'}>
      {channel}
    </StatusBadge>
  );
}

/**
 * Modern CRM Admissions & Leads Pipeline with Kanban board and Table views.
 */
export default function TuyenSinhPage(): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const api = useApiClient();
  const list = useListState();
  // `?tim=` opens the board already filtered (the task list links a task to its contact this way).
  const [urlParams] = useSearchParams();
  const initialSearch = urlParams.get('tim') ?? '';
  useEffect(() => {
    if (initialSearch) list.setSearch(initialSearch);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- applies the address once, when the page opens
  }, []);
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [poolOnly, setPoolOnly] = useState(false);

  const [countsVersion, setCountsVersion] = useState(0);
  const {
    loaded,
    total,
    reload: reloadPage,
  } = usePagedRows('lienHe', {
    page: list.page,
    search: list.applied,
    searchFields: ['hoTen', 'soDienThoai'],
    descending: true,
    // "Nobody has it" (G5): open contacts with no person in charge.
    ...(poolOnly
      ? {
          whereEmptyText: ['nguoiPhuTrachId'],
          whereIn: { trangThai: [...LIEN_HE_OPEN_STATUSES] },
        }
      : {}),
  });
  const [ownerVersion, setOwnerVersion] = useState(0);
  const reload = (): void => {
    reloadPage();
    setCountsVersion((value) => value + 1);
    setOwnerVersion((value) => value + 1);
  };
  const counts = useLienHeCounts(list.applied, countsVersion, poolOnly);
  const owners = useLeadOwners(
    loaded.state === 'ready' ? loaded.rows.map((row) => row.id) : [],
    ownerVersion,
  );
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.tuyenSinh' },
    action: 'manage',
  });
  const { can: canAnonymise } = useCan({
    resource: { type: 'composite', id: 'edu.hocThu' },
    action: 'manage',
  });
  const branches = useRows('coSo');
  const branchRows =
    branches.loaded.state === 'ready' ? branches.loaded.rows : [];
  const [form, setForm] = useState<Form>();
  const [removing, setRemoving] = useState<number>();
  const [purging, setPurging] = useState(false);
  const [crmOpen, setCrmOpen] = useState(false);
  const [putOff, setPutOff] = useState<{ row: Row; ngayNhac: string }>();
  const [lost, setLost] = useState<{ row: Row; lyDo: string }>();
  const [moveError, setMoveError] = useState<string>();
  const errorMessage = useErrorMessage();
  const today = todayVn();

  const blank = (): Form => ({
    hoTen: '',
    soDienThoai: '',
    coSoId: branchRows.length === 1 ? String(branchRows[0]?.id) : '',
    kenh: '',
    gioiThieuPhuHuynhId: '',
    ngayNhac: '',
    ghiChu: '',
  });

  const branchName = (id: unknown): string =>
    text(branchRows.find((b) => b.id === Number(id))?.ten ?? '');

  const rows = loaded.state === 'ready' ? loaded.rows : [];
  const moiRows = rows.filter((r) => r.trangThai === 'moi' || !r.trangThai);
  const dangChamSocRows = rows.filter((r) => r.trangThai === 'dang_cham_soc');
  const henHocThuRows = rows.filter((r) => r.trangThai === 'hen_hoc_thu');
  const daChotRows = rows.filter((r) => r.trangThai === 'da_chot');
  const khongChotRows = rows.filter((r) => r.trangThai === 'khong_chot');

  const updateLeadStatus = async (
    id: number,
    trangThai: string,
  ): Promise<void> => {
    setMoveError(undefined);
    try {
      await post(api, '/lienHe/doiTrangThai', { id, trangThai });
      reload();
    } catch (cause) {
      setMoveError(errorMessage(cause));
    }
  };

  const enrol = (row: Row): void => {
    // A contact with a trial child is enrolled from that child's file: making another one would copy the child.
    if (row.hocVienId != null && row.trangThai !== 'da_chot') {
      void navigate(`/hoc-vien/${text(row.hocVienId)}`);
      return;
    }
    const params = new URLSearchParams({
      action: 'create',
      lienHeId: String(row.id),
      coSoId: text(row.coSoId),
      parentName: text(row.hoTen),
      parentPhone: text(row.soDienThoai),
    });
    void navigate(`/hoc-vien?${params.toString()}`);
  };

  const COLUMN_TONES: Record<
    (typeof STATUSES)[number],
    { tone: string; badgeTone: 'neutral' | 'info' | 'warning' | 'success' }
  > = {
    moi: {
      tone: 'border-blue-500/30 bg-blue-500/5',
      badgeTone: 'info',
    },
    dang_cham_soc: {
      tone: 'border-amber-500/30 bg-amber-500/5',
      badgeTone: 'warning',
    },
    hen_hoc_thu: {
      tone: 'border-violet-500/30 bg-violet-500/5',
      badgeTone: 'info',
    },
    da_chot: {
      tone: 'border-emerald-500/30 bg-emerald-500/5',
      badgeTone: 'success',
    },
    khong_chot: {
      tone: 'border-muted bg-muted/20',
      badgeTone: 'neutral',
    },
  };
  const rowsOf: Record<(typeof STATUSES)[number], typeof rows> = {
    moi: moiRows,
    dang_cham_soc: dangChamSocRows,
    hen_hoc_thu: henHocThuRows,
    da_chot: daChotRows,
    khong_chot: khongChotRows,
  };
  // The figure of a column is the server's count of the whole list; the cards are those of the page on the screen.
  const kanbanColumns = STATUSES.map((status) => ({
    id: status,
    title: t(`edu.tuyenSinh.board.${status}`),
    count: counts?.[status] ?? rowsOf[status].length,
    rows: rowsOf[status],
    ...COLUMN_TONES[status],
  }));
  const countOf = (status: (typeof STATUSES)[number]): number =>
    counts?.[status] ?? rowsOf[status].length;

  return (
    <>
      <ListPage
        title={t('edu.tuyenSinh.title')}
        description={t('edu.tuyenSinh.description')}
        emptyTitle={t('edu.tuyenSinh.empty')}
        emptyHint={t('edu.tuyenSinh.emptyHint')}
        loaded={loaded}
        onRetry={reload}
        metrics={[
          {
            label: t('edu.tuyenSinh.metric.total'),
            value: total,
            sub: t('edu.tuyenSinh.metric.totalSub'),
            icon: Users,
            tone: 'primary',
          },
          {
            label: t('edu.tuyenSinh.metric.moi'),
            value: countOf('moi'),
            sub: t('edu.tuyenSinh.metric.moiSub'),
            icon: Clock,
            tone: 'info',
          },
          {
            label: t('edu.tuyenSinh.metric.dangChamSoc'),
            value: countOf('dang_cham_soc'),
            sub: t('edu.tuyenSinh.metric.dangChamSocSub'),
            icon: MessageCircle,
            tone: 'warning',
          },
          {
            label: t('edu.tuyenSinh.metric.daChot'),
            value: countOf('da_chot'),
            sub: t('edu.tuyenSinh.metric.daChotSub'),
            icon: CheckCircle2,
            tone: 'success',
          },
        ]}
        filterControls={
          <div className='flex items-center gap-2'>
            <Button
              size='sm'
              variant={poolOnly ? 'secondary' : 'outline'}
              className='h-9 text-xs'
              aria-pressed={poolOnly}
              onClick={() => {
                setPoolOnly((value) => !value);
                list.setPage(1);
              }}
            >
              {t('edu.khoLead.loc')}
            </Button>
            <div className='flex items-center gap-1 rounded-lg border p-1'>
              <Button
                size='sm'
                variant={viewMode === 'kanban' ? 'secondary' : 'ghost'}
                className='h-7 gap-1.5 px-2.5 text-xs'
                onClick={() => setViewMode('kanban')}
              >
                <Kanban className='h-3.5 w-3.5' />
                <span>{t('edu.tuyenSinh.view.board')}</span>
              </Button>
              <Button
                size='sm'
                variant={viewMode === 'table' ? 'secondary' : 'ghost'}
                className='h-7 gap-1.5 px-2.5 text-xs'
                onClick={() => setViewMode('table')}
              >
                <LayoutList className='h-3.5 w-3.5' />
                <span>{t('edu.tuyenSinh.view.table')}</span>
              </Button>
            </div>
          </div>
        }
        actions={
          <div className='flex items-center gap-2'>
            <GenericImportDialog
              entity='tuyenSinh'
              title={t('edu.tuyenSinh.importTitle')}
              buttonLabel={t('edu.tuyenSinh.importButton')}
              onSuccess={reload}
            />
            {canManage ? (
              <div className='flex items-center gap-2'>
                <Button
                  variant='outline'
                  size='sm'
                  onClick={() => setCrmOpen(true)}
                  className='gap-1.5'
                >
                  🔗 {t('edu.tuyenSinh.crmButton')}
                </Button>
                <Button
                  variant='outline'
                  size='sm'
                  onClick={() => setPurging(true)}
                >
                  {t('edu.tuyenSinh.purge')}
                </Button>
                <Button
                  size='sm'
                  onClick={() => setForm(blank())}
                  className='gap-1.5'
                >
                  <Plus className='h-4 w-4' />
                  <span>{t('edu.tuyenSinh.new')}</span>
                </Button>
              </div>
            ) : null}
          </div>
        }
        paging={{ page: list.page, total, onPage: list.setPage }}
        search={{
          value: list.search,
          label: t('edu.common.search'),
          onChange: list.setSearch,
        }}
        columns={[
          { key: 'hoTen', label: t('edu.tuyenSinh.hoTen') },
          { key: 'soDienThoai', label: t('edu.tuyenSinh.soDienThoai') },
          {
            key: 'coSoId',
            label: t('edu.tuyenSinh.coSo'),
            render: (row) => branchName(row.coSoId),
          },
          {
            key: 'kenh',
            label: t('edu.tuyenSinh.kenh'),
            render: (row) => (row.kenh ? channelBadge(text(row.kenh)) : '–'),
          },
          {
            key: 'nguon',
            label: t('edu.tuyenSinh.colNguon'),
            render: (row) => {
              const source = text(row.nguon);
              if (!source) return '–';
              const campaign = text(row.utmCampaign);
              const label = t(`edu.tuyenSinh.nguonValue.${source}`);
              return campaign ? `${label} · ${campaign}` : label;
            },
          },
          {
            key: 'trangThai',
            label: t('edu.tuyenSinh.trangThai'),
            render: (row) => (
              <StatusBadge
                tone={
                  row.trangThai === 'da_chot'
                    ? 'success'
                    : row.trangThai === 'khong_chot'
                      ? 'neutral'
                      : 'warning'
                }
              >
                {t(`edu.status.${text(row.trangThai)}`)}
              </StatusBadge>
            ),
          },
          {
            key: 'ngayNhac',
            label: t('edu.tuyenSinh.ngayNhac'),
            render: (row) => {
              const day = text(row.ngayNhac);
              const open = isOpenLienHe(row.trangThai);
              return day && open && day <= today ? (
                <StatusBadge tone='warning'>{day}</StatusBadge>
              ) : (
                day
              );
            },
          },
          { key: 'ghiChu', label: t('edu.tuyenSinh.ghiChu') },
        ]}
        rowActions={
          canManage
            ? (row) => (
                <div className='flex items-center justify-end gap-1.5'>
                  <Button
                    size='sm'
                    variant='outline'
                    className='h-7 text-xs text-primary'
                    onClick={() => enrol(row)}
                  >
                    {t('edu.tuyenSinh.ghiDanh')}
                  </Button>
                  <Button
                    size='sm'
                    variant='outline'
                    className='h-7 text-xs'
                    onClick={() =>
                      setForm({
                        id: row.id,
                        hoTen: text(row.hoTen),
                        soDienThoai: text(row.soDienThoai),
                        coSoId: text(row.coSoId),
                        kenh: text(row.kenh),
                        gioiThieuPhuHuynhId: text(row.gioiThieuPhuHuynhId),
                        ngayNhac: text(row.ngayNhac),
                        ghiChu: text(row.ghiChu),
                      })
                    }
                  >
                    {t('edu.tuyenSinh.edit')}
                  </Button>
                  <Button
                    size='sm'
                    variant='ghost'
                    className='h-7 px-2 text-xs text-destructive hover:text-destructive'
                    onClick={() => setRemoving(row.id)}
                  >
                    <Trash2 className='h-3.5 w-3.5' />
                  </Button>
                </div>
              )
            : undefined
        }
      />

      {/* Kanban Board View Rendered When viewMode === 'kanban' */}
      {viewMode === 'kanban' && loaded.state === 'ready' && (
        <div className='mt-6 overflow-x-auto pb-4'>
          {moveError ? (
            <p role='alert' className='mb-3 text-sm text-destructive'>
              {moveError}
            </p>
          ) : null}
          <div className='grid min-w-[1100px] grid-cols-5 gap-4'>
            {kanbanColumns.map((col) => (
              <div
                key={col.id}
                className={`flex flex-col rounded-xl border p-3.5 ${col.tone}`}
              >
                <div className='mb-3 flex items-center justify-between'>
                  <span className='text-xs font-semibold uppercase tracking-wider text-foreground'>
                    {col.title}
                  </span>
                  <StatusBadge
                    tone={col.badgeTone}
                    className='px-2 py-0 text-xs font-bold'
                  >
                    {col.count}
                  </StatusBadge>
                </div>

                {col.count > col.rows.length && col.rows.length > 0 ? (
                  <p className='mb-2 text-xs text-muted-foreground'>
                    {t('edu.tuyenSinh.board.partial', {
                      shown: col.rows.length,
                      total: col.count,
                    })}
                  </p>
                ) : null}
                <div className='flex flex-1 flex-col gap-3'>
                  {col.rows.length === 0 ? (
                    <div className='flex flex-1 items-center justify-center rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground'>
                      {t('edu.tuyenSinh.board.empty')}
                    </div>
                  ) : (
                    col.rows.map((row) => {
                      const phone = text(row.soDienThoai);
                      const cleanPhone = phone.replace(/\D/g, '');
                      const isReminderDue =
                        text(row.ngayNhac) &&
                        isOpenLienHe(row.trangThai) &&
                        text(row.ngayNhac) <= today;

                      return (
                        // ui-component-exception: Kanban pipeline card inside status columns; DataTable renders one flat record list and cannot lay out cards grouped into per-status columns
                        <Card
                          key={row.id}
                          className='group relative bg-card shadow-2xs transition-all hover:border-primary/50 hover:shadow-xs'
                        >
                          <CardContent className='space-y-2.5 p-3.5'>
                            <div className='flex items-start justify-between gap-2'>
                              <div className='flex items-center gap-2'>
                                <InitialsAvatar
                                  name={text(row.hoTen)}
                                  size='sm'
                                />
                                <span className='font-semibold text-foreground'>
                                  {text(row.hoTen)}
                                </span>
                              </div>
                              {row.kenh ? channelBadge(text(row.kenh)) : null}
                            </div>

                            {/* Phone & Instant Contact Buttons */}
                            <div className='flex items-center justify-between gap-2 rounded-md bg-muted/50 px-2 py-1.5 text-xs'>
                              <span className='font-mono text-muted-foreground'>
                                {phone}
                              </span>
                              <div className='flex items-center gap-1'>
                                {phone ? (
                                  <>
                                    <a
                                      href={`tel:${phone}`}
                                      className='rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-primary'
                                      title={t('edu.tuyenSinh.call')}
                                    >
                                      <Phone className='h-3.5 w-3.5' />
                                    </a>
                                    <a
                                      href={`https://zalo.me/${cleanPhone}`}
                                      target='_blank'
                                      rel='noopener noreferrer'
                                      className='rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-primary'
                                      title={t('edu.tuyenSinh.zalo')}
                                    >
                                      <MessageCircle className='h-3.5 w-3.5' />
                                    </a>
                                  </>
                                ) : null}
                              </div>
                            </div>

                            {/* Campus and Reminder Date */}
                            <div className='flex items-center justify-between text-xs text-muted-foreground'>
                              <span>
                                {branchName(row.coSoId) ||
                                  t('edu.tuyenSinh.branchFallback')}
                              </span>
                              {text(row.ngayNhac) ? (
                                <span
                                  className={
                                    isReminderDue
                                      ? 'font-medium text-(--status-warning)'
                                      : ''
                                  }
                                >
                                  📅 {text(row.ngayNhac)}
                                </span>
                              ) : null}
                            </div>

                            {col.id === 'khong_chot' ? (
                              <p className='text-xs text-muted-foreground'>
                                {text(row.lyDoKhongChot)
                                  ? t(
                                      `edu.hocThu.lyDo.${text(row.lyDoKhongChot)}`,
                                    )
                                  : t('edu.tuyenSinh.lostUnknown')}
                              </p>
                            ) : null}

                            {/* Note preview if any */}
                            {row.ghiChu ? (
                              <p className='line-clamp-2 text-xs text-muted-foreground'>
                                {text(row.ghiChu)}
                              </p>
                            ) : null}

                            <CareLogButton
                              subject={{ lienHeId: Number(row.id) }}
                              name={text(row.hoTen)}
                            />

                            <ContactTimelineButton
                              lienHeId={Number(row.id)}
                              name={text(row.hoTen)}
                            />

                            <ContactTaskButton lienHeId={Number(row.id)} />

                            <LeadPoolControls
                              lienHeId={Number(row.id)}
                              status={text(row.trangThai) || 'moi'}
                              owner={owners.get(Number(row.id))}
                              onChanged={reload}
                            />

                            <TrialActions contact={row} onChanged={reload} />

                            {/* Quick pipeline move & action buttons */}
                            {canManage ? (
                              <div className='flex items-center justify-between border-t pt-2.5'>
                                <Button
                                  size='sm'
                                  variant='ghost'
                                  className='h-6 px-1.5 text-xs text-primary'
                                  onClick={() => enrol(row)}
                                >
                                  {t('edu.tuyenSinh.board.enroll')}
                                </Button>

                                <div className='flex flex-wrap items-center justify-end gap-1'>
                                  {isOpenLienHe(col.id) ? (
                                    <>
                                      <Button
                                        size='sm'
                                        variant='ghost'
                                        className='h-6 px-1.5 text-xs text-muted-foreground'
                                        onClick={() =>
                                          setPutOff({
                                            row,
                                            ngayNhac: '',
                                          })
                                        }
                                      >
                                        {t('edu.tuyenSinh.move.later')}
                                      </Button>
                                      <Button
                                        size='sm'
                                        variant='ghost'
                                        className='h-6 px-1.5 text-xs text-muted-foreground'
                                        onClick={() =>
                                          setLost({ row, lyDo: '' })
                                        }
                                      >
                                        {t('edu.tuyenSinh.move.lost')}
                                      </Button>
                                    </>
                                  ) : null}
                                  {col.id === 'moi' ? (
                                    <Button
                                      size='sm'
                                      variant='outline'
                                      className='h-6 px-2 text-xs'
                                      onClick={() =>
                                        void updateLeadStatus(
                                          row.id,
                                          'dang_cham_soc',
                                        )
                                      }
                                    >
                                      {t('edu.tuyenSinh.move.advise')}
                                    </Button>
                                  ) : col.id === 'dang_cham_soc' ||
                                    col.id === 'hen_hoc_thu' ? (
                                    <Button
                                      size='sm'
                                      variant='outline'
                                      className='h-6 px-2 text-xs text-(--status-success)'
                                      onClick={() =>
                                        void updateLeadStatus(row.id, 'da_chot')
                                      }
                                    >
                                      {t('edu.tuyenSinh.move.close')}
                                    </Button>
                                  ) : (
                                    <Button
                                      size='sm'
                                      variant='ghost'
                                      className='h-6 px-1.5 text-xs'
                                      onClick={() =>
                                        void updateLeadStatus(
                                          row.id,
                                          'dang_cham_soc',
                                        )
                                      }
                                    >
                                      {t('edu.tuyenSinh.move.reopen')}
                                    </Button>
                                  )}
                                </div>
                              </div>
                            ) : null}
                          </CardContent>
                        </Card>
                      );
                    })
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {form ? (
        <FormDialog
          open
          title={form.id ? t('edu.tuyenSinh.edit') : t('edu.tuyenSinh.new')}
          onClose={() => setForm(undefined)}
          onSubmit={async () => {
            const payload = {
              hoTen: form.hoTen.trim(),
              soDienThoai: form.soDienThoai.trim(),
              coSoId: form.coSoId ? Number(form.coSoId) : null,
              kenh: form.kenh.trim() || null,
              gioiThieuPhuHuynhId: form.gioiThieuPhuHuynhId
                ? Number(form.gioiThieuPhuHuynhId)
                : null,
              ngayNhac: form.ngayNhac.trim() || null,
              ghiChu: form.ghiChu.trim() || null,
            };
            if (form.id) {
              await updateOne(api, 'lienHe', form.id, payload);
            } else {
              // `ngayTao` is NOT NULL with no default (the retention rule and the care queue read it): omitting it
              // made every manual contact fail with the generic error.
              await createOne(api, 'lienHe', {
                ...payload,
                trangThai: 'moi',
                ngayTao: today,
              });
            }
            reload();
          }}
        >
          <TextField
            id='ts-ho-ten'
            label={t('edu.tuyenSinh.hoTen')}
            value={form.hoTen}
            required
            onChange={(hoTen) => setForm({ ...form, hoTen })}
          />
          <TextField
            id='ts-sdt'
            label={t('edu.tuyenSinh.soDienThoai')}
            type='tel'
            value={form.soDienThoai}
            required
            onChange={(soDienThoai) => setForm({ ...form, soDienThoai })}
          />
          <SamePhoneNotice phone={form.soDienThoai} exceptId={form.id} />
          <SelectField
            id='ts-co-so'
            label={t('edu.tuyenSinh.coSo')}
            value={form.coSoId}
            allowEmpty
            onChange={(coSoId) => setForm({ ...form, coSoId })}
            options={branchRows.map((b) => ({
              value: String(b.id),
              label: String(b.ten),
            }))}
          />
          <TextField
            id='ts-kenh'
            label={t('edu.tuyenSinh.kenh')}
            value={form.kenh}
            onChange={(kenh) => setForm({ ...form, kenh })}
          />
          <ReferrerField
            value={form.gioiThieuPhuHuynhId}
            onChange={(gioiThieuPhuHuynhId) =>
              setForm({ ...form, gioiThieuPhuHuynhId })
            }
          />
          <TextField
            id='ts-ngay-nhac'
            label={t('edu.tuyenSinh.ngayNhac')}
            type='date'
            value={form.ngayNhac}
            onChange={(ngayNhac) => setForm({ ...form, ngayNhac })}
          />
          <TextField
            id='ts-ghi-chu'
            label={t('edu.tuyenSinh.ghiChu')}
            value={form.ghiChu}
            onChange={(ghiChu) => setForm({ ...form, ghiChu })}
          />
        </FormDialog>
      ) : null}

      {putOff ? (
        <FormDialog
          open
          title={t('edu.tuyenSinh.laterTitle', {
            name: text(putOff.row.hoTen),
          })}
          description={t('edu.tuyenSinh.laterHint')}
          onClose={() => setPutOff(undefined)}
          onSubmit={async () => {
            await updateOne(api, 'lienHe', putOff.row.id, {
              ngayNhac: putOff.ngayNhac,
            });
            reload();
          }}
        >
          <TextField
            id='ts-de-sau'
            label={t('edu.tuyenSinh.ngayNhac')}
            type='date'
            value={putOff.ngayNhac}
            required
            onChange={(ngayNhac) => setPutOff({ ...putOff, ngayNhac })}
          />
        </FormDialog>
      ) : null}

      {lost ? (
        <FormDialog
          open
          title={t('edu.tuyenSinh.lostTitle', { name: text(lost.row.hoTen) })}
          onClose={() => setLost(undefined)}
          onSubmit={async () => {
            await post(api, '/lienHe/doiTrangThai', {
              id: lost.row.id,
              trangThai: 'khong_chot',
              lyDoKhongChot: lost.lyDo,
            });
            reload();
          }}
        >
          <SelectField
            id='ts-ly-do'
            label={t('edu.tuyenSinh.lostReason')}
            value={lost.lyDo}
            required
            onChange={(lyDo) => setLost({ ...lost, lyDo })}
            options={LY_DO_KHONG_CHOT.map((code) => ({
              value: code,
              label: t(`edu.hocThu.lyDo.${code}`),
            }))}
          />
        </FormDialog>
      ) : null}

      {removing ? (
        <FormDialog
          open
          title={t('edu.tuyenSinh.delete')}
          description={t('edu.tuyenSinh.confirmDelete')}
          onClose={() => setRemoving(undefined)}
          onSubmit={async () => {
            await post(api, '/lienHe/xoa', { id: removing });
            reload();
          }}
        >
          <p className='text-sm text-destructive'>
            {t('edu.tuyenSinh.confirmDelete')}
          </p>
        </FormDialog>
      ) : null}

      {purging ? (
        <FormDialog
          open
          title={t('edu.tuyenSinh.purge')}
          description={t('edu.tuyenSinh.purgeHint')}
          onClose={() => setPurging(false)}
          onSubmit={async () => {
            await post(api, '/lienHe/donQuaHan', {});
            if (canAnonymise) await post(api, '/hocThu/anTen', {});
            reload();
          }}
        >
          <p className='text-sm text-muted-foreground'>
            {t('edu.tuyenSinh.purgeHint')}
          </p>
          {canAnonymise ? (
            <p className='text-sm text-muted-foreground'>
              {t('edu.hocThu.anonymise')}
            </p>
          ) : null}
        </FormDialog>
      ) : null}

      <Dialog open={crmOpen} onOpenChange={setCrmOpen}>
        <DialogContent className='max-w-lg'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2 text-lg font-bold'>
              🔗 {t('edu.tuyenSinh.crm.title')}
            </DialogTitle>
            <DialogDescription>
              {t('edu.tuyenSinh.crm.description')}
            </DialogDescription>
          </DialogHeader>

          <div className='flex flex-col gap-4 py-3 text-sm'>
            <div className='rounded-lg border bg-muted/30 p-3 flex flex-col gap-1.5'>
              <span className='text-xs font-semibold uppercase text-muted-foreground'>
                {t('edu.tuyenSinh.crm.endpoint')}
              </span>
              <code className='rounded bg-muted px-2 py-1 font-mono text-xs text-primary select-all break-all'>
                https://nocoedu.dsc.edu.vn/api/edu/crm/lead-sync
              </code>
            </div>

            <div className='rounded-lg border bg-muted/30 p-3 flex flex-col gap-1.5'>
              <span className='text-xs font-semibold uppercase text-muted-foreground'>
                {t('edu.tuyenSinh.crm.intakeEndpoint')}
              </span>
              <code className='rounded bg-muted px-2 py-1 font-mono text-xs text-primary select-all break-all'>
                https://nocoedu.dsc.edu.vn/api/tiepNhan/dangKy
              </code>
              <p className='text-xs text-muted-foreground'>
                {t('edu.tuyenSinh.crm.intakeHint')}
              </p>
            </div>

            <div className='rounded-lg border bg-muted/30 p-3 flex flex-col gap-1.5'>
              <span className='text-xs font-semibold uppercase text-muted-foreground'>
                {t('edu.tuyenSinh.crm.token')}
              </span>
              <p className='text-xs text-muted-foreground'>
                {t('edu.tuyenSinh.crmTokenHint')}
              </p>
            </div>

            <div className='rounded-lg border p-3 text-xs text-muted-foreground space-y-1.5'>
              <p className='font-semibold text-foreground'>
                📋 {t('edu.tuyenSinh.crm.fields')}
              </p>
              <ul className='list-disc pl-4 space-y-0.5'>
                <li>
                  <code>hoTen</code>: {t('edu.tuyenSinh.crm.field.hoTen')}
                </li>
                <li>
                  <code>soDienThoai</code>:{' '}
                  {t('edu.tuyenSinh.crm.field.soDienThoai')}
                </li>
                <li>
                  <code>coSoId</code>: {t('edu.tuyenSinh.crm.field.coSoId')}
                </li>
                <li>
                  <code>ghiChu</code>: {t('edu.tuyenSinh.crm.field.ghiChu')}
                </li>
                <li>
                  <code>ngayHenHocThu</code>:{' '}
                  {t('edu.tuyenSinh.crm.field.ngayHenHocThu')}
                </li>
              </ul>
            </div>

            <div className='flex items-center justify-end pt-2 border-t'>
              <Button size='sm' onClick={() => setCrmOpen(false)}>
                {t('edu.tuyenSinh.crm.close')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
