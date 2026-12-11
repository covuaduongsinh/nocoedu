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
  Clock,
  LayoutGrid,
  LayoutList,
  Plus,
  School,
  UserCheck,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Link, useSearchParams } from 'react-router';

import { DataTable, DataTableColumnHeader } from '#components/data-table';
import { EditableCell, useRowGroups } from '#components/data-table-plus/index';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RecordLink } from '#components/record-link';
import { StatusBadge } from '#components/status-badge';
import { Button, buttonVariants } from '#components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '#components/ui/card';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '#components/ui/empty';

import { HOC_VIEN_STATUSES } from '../../../shared/edu-hoc-vien-status.js';
import {
  STUDENT_GROUP_FIELDS,
  type StudentCellField,
} from '../../../shared/edu-table-plus.js';
import { needsReason } from '../../../shared/edu-ly-do-nghi.js';
import { hocVienTableSource } from '../../../shared/edu-table-sources.js';
import { InitialsAvatar, LevelBadge, MetricCard } from './edu-ui-parts.js';
import { ClassFullWarning } from './si-so-canh-bao.js';
import { useClassSizes } from './si-so.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import {
  LEVEL_KEYS,
  LEVEL_ORDER,
  post,
  text,
  todayVn,
  useRows,
  useTableViewData,
  type Row,
  useErrorMessage,
} from './kit.js';
import { useGroupNames } from './nhom.js';
import { RowManage } from './sua-xoa.js';
import { useLinkEndedNotice } from './cong-phu-huynh/link-ended-notice.js';
import {
  changeStatus,
  NO_REASON,
  type StatusReason,
} from './trang-thai/doi-trang-thai.js';
import { ReasonFields } from './trang-thai/ly-do.js';
import { ExportCsv } from './xuat-csv.js';
import { ImportCsv } from './nhap-csv.js';

const NEW_STUDENT = {
  hoTen: '',
  namSinh: '',
  coSoId: '',
  lopId: '',
  levelKey: 'tot',
  trangThai: 'dang_hoc',
};
const isWaitingForClass = (row: Row): boolean =>
  row.trangThai === 'cho_xep_lop' ||
  (row.lopId == null &&
    (row.trangThai === 'dang_hoc' || row.trangThai === 'hoc_thu'));
const NEW_PARENT = { hoTen: '', soDienThoai: '', zalo: '', quanHe: 'me' };
const RELATIONS = ['bo', 'me', 'ong', 'ba', 'nguoi_giam_ho', 'khac'] as const;

export default function HocVienPage(): ReactElement {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const api = useApiClient();
  const noticeLinkEnded = useLinkEndedNotice();
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [activeTab, setActiveTab] = useState('all');
  const [groupBy, setGroupBy] = useState('');
  const errorMessage = useErrorMessage();

  const classes = useRows('lop').loaded;
  const branches = useRows('coSo').loaded;
  const { can: canCreate } = useCan({
    resource: { type: 'composite', id: 'edu.hocVien' },
    action: 'manage',
  });
  const { can: canImport } = useCan({
    resource: { type: 'composite', id: 'edu.hocVien' },
    action: 'import',
  });
  const { can: canExport } = useCan({
    resource: { type: 'composite', id: 'edu.hocVien' },
    action: 'export',
  });
  const { can: canLevelUp } = useCan({
    resource: { type: 'composite', id: 'edu.hocVien' },
    action: 'levelUp',
  });
  const { can: canAddParent } = useCan({
    resource: { type: 'composite', id: 'edu.phuHuynh' },
    action: 'manage',
  });

  // `lienHeId`: the admissions contact the child comes from, closed as enrolled when the child is saved.
  const [student, setStudent] = useState<
    typeof NEW_STUDENT & { lienHeId?: number }
  >();
  const [pendingParent, setPendingParent] = useState<typeof NEW_PARENT | null>(
    null,
  );
  const [levelUp, setLevelUp] = useState<{ row: Row; levelKey: string }>();
  // A pause or a stop asks why before it is saved (D2-06).
  const [reasonFor, setReasonFor] = useState<{
    row: Row;
    to: string;
    reason: StatusReason;
  }>();
  const [parent, setParent] = useState<{ row: Row; form: typeof NEW_PARENT }>();

  useEffect(() => {
    if (searchParams.get('action') === 'create') {
      const coSoId = searchParams.get('coSoId') ?? '';
      const lienHeId = Number(searchParams.get('lienHeId')) || undefined;
      const parentName = searchParams.get('parentName');
      const parentPhone = searchParams.get('parentPhone');
      setSearchParams({}, { replace: true });
      queueMicrotask(() => {
        setStudent({
          hoTen: '',
          namSinh: '',
          coSoId,
          lopId: '',
          levelKey: 'tot',
          trangThai: 'dang_hoc',
          ...(lienHeId ? { lienHeId } : {}),
        });
        if (parentName || parentPhone) {
          setPendingParent({
            hoTen: parentName ?? '',
            soDienThoai: parentPhone ?? '',
            zalo: '',
            quanHe: 'me',
          });
        }
      });
    }
  }, [searchParams, setSearchParams]);

  const sizes = useClassSizes();
  const classRows = useMemo(
    () => (classes.state === 'ready' ? classes.rows : []),
    [classes],
  );
  const branchRows = branches.state === 'ready' ? branches.rows : [];
  const className = (id: unknown): string =>
    id == null
      ? t('edu.hocVien.noClass')
      : text(classRows.find((row) => row.id === id)?.ten);

  const viewColumns = useMemo<readonly TableViewColumnSpec<Row>[]>(
    () => [
      { id: 'ma', label: t('edu.hocVien.ma') },
      { id: 'hoTen', label: t('edu.hocVien.hoTen') },
      { id: 'namSinh', label: t('edu.hocVien.namSinh') },
      {
        id: 'levelKey',
        label: t('edu.hocVien.level'),
        options: LEVEL_KEYS.map((key) => ({
          value: key,
          label: t(`edu.level.${key}`),
        })),
      },
      {
        id: 'lopId',
        label: t('edu.hocVien.lop'),
        exportValue: (row) =>
          row.lopId == null
            ? t('edu.hocVien.noClass')
            : text(classRows.find((c) => c.id === row.lopId)?.ten),
      },
      { id: 'soBuoiConLai', label: t('edu.hocVien.soBuoi') },
      { id: 'nhomId', label: t('edu.nhom.label'), hidden: true },
      {
        id: 'trangThai',
        label: t('edu.hocVien.trangThai'),
        options: HOC_VIEN_STATUSES.map((status) => ({
          value: status,
          label: t(`edu.status.${status}`, { defaultValue: status }),
        })),
      },
    ],
    [classRows, t],
  );

  const baseListPath =
    activeTab === 'all'
      ? 'hocVien/bang'
      : `hocVien/bang?tab=${encodeURIComponent(activeTab)}`;

  const views = useTableViews<Row>({
    source: hocVienTableSource,
    columns: viewColumns,
    defaultPageSize: 20,
    export: canExport
      ? { path: baseListPath, fileName: `hoc-vien-${todayVn()}.csv` }
      : undefined,
  });

  const listPath = listQuery(baseListPath, views.request);
  const requestPath = groupBy
    ? `${listPath}${listPath.includes('?') ? '&' : '?'}groupBy=${groupBy}`
    : listPath;
  const { rows, total, summary, totals, groups, listState, loading, reload } =
    useTableViewData<Row>(requestPath, {
      filtered: views.tableProps.filtered || activeTab !== 'all',
    });

  /** An old value outside the list is shown as stored. */
  const statusLabel = (value: unknown): string =>
    (HOC_VIEN_STATUSES as readonly string[]).includes(text(value))
      ? t(`edu.status.${text(value)}`)
      : text(value);

  const rowGroups = useRowGroups<Row>({
    field: groupBy || undefined,
    groups,
    valueOf: (row, field) => row[field],
    label: (value) =>
      groupBy === 'trangThai'
        ? statusLabel(value)
        : groupBy === 'lopId'
          ? className(value)
          : text(branchRows.find((row) => row.id === value)?.ten),
  });

  const editable = (
    row: Row,
    field: StudentCellField,
    children: ReactElement | string,
  ): ReactElement | string => {
    if (!canCreate) return children;
    const label = t(`edu.hocVien.${field}`);
    return (
      <EditableCell
        value={text(row[field])}
        type={
          field === 'namSinh'
            ? 'number'
            : field === 'trangThai'
              ? 'select'
              : 'text'
        }
        // An old value outside the list stays selectable, so opening the editor never changes it.
        options={[
          ...HOC_VIEN_STATUSES,
          ...((HOC_VIEN_STATUSES as readonly string[]).includes(
            text(row.trangThai),
          )
            ? []
            : [text(row.trangThai)]),
        ].map((status) => ({ value: status, label: statusLabel(status) }))}
        label={label}
        editLabel={t('edu.bang.editCell', {
          field: label,
          name: text(row.hoTen),
        })}
        errorText={errorMessage}
        onDiscardError={reload}
        onSave={async (value, expected) => {
          if (field === 'trangThai' && needsReason(value)) {
            // Not saved here: the dialog asks for the reason and then changes the status.
            setReasonFor({ row, to: value, reason: NO_REASON });
            return;
          }
          await post(api, 'hocVien/suaO', {
            id: row.id,
            field,
            value: field === 'namSinh' ? Number(value) : value,
            expected: field === 'namSinh' ? Number(expected) : expected,
          });
          reload();
        }}
      >
        {children}
      </EditableCell>
    );
  };

  const groupName = useGroupNames(rows.map((row) => row.nhomId));
  const totalAll = summary?.totalAll ?? total;
  const dangHocCount =
    summary?.dangHoc ?? rows.filter((r) => r.trangThai === 'dang_hoc').length;
  const choXepLopCount =
    summary?.choXepLop ?? rows.filter(isWaitingForClass).length;
  const otherCount =
    summary?.other ??
    rows.filter((r) => r.trangThai !== 'dang_hoc' && !isWaitingForClass(r))
      .length;

  const columns: ColumnDef<Row>[] = [
    {
      id: 'ma',
      accessorKey: 'ma',
      enableHiding: false,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('edu.hocVien.ma')} />
      ),
      cell: ({ row }) => (
        <span className='font-mono text-xs'>{text(row.original.ma)}</span>
      ),
    },
    {
      id: 'hoTen',
      accessorKey: 'hoTen',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('edu.hocVien.hoTen')} />
      ),
      cell: ({ row }) =>
        editable(
          row.original,
          'hoTen',
          <div className='flex items-center gap-2.5'>
            <InitialsAvatar name={text(row.original.hoTen)} size='sm' />
            <RecordLink to={`/hoc-vien/${row.original.id}`}>
              {text(row.original.hoTen)}
            </RecordLink>
          </div>,
        ),
    },
    {
      id: 'namSinh',
      accessorKey: 'namSinh',
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={t('edu.hocVien.namSinh')}
        />
      ),
      cell: ({ row }) =>
        editable(row.original, 'namSinh', text(row.original.namSinh)),
    },
    {
      id: 'levelKey',
      accessorKey: 'levelKey',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('edu.hocVien.level')} />
      ),
      cell: ({ row }) => (
        <LevelBadge levelKey={row.original.levelKey} size='sm' />
      ),
    },
    {
      id: 'lopId',
      accessorKey: 'lopId',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('edu.hocVien.lop')} />
      ),
      cell: ({ row }) =>
        row.original.lopId != null ? (
          <RecordLink to={`/lop/${text(row.original.lopId)}`}>
            {className(row.original.lopId)}
          </RecordLink>
        ) : (
          className(row.original.lopId)
        ),
    },
    {
      id: 'soBuoiConLai',
      accessorKey: 'soBuoiConLai',
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={t('edu.hocVien.soBuoi')}
        />
      ),
      cell: ({ row }) => (
        <span className='tabular-nums font-medium'>
          {Number(row.original.soBuoiConLai ?? 0)}
        </span>
      ),
    },
    {
      id: 'nhomId',
      accessorKey: 'nhomId',
      enableSorting: false,
      header: t('edu.nhom.label'),
      cell: ({ row }) => groupName(row.original.nhomId),
    },
    {
      id: 'trangThai',
      accessorKey: 'trangThai',
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={t('edu.hocVien.trangThai')}
        />
      ),
      cell: ({ row }) =>
        editable(
          row.original,
          'trangThai',
          <StatusBadge
            tone={row.original.trangThai === 'dang_hoc' ? 'success' : 'neutral'}
          >
            {statusLabel(row.original.trangThai)}
          </StatusBadge>,
        ),
    },
    {
      id: 'actions',
      enableSorting: false,
      enableHiding: false,
      header: () => null,
      cell: ({ row }) => (
        <div className='flex flex-wrap items-center justify-end gap-1.5'>
          {canLevelUp ? (
            <Button
              size='sm'
              variant='outline'
              disabled={Number(row.original.levelOrder) >= 6}
              onClick={() =>
                setLevelUp({
                  row: row.original,
                  levelKey:
                    LEVEL_KEYS[Math.min(Number(row.original.levelOrder), 5)] ??
                    'ma',
                })
              }
            >
              {t('edu.hocVien.levelUp')}
            </Button>
          ) : null}
          {canAddParent ? (
            <Button
              size='sm'
              variant='outline'
              onClick={() => setParent({ row: row.original, form: NEW_PARENT })}
            >
              {t('edu.hocVien.addParent')}
            </Button>
          ) : null}
          <Link
            to={`/hoc-vien/${row.original.id}?tab=buoi-hoc`}
            className={buttonVariants({
              variant: 'outline',
              size: 'sm',
              className: 'h-8 px-2 text-xs font-medium text-primary',
            })}
          >
            {t('edu.hoSo.tab.buoi-hoc')}
          </Link>
          <RowManage kind='hocVien' row={row.original} onChanged={reload} />
        </div>
      ),
    },
  ];

  const tabs = [
    { key: 'all', label: 'Tất cả học viên', count: totalAll },
    { key: 'dang_hoc', label: 'Đang học', count: dangHocCount },
    { key: 'cho_xep_lop', label: 'Chờ xếp lớp', count: choXepLopCount },
    { key: 'other', label: 'Bảo lưu / Khác', count: otherCount },
  ];

  return (
    <>
      <PageContainer className='mx-auto max-w-6xl space-y-6 pb-16'>
        <PageHeader
          title={t('edu.hocVien.title')}
          description={t('edu.hocVien.description')}
          actions={
            canCreate || canImport || canExport ? (
              <div className='flex flex-wrap gap-2'>
                {canExport ? <ExportCsv /> : null}
                {canImport ? <ImportCsv onImported={reload} /> : null}
                {canCreate ? (
                  <Button
                    onClick={() => setStudent(NEW_STUDENT)}
                    className='gap-1.5'
                  >
                    <Plus className='h-4 w-4' />
                    <span>{t('edu.hocVien.new')}</span>
                  </Button>
                ) : null}
              </div>
            ) : null
          }
        />

        <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4'>
          <MetricCard
            title='Tổng số học viên'
            value={totalAll}
            subtitle='Học viên trong danh mục'
            icon={Users}
            tone='primary'
          />
          <MetricCard
            title='Đang theo học'
            value={dangHocCount}
            subtitle='Đang sinh hoạt tại lớp'
            icon={UserCheck}
            tone='success'
          />
          <MetricCard
            title='Chờ xếp lớp'
            value={choXepLopCount}
            subtitle='Cần phân lớp học'
            icon={Clock}
            tone='warning'
          />
          <MetricCard
            title='Lớp học hiện có'
            value={classRows.length}
            subtitle='Các lớp đang mở'
            icon={School}
            tone='info'
          />
        </div>

        <div className='flex flex-wrap items-center justify-between gap-3 border-b pb-3'>
          <div className='flex flex-wrap items-center gap-1'>
            {tabs.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type='button'
                  onClick={() => setActiveTab(tab.key)}
                  className={
                    active
                      ? 'flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground shadow-sm transition-all'
                      : 'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground transition-all hover:bg-muted/80 hover:text-foreground'
                  }
                >
                  <span>{tab.label}</span>
                  <span
                    className={
                      active
                        ? 'ml-1 rounded-full bg-primary-foreground/20 px-1.5 py-0.5 text-[11px] font-bold text-primary-foreground'
                        : 'ml-1 rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground'
                    }
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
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
              className='h-7 w-7 rounded-md'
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
              className='h-7 w-7 rounded-md'
            >
              <LayoutGrid className='h-4 w-4' />
            </Button>
          </div>
        </div>

        {viewMode === 'grid' ? (
          rows.length === 0 && !loading ? (
            <Empty className='border'>
              <EmptyHeader>
                <EmptyTitle>{t('edu.hocVien.empty')}</EmptyTitle>
                <EmptyDescription>
                  {t('edu.hocVien.emptyHint')}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className='space-y-4'>
              <div className='grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3'>
                {rows.map((row: Row) => (
                  <Card
                    key={row.id}
                    className='group relative flex flex-col justify-between overflow-hidden transition-all duration-200 hover:border-primary/40 hover:shadow-sm'
                  >
                    <CardHeader className='pb-3'>
                      <div className='flex items-start justify-between gap-2'>
                        <div className='flex items-center gap-3'>
                          <InitialsAvatar name={text(row.hoTen)} size='md' />
                          <div className='space-y-0.5'>
                            <CardTitle className='text-base font-semibold text-foreground'>
                              <RecordLink to={`/hoc-vien/${row.id}`}>
                                {text(row.hoTen)}
                              </RecordLink>
                            </CardTitle>
                            <div className='flex items-center gap-2 text-xs text-muted-foreground'>
                              <span className='font-mono'>{text(row.ma)}</span>
                              <span>·</span>
                              <span>{text(row.namSinh)}</span>
                            </div>
                          </div>
                        </div>
                        <LevelBadge levelKey={row.levelKey} size='sm' />
                      </div>
                    </CardHeader>

                    <CardContent className='space-y-3 pt-0'>
                      <div className='space-y-1.5 text-xs text-muted-foreground'>
                        <div className='flex items-center justify-between'>
                          <span className='flex items-center gap-1.5'>
                            <School className='h-3.5 w-3.5' />
                            <span>{className(row.lopId)}</span>
                          </span>
                          <StatusBadge
                            size='sm'
                            tone={
                              row.trangThai === 'dang_hoc'
                                ? 'success'
                                : 'neutral'
                            }
                          >
                            {statusLabel(row.trangThai)}
                          </StatusBadge>
                        </div>
                      </div>

                      <div className='flex items-center justify-between border-t pt-3'>
                        <div className='flex items-center gap-1.5'>
                          <Link
                            to={`/hoc-vien/${row.id}`}
                            className={buttonVariants({
                              variant: 'outline',
                              size: 'sm',
                              className: 'h-7 text-xs',
                            })}
                          >
                            {t('edu.nav.hoSo360')}
                          </Link>
                          <Link
                            to={`/hoc-vien/${row.id}?tab=buoi-hoc`}
                            className={buttonVariants({
                              variant: 'ghost',
                              size: 'sm',
                              className: 'h-7 text-xs font-medium text-primary',
                            })}
                          >
                            {t('edu.hoSo.tab.buoi-hoc')}
                          </Link>
                          <Link
                            to={`/hoc-phi?search=${encodeURIComponent(text(row.ma))}`}
                            className={buttonVariants({
                              variant: 'ghost',
                              size: 'sm',
                              className: 'h-7 text-xs text-muted-foreground',
                            })}
                          >
                            {t('edu.hoSo.collect')}
                          </Link>
                        </div>
                        <div className='flex items-center gap-1'>
                          {canLevelUp ? (
                            <Button
                              size='sm'
                              variant='ghost'
                              className='h-7 px-2 text-xs'
                              disabled={Number(row.levelOrder) >= 6}
                              onClick={() =>
                                setLevelUp({
                                  row,
                                  levelKey:
                                    LEVEL_KEYS[
                                      Math.min(Number(row.levelOrder), 5)
                                    ] ?? 'ma',
                                })
                              }
                            >
                              {t('edu.hocVien.levelUp')}
                            </Button>
                          ) : null}
                          <RowManage
                            kind='hocVien'
                            row={row}
                            onChanged={reload}
                          />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              <div className='flex items-center justify-between gap-3 border-t pt-3 text-sm'>
                <span className='text-muted-foreground'>
                  {t('dataTable.pageOf', {
                    page: views.tableProps.paginationState.pageIndex + 1,
                    pageCount: Math.max(
                      1,
                      Math.ceil(
                        total / views.tableProps.paginationState.pageSize,
                      ),
                    ),
                  })}
                </span>
                <div className='flex items-center gap-2'>
                  <Button
                    size='sm'
                    variant='outline'
                    disabled={views.tableProps.paginationState.pageIndex <= 0}
                    onClick={() =>
                      views.tableProps.onPaginationChange((prev) => ({
                        ...prev,
                        pageIndex: Math.max(0, prev.pageIndex - 1),
                      }))
                    }
                  >
                    {t('dataTable.previousPage')}
                  </Button>
                  <Button
                    size='sm'
                    variant='outline'
                    disabled={
                      views.tableProps.paginationState.pageIndex + 1 >=
                      Math.max(
                        1,
                        Math.ceil(
                          total / views.tableProps.paginationState.pageSize,
                        ),
                      )
                    }
                    onClick={() =>
                      views.tableProps.onPaginationChange((prev) => ({
                        ...prev,
                        pageIndex: prev.pageIndex + 1,
                      }))
                    }
                  >
                    {t('dataTable.nextPage')}
                  </Button>
                </div>
              </div>
            </div>
          )
        ) : (
          <>
            <label className='flex items-center gap-2 self-end text-sm'>
              <span className='text-muted-foreground'>
                {t('edu.bang.groupBy')}
              </span>
              <select
                className='h-8 rounded-md border border-input bg-background px-2'
                value={groupBy}
                onChange={(event) => {
                  setGroupBy(event.target.value);
                  views.tableProps.onPaginationChange((previous) => ({
                    ...previous,
                    pageIndex: 0,
                  }));
                }}
              >
                <option value=''>{t('edu.bang.noGroup')}</option>
                {STUDENT_GROUP_FIELDS.map((field) => (
                  <option key={field} value={field}>
                    {t(`edu.bang.group.${field}`)}
                  </option>
                ))}
              </select>
            </label>
            <DataTable
              rowGroups={rowGroups}
              stickyHeader
              footerCell={(columnId) =>
                columnId === 'ma' ? (
                  t('edu.bang.totalStudents', { total })
                ) : columnId === 'soBuoiConLai' ? (
                  <span className='tabular-nums'>{totals?.soBuoiConLai}</span>
                ) : null
              }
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
              emptyMessage={t('edu.hocVien.empty')}
              {...views.tableProps}
            />
          </>
        )}
      </PageContainer>

      {student ? (
        <FormDialog
          open
          title={t('edu.hocVien.new')}
          onClose={() => setStudent(undefined)}
          onSubmit={async () => {
            const res = (await post(api, 'hocVien/taoMoi', {
              hoTen: student.hoTen.trim(),
              namSinh: Number(student.namSinh),
              coSoId: Number(student.coSoId),
              lopId: student.lopId ? Number(student.lopId) : null,
              levelKey: student.levelKey,
              trangThai: student.trangThai,
              ...(student.lienHeId ? { lienHeId: student.lienHeId } : {}),
            })) as { data?: { id?: number } };
            reload();
            if (pendingParent && res?.data?.id) {
              setParent({
                row: { id: res.data.id, hoTen: student.hoTen },
                form: pendingParent,
              });
              setPendingParent(null);
            }
          }}
        >
          <TextField
            id='hv-ho-ten'
            label={t('edu.hocVien.hoTen')}
            value={student.hoTen}
            required
            onChange={(hoTen) => setStudent({ ...student, hoTen })}
          />
          <TextField
            id='hv-nam-sinh'
            label={t('edu.hocVien.namSinh')}
            type='number'
            value={student.namSinh}
            required
            onChange={(namSinh) => setStudent({ ...student, namSinh })}
          />
          <SelectField
            id='hv-co-so'
            label={t('edu.hocVien.coSo')}
            value={student.coSoId}
            required
            onChange={(coSoId) => setStudent({ ...student, coSoId, lopId: '' })}
            options={branchRows.map((row) => ({
              value: String(row.id),
              label: String(row.ten),
            }))}
          />
          <SelectField
            id='hv-lop'
            label={t('edu.hocVien.lop')}
            value={student.lopId}
            allowEmpty
            onChange={(lopId) => setStudent({ ...student, lopId })}
            options={classRows
              .filter((row) => String(row.coSoId) === student.coSoId)
              .map((row) => ({
                value: String(row.id),
                label: sizes.label(row.id, String(row.ten)),
              }))}
          />
          <ClassFullWarning text={sizes.warning(student.lopId)} />
          <SelectField
            id='hv-level'
            label={t('edu.hocVien.level')}
            value={student.levelKey}
            onChange={(levelKey) => setStudent({ ...student, levelKey })}
            options={LEVEL_KEYS.map((key) => ({
              value: key,
              label: t(`edu.level.${key}`),
            }))}
          />
          <SelectField
            id='hv-trang-thai'
            label={t('edu.hocVien.trangThai')}
            value={student.trangThai}
            onChange={(trangThai) => setStudent({ ...student, trangThai })}
            options={HOC_VIEN_STATUSES.map((key) => ({
              value: key,
              label: t(`edu.status.${key}`),
            }))}
          />
        </FormDialog>
      ) : null}

      {reasonFor ? (
        <FormDialog
          open
          title={`${t('edu.hocVien.trangThai')}: ${text(reasonFor.row.hoTen)}`}
          description={statusLabel(reasonFor.to)}
          onClose={() => setReasonFor(undefined)}
          onSubmit={async () => {
            await changeStatus(
              api,
              reasonFor.row.id,
              reasonFor.to,
              reasonFor.reason,
            );
            reload();
          }}
        >
          <ReasonFields
            idPrefix='hv-doi-trang-thai'
            value={reasonFor.reason}
            onChange={(reason) => setReasonFor({ ...reasonFor, reason })}
          />
        </FormDialog>
      ) : null}

      {levelUp ? (
        <FormDialog
          open
          title={t('edu.hocVien.levelUpTitle')}
          description={t('edu.hocVien.levelUpHint')}
          onClose={() => setLevelUp(undefined)}
          onSubmit={async () => {
            await post(api, 'hocVien/lenCap', {
              hocVienId: levelUp.row.id,
              denLevelKey: levelUp.levelKey,
            });
            reload();
          }}
        >
          <SelectField
            id='hv-level-up'
            label={t('edu.hocVien.newLevel')}
            value={levelUp.levelKey}
            onChange={(levelKey) => setLevelUp({ ...levelUp, levelKey })}
            options={LEVEL_KEYS.filter(
              (key) => (LEVEL_ORDER[key] ?? 0) > Number(levelUp.row.levelOrder),
            ).map((key) => ({
              value: key,
              label: t(`edu.level.${key}`),
            }))}
          />
        </FormDialog>
      ) : null}

      {parent ? (
        <FormDialog
          open
          title={`${t('edu.hocVien.addParent')}: ${String(parent.row.hoTen)}`}
          description={t('edu.hocVien.parentHint')}
          onClose={() => setParent(undefined)}
          onSubmit={async () => {
            noticeLinkEnded(
              await post(api, 'phuHuynh/taoMoi', {
                hocVienId: parent.row.id,
                hoTen: parent.form.hoTen.trim(),
                soDienThoai: parent.form.soDienThoai.trim(),
                zalo: parent.form.zalo.trim() || null,
                quanHe: parent.form.quanHe,
              }),
            );
          }}
        >
          <TextField
            id='ph-ho-ten'
            label={t('edu.hocVien.parentName')}
            value={parent.form.hoTen}
            required
            onChange={(hoTen) =>
              setParent({ ...parent, form: { ...parent.form, hoTen } })
            }
          />
          <TextField
            id='ph-sdt'
            label={t('edu.hocVien.parentPhone')}
            type='tel'
            value={parent.form.soDienThoai}
            required
            onChange={(soDienThoai) =>
              setParent({ ...parent, form: { ...parent.form, soDienThoai } })
            }
          />
          <TextField
            id='ph-zalo'
            label={t('edu.hocVien.parentZalo')}
            value={parent.form.zalo}
            onChange={(zalo) =>
              setParent({ ...parent, form: { ...parent.form, zalo } })
            }
          />
          <SelectField
            id='ph-quan-he'
            label={t('edu.hocVien.parentRelation')}
            value={parent.form.quanHe}
            onChange={(quanHe) =>
              setParent({ ...parent, form: { ...parent.form, quanHe } })
            }
            options={RELATIONS.map((key) => ({
              value: key,
              label: t(`edu.relation.${key}`),
            }))}
          />
        </FormDialog>
      ) : null}
    </>
  );
}
