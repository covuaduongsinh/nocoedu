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
  CheckCircle2,
  LayoutGrid,
  LayoutList,
  Plus,
  School,
  Users,
} from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import { Link } from 'react-router';

import { DataTable, DataTableColumnHeader } from '#components/data-table';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RecordLink } from '#components/record-link';
import { RowActions } from '#components/row-actions';
import { StatusBadge } from '#components/status-badge';
import { Badge } from '#components/ui/badge';
import { Button, buttonVariants } from '#components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '#components/ui/card';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '#components/ui/empty';

import { lopTableSource } from '../../../shared/edu-table-sources.js';
import { InitialsAvatar, LevelBadge, MetricCard } from './edu-ui-parts.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { GenericImportDialog } from './generic-import-dialog.js';
import {
  createOne,
  LEVEL_KEYS,
  LEVEL_ORDER,
  text,
  useRows,
  useRequest,
  useTableViewData,
  type Row,
} from './kit.js';
import { RowManage } from './sua-xoa.js';

const EMPTY = { ma: '', ten: '', coSoId: '', hlvId: '', levelKey: 'tot' };
const STATUSES = ['dang_mo', 'da_dong'] as const;

/** Their sessions are created without a coach (V-07): somebody has to name one. */
function ClassesWithoutCoach(): ReactElement | null {
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.lop' },
    action: 'manage',
  });
  return can ? <ClassesWithoutCoachList /> : null;
}

function ClassesWithoutCoachList(): ReactElement | null {
  const { t } = useTranslation();
  const { result } = useRequest<{ lop: readonly string[] }>(
    '/lop/chuaCoHlv',
    {},
  );
  const names = result.state === 'ready' ? (result.data?.lop ?? []) : [];
  return names.length > 0 ? (
    <p role='status' className='text-sm text-destructive'>
      {t('edu.dongBo.noCoach', { names: names.join(', ') })}
    </p>
  ) : null;
}

export default function LopPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [activeTab, setActiveTab] = useState('all');

  const branches = useRows('coSo').loaded;
  const coaches = useRequest<{ id: string; name: string }[]>(
    '/hlv/danhSach',
    {},
  ).result;
  const coachRows = coaches.state === 'ready' ? coaches.data : [];
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.lop' },
    action: 'manage',
  });
  const [form, setForm] = useState<typeof EMPTY>();
  const branchRows = useMemo(
    () => (branches.state === 'ready' ? branches.rows : []),
    [branches],
  );
  const branchName = (id: unknown): string =>
    text(branchRows.find((row) => row.id === id)?.ten);
  const coachName = (id: unknown): string => {
    if (!id) return t('edu.common.none');
    return coachRows.find((c) => c.id === id)?.name ?? text(id);
  };
  const statusBadge = (status: unknown, size?: 'sm'): ReactElement => (
    <StatusBadge
      size={size}
      tone={status === 'dang_mo' ? 'success' : 'neutral'}
    >
      {t(`edu.status.${text(status)}`)}
    </StatusBadge>
  );

  const viewColumns = useMemo<readonly TableViewColumnSpec<Row>[]>(
    () => [
      { id: 'ma', label: t('edu.lop.ma') },
      { id: 'ten', label: t('edu.lop.ten') },
      {
        id: 'coSoId',
        label: t('edu.lop.coSo'),
        options: branchRows.map((row) => ({
          value: String(row.id),
          label: text(row.ten),
        })),
      },
      {
        id: 'levelKey',
        label: t('edu.lop.level'),
        options: LEVEL_KEYS.map((key) => ({
          value: key,
          label: t(`edu.level.${key}`),
        })),
      },
      { id: 'hlvId', label: t('edu.lop.hlv') },
      {
        id: 'trangThai',
        label: t('edu.lop.trangThai'),
        options: STATUSES.map((status) => ({
          value: status,
          label: t(`edu.status.${status}`),
        })),
      },
    ],
    [branchRows, t],
  );

  const views = useTableViews<Row>({
    source: lopTableSource,
    columns: viewColumns,
    defaultPageSize: 20,
  });
  const requestPath = listQuery(
    activeTab === 'all' ? 'lop/bang' : `lop/bang?tab=${activeTab}`,
    views.request,
  );
  const { rows, total, summary, listState, loading, reload } =
    useTableViewData<Row>(requestPath, {
      filtered: views.tableProps.filtered || activeTab !== 'all',
    });
  // The counters come from the server: they cover every class, not the rows of this page.
  const totalAll = summary?.totalAll ?? 0;
  const openCount = summary?.dangMo ?? 0;
  const closedCount = summary?.daDong ?? 0;

  const { pageIndex, pageSize } = views.tableProps.paginationState;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const goTo = (index: number): void =>
    views.tableProps.onPaginationChange((prev) => ({
      ...prev,
      pageIndex: index,
    }));
  const pickTab = (key: string): void => {
    setActiveTab(key);
    if (pageIndex > 0) goTo(0);
  };

  const header =
    (title: string): ColumnDef<Row>['header'] =>
    ({ column }) => <DataTableColumnHeader column={column} title={title} />;
  const columns: ColumnDef<Row>[] = [
    {
      id: 'ma',
      accessorKey: 'ma',
      enableHiding: false,
      header: header(t('edu.lop.ma')),
      cell: ({ row }) => (
        <span className='font-mono text-xs'>{text(row.original.ma)}</span>
      ),
    },
    {
      id: 'ten',
      accessorKey: 'ten',
      header: header(t('edu.lop.ten')),
      cell: ({ row }) => (
        <RecordLink to={`/lop/${row.original.id}`}>
          {text(row.original.ten)}
        </RecordLink>
      ),
    },
    {
      id: 'coSoId',
      accessorKey: 'coSoId',
      enableSorting: false,
      header: t('edu.lop.coSo'),
      cell: ({ row }) => branchName(row.original.coSoId),
    },
    {
      id: 'levelKey',
      accessorKey: 'levelKey',
      header: header(t('edu.lop.level')),
      cell: ({ row }) => (
        <LevelBadge levelKey={row.original.levelKey} size='sm' />
      ),
    },
    {
      id: 'hlvId',
      accessorKey: 'hlvId',
      enableSorting: false,
      header: t('edu.lop.hlv'),
      cell: ({ row }) => coachName(row.original.hlvId),
    },
    {
      id: 'trangThai',
      accessorKey: 'trangThai',
      header: header(t('edu.lop.trangThai')),
      cell: ({ row }) => statusBadge(row.original.trangThai),
    },
    {
      id: 'actions',
      enableSorting: false,
      enableHiding: false,
      header: () => <span className='sr-only'>{t('edu.common.actions')}</span>,
      cell: ({ row }) => (
        <div className='flex items-center justify-end gap-1.5'>
          <RowActions
            label={t('edu.lop.rowActions', { name: text(row.original.ten) })}
            actions={[
              {
                key: 'attendance',
                label: 'Điểm danh',
                render: <Link to={`/diem-danh?lopId=${row.original.id}`} />,
              },
            ]}
          />
          <RowManage kind='lop' row={row.original} onChanged={reload} />
        </div>
      ),
    },
  ];

  const tabs = [
    { key: 'all', label: 'Tất cả lớp', count: totalAll },
    { key: 'active', label: 'Đang mở', count: openCount },
    { key: 'closed', label: 'Đã đóng / Kết thúc', count: closedCount },
  ];

  const renderCard = (row: Row): ReactElement => (
    <Card
      key={row.id}
      className='group relative flex flex-col justify-between overflow-hidden transition-all duration-200 hover:border-primary/40 hover:shadow-sm'
    >
      <CardHeader className='pb-3'>
        <div className='flex items-start justify-between gap-2'>
          <div className='space-y-1'>
            <div className='flex items-center gap-2'>
              {/* ui-component-exception: shows the class code, an identifier, not a status or other enumerated value */}
              <Badge variant='outline' className='font-mono text-xs'>
                {text(row.ma)}
              </Badge>
              <StatusBadge
                size='sm'
                tone={row.trangThai === 'dang_mo' ? 'success' : 'neutral'}
              >
                {t(`edu.status.${text(row.trangThai)}`)}
              </StatusBadge>
            </div>
            <CardTitle className='text-base font-semibold leading-tight text-foreground'>
              <RecordLink to={`/lop/${row.id}`}>{text(row.ten)}</RecordLink>
            </CardTitle>
          </div>
          <LevelBadge levelKey={row.levelKey} size='sm' />
        </div>
      </CardHeader>

      <CardContent className='space-y-3 pt-0'>
        <div className='space-y-1.5 text-xs text-muted-foreground'>
          <div className='flex items-center gap-2'>
            <School className='h-3.5 w-3.5 shrink-0' />
            <span>{branchName(row.coSoId) || t('edu.common.none')}</span>
          </div>
          <div className='flex items-center gap-2'>
            <InitialsAvatar name={coachName(row.hlvId)} size='sm' />
            <span className='font-medium text-foreground'>
              {coachName(row.hlvId)}
            </span>
          </div>
        </div>

        <div className='flex items-center justify-between border-t pt-3'>
          <div className='flex items-center gap-2'>
            <Link
              to={`/lop/${row.id}`}
              className={buttonVariants({
                variant: 'outline',
                size: 'sm',
                className: 'h-7 text-xs',
              })}
            >
              Chi tiết lớp
            </Link>
            <Link
              to={`/diem-danh?lopId=${row.id}`}
              className={buttonVariants({
                variant: 'ghost',
                size: 'sm',
                className: 'h-7 text-xs text-primary',
              })}
            >
              Điểm danh
            </Link>
          </div>
          <RowManage kind='lop' row={row} onChanged={reload} />
        </div>
      </CardContent>
    </Card>
  );

  return (
    <>
      <PageContainer className='mx-auto max-w-6xl space-y-6 pb-16'>
        <PageHeader
          title={t('edu.lop.title')}
          description={t('edu.lop.description')}
          actions={
            <div className='flex items-center gap-2'>
              <GenericImportDialog
                entity='lop'
                title='Nhập danh sách Lớp học từ CSV'
                buttonLabel='Nhập Lớp CSV'
                onSuccess={reload}
              />
              {canManage ? (
                <Button onClick={() => setForm(EMPTY)} className='gap-1.5'>
                  <Plus className='h-4 w-4' />
                  <span>{t('edu.lop.new')}</span>
                </Button>
              ) : null}
            </div>
          }
        />
        <ClassesWithoutCoach />

        <div className='grid grid-cols-1 gap-4 sm:grid-cols-3'>
          <MetricCard
            title='Tổng số lớp'
            value={totalAll}
            subtitle='Lớp học trong danh mục'
            icon={School}
            tone='primary'
          />
          <MetricCard
            title='Đang hoạt động'
            value={openCount}
            subtitle='Lớp mở tuyển & đang dạy'
            icon={CheckCircle2}
            tone='success'
          />
          <MetricCard
            title='Cơ sở đào tạo'
            value={branchRows.length}
            subtitle='Phân bố phòng & kỳ đài'
            icon={Users}
            tone='info'
          />
        </div>

        <div className='flex flex-wrap items-center justify-between gap-3 border-b pb-3'>
          <div className='flex flex-wrap items-center gap-1'>
            {tabs.map((tab) => (
              <Button
                key={tab.key}
                type='button'
                size='sm'
                variant={activeTab === tab.key ? 'default' : 'ghost'}
                aria-pressed={activeTab === tab.key}
                onClick={() => pickTab(tab.key)}
              >
                <span>{tab.label}</span>
                <span className='ml-1 text-xs font-bold tabular-nums'>
                  {tab.count}
                </span>
              </Button>
            ))}
          </div>
          <div className='flex items-center gap-1 rounded-lg border bg-muted/40 p-1'>
            <Button
              type='button'
              variant={viewMode === 'table' ? 'secondary' : 'ghost'}
              size='icon-sm'
              aria-label={t('edu.common.tableView', {
                defaultValue: 'Chế độ bảng',
              })}
              onClick={() => setViewMode('table')}
            >
              <LayoutList className='h-4 w-4' />
            </Button>
            <Button
              type='button'
              variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
              size='icon-sm'
              aria-label={t('edu.common.gridView', {
                defaultValue: 'Chế độ thẻ',
              })}
              onClick={() => setViewMode('grid')}
            >
              <LayoutGrid className='h-4 w-4' />
            </Button>
          </div>
        </div>

        {viewMode === 'table' ? (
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
            emptyMessage={t('edu.lop.empty')}
            {...views.tableProps}
          />
        ) : rows.length === 0 && !loading ? (
          <Empty className='border'>
            <EmptyHeader>
              <EmptyTitle>{t('edu.lop.empty')}</EmptyTitle>
              <EmptyDescription>{t('edu.lop.emptyHint')}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className='space-y-4'>
            <div className='grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3'>
              {rows.map(renderCard)}
            </div>
            <div className='flex items-center justify-between gap-3 border-t pt-3 text-sm'>
              <span className='text-muted-foreground'>
                {t('dataTable.pageOf', { page: pageIndex + 1, pageCount })}
              </span>
              <div className='flex items-center gap-2'>
                <Button
                  size='sm'
                  variant='outline'
                  disabled={pageIndex <= 0}
                  onClick={() => goTo(pageIndex - 1)}
                >
                  {t('dataTable.previousPage')}
                </Button>
                <Button
                  size='sm'
                  variant='outline'
                  disabled={pageIndex + 1 >= pageCount}
                  onClick={() => goTo(pageIndex + 1)}
                >
                  {t('dataTable.nextPage')}
                </Button>
              </div>
            </div>
          </div>
        )}
      </PageContainer>
      {form ? (
        <FormDialog
          open
          title={t('edu.lop.new')}
          onClose={() => setForm(undefined)}
          onSubmit={async () => {
            await createOne(api, 'lop', {
              ma: form.ma.trim(),
              ten: form.ten.trim(),
              coSoId: Number(form.coSoId),
              hlvId: form.hlvId.trim() || null,
              levelKey: form.levelKey,
              levelOrder: LEVEL_ORDER[form.levelKey] ?? 1,
            });
            reload();
          }}
        >
          <TextField
            id='lop-ma'
            label={t('edu.lop.ma')}
            value={form.ma}
            required
            onChange={(ma) => setForm({ ...form, ma })}
          />
          <TextField
            id='lop-ten'
            label={t('edu.lop.ten')}
            value={form.ten}
            required
            onChange={(ten) => setForm({ ...form, ten })}
          />
          <SelectField
            id='lop-co-so'
            label={t('edu.lop.coSo')}
            value={form.coSoId}
            required
            onChange={(coSoId) => setForm({ ...form, coSoId })}
            options={branchRows.map((row) => ({
              value: String(row.id),
              label: String(row.ten),
            }))}
          />
          <SelectField
            id='lop-level'
            label={t('edu.lop.level')}
            value={form.levelKey}
            onChange={(levelKey) => setForm({ ...form, levelKey })}
            options={LEVEL_KEYS.map((key) => ({
              value: key,
              label: t(`edu.level.${key}`),
            }))}
          />
          <SelectField
            id='lop-hlv'
            label={t('edu.lop.hlv')}
            value={form.hlvId}
            allowEmpty
            onChange={(hlvId) => setForm({ ...form, hlvId })}
            options={coachRows.map((coach) => ({
              value: coach.id,
              label: coach.name,
            }))}
          />
        </FormDialog>
      ) : null}
    </>
  );
}
