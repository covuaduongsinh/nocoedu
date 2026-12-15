import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { cn } from 'cn';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  Database,
  FileUp,
  Filter,
  RefreshCw,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Upload,
  Wallet,
} from 'lucide-react';
import {
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { PendingButton } from '#components/pending-button';
import { StatusBadge } from '#components/status-badge';
import { Alert, AlertDescription, AlertTitle } from '#components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Button } from '#components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '#components/ui/card';
import { Checkbox } from '#components/ui/checkbox';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '#components/ui/empty';
import { Input } from '#components/ui/input';
import { Label } from '#components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Switch } from '#components/ui/switch';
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
  extractAttendanceFromTable,
  type ParsedLarkBase,
} from '../../../../shared/edu-lark-base.js';
import { AttendanceStatusBadge, SessionBalanceBadge } from '../edu-ui-parts.js';
import { FilterSelect } from '../filter-select.js';
import { balanceBand } from '../format.js';
import { post, todayVn, useErrorMessage } from '../kit.js';
import {
  formatFileSize,
  LarkBaseFileReadError,
  readLarkBaseFile,
} from './lark-base-reader.js';
import { addDays, displayDay } from './periods.js';

const MAX_ROWS = 5_000;

interface DiffItem {
  readonly truong: string;
  readonly truoc: string | null;
  readonly sau: string | null;
}

interface PreviewRow {
  readonly recordId: string;
  readonly phanLoai: 'moi' | 'cap_nhat' | 'bo_qua' | 'loi';
  readonly maLoi: string | null;
  readonly lyDoBoQua: string | null;
  readonly ngay: string | null;
  readonly lopId: number | null;
  readonly lopMa: string | null;
  readonly lopTen: string | null;
  readonly lopTenNguon: string | null;
  readonly hocVienId: number | null;
  readonly hocVienMa: string | null;
  readonly hocVienTen: string | null;
  readonly hocVienTenNguon: string | null;
  readonly buoiHocId: number | null;
  readonly buoiMoi: boolean;
  readonly trangThai: string | null;
  readonly daLamBtvn: boolean;
  readonly daLamBtvnTrong: boolean;
  readonly yThucDiem: number | null;
  readonly nhanXet: string | null;
  readonly soBuoiTruHienTai: number;
  readonly soBuoiTruMoi: number;
  readonly thayDoiSoBuoi: number;
  readonly khacBiet: readonly DiffItem[];
}

interface BalanceImpact {
  readonly hocVienId: number;
  readonly ma: string;
  readonly hoTen: string;
  readonly lopTen: string | null;
  readonly soBuoiTruoc: number;
  readonly thayDoi: number;
  readonly soBuoiSau: number;
  readonly canhBao: 'vuot_goi' | 'sap_het' | 'binh_thuong';
}

interface PreviewResult {
  readonly baseTen: string;
  readonly bangTen: string;
  readonly capNhatDongLark: boolean;
  readonly tongKet: {
    readonly tongDong: number;
    readonly moi: number;
    readonly capNhat: number;
    readonly boQua: number;
    readonly loi: number;
    readonly buoiMoi: number;
    readonly soHocVienDoiSoDu: number;
  };
  readonly cacDong: readonly PreviewRow[];
  readonly tacDongSoDu: readonly BalanceImpact[];
}

interface CommitResult {
  readonly buoiDaTao: number;
  readonly diemDanhMoi: number;
  readonly diemDanhCapNhat: number;
  readonly boQua: number;
  readonly loi: number;
  readonly hocVienDoiSoDu: number;
  readonly tuNgay: string | null;
  readonly denNgay: string | null;
}

type PreviewTabKey = 'moi' | 'cap_nhat' | 'so_du' | 'loi' | 'bo_qua';

export function NhapLarkBaseTab(props: {
  readonly tabs: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const navigate = useNavigate();
  const errorMessage = useErrorMessage();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dragging, setDragging] = useState(false);
  const [readingFile, setReadingFile] = useState(false);
  const [fileInfo, setFileInfo] = useState<{ name: string; size: number }>();
  const [parsed, setParsed] = useState<ParsedLarkBase>();
  const [selectedTableId, setSelectedTableId] = useState('');
  const [tuNgay, setTuNgay] = useState('');
  const [denNgay, setDenNgay] = useState('');
  const [lopFilter, setLopFilter] = useState('');
  const [capNhatDongLark, setCapNhatDongLark] = useState(false);

  const [busy, setBusy] = useState<'preview' | 'commit'>();
  const [error, setError] = useState<string>();
  const [preview, setPreview] = useState<PreviewResult>();
  const [activeTab, setActiveTab] = useState<PreviewTabKey>('moi');
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [commitResult, setCommitResult] = useState<CommitResult>();

  const candidateCount = useMemo(
    () => parsed?.tables.filter((tb) => tb.isAttendanceCandidate).length ?? 0,
    [parsed],
  );

  const extracted = useMemo(() => {
    if (!parsed || !selectedTableId) return undefined;
    try {
      return extractAttendanceFromTable(parsed, selectedTableId, {
        tuNgay: tuNgay || undefined,
        denNgay: denNgay || undefined,
        lopTen: lopFilter || undefined,
      });
    } catch {
      return undefined;
    }
  }, [parsed, selectedTableId, tuNgay, denNgay, lopFilter]);

  const tableMeta = useMemo(() => {
    if (!parsed || !selectedTableId) return undefined;
    try {
      return extractAttendanceFromTable(parsed, selectedTableId);
    } catch {
      return undefined;
    }
  }, [parsed, selectedTableId]);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setReadingFile(true);
    setError(undefined);
    setPreview(undefined);
    setCommitResult(undefined);
    try {
      const nextParsed = await readLarkBaseFile(file);
      setParsed(nextParsed);
      setFileInfo({ name: file.name, size: file.size });
      const defaultTable = nextParsed.tables[0];
      setSelectedTableId(defaultTable?.id ?? '');
      setTuNgay('');
      setDenNgay('');
      setLopFilter('');
      setCapNhatDongLark(false);
    } catch (err) {
      setParsed(undefined);
      setFileInfo(undefined);
      if (err instanceof LarkBaseFileReadError) {
        setError(t(`edu.diemDanh.larkImport.fileErr.${err.code}`));
      } else {
        setError(t('edu.diemDanh.larkImport.fileErr.INVALID_FILE'));
      }
    } finally {
      setReadingFile(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    void handleFile(event.dataTransfer.files?.[0]);
  }

  function resetFiltersAndPreview(nextTableId: string) {
    setSelectedTableId(nextTableId);
    setTuNgay('');
    setDenNgay('');
    setLopFilter('');
    setPreview(undefined);
    setCommitResult(undefined);
    setError(undefined);
  }

  function applyQuickRange(kind: '7d' | 'month' | 'all') {
    const today = todayVn();
    if (kind === 'all') {
      setTuNgay('');
      setDenNgay('');
    } else if (kind === '7d') {
      setTuNgay(addDays(today, -6));
      setDenNgay(today);
    } else {
      setTuNgay(`${today.slice(0, 7)}-01`);
      setDenNgay(today);
    }
    setPreview(undefined);
    setCommitResult(undefined);
  }

  async function handlePreview() {
    if (!parsed || !extracted || extracted.rows.length === 0) return;
    if (extracted.rows.length > MAX_ROWS) {
      setError(
        t('edu.diemDanh.larkImport.tooManyRows', {
          count: extracted.rows.length,
          max: MAX_ROWS,
        }),
      );
      return;
    }
    setBusy('preview');
    setError(undefined);
    setCommitResult(undefined);
    try {
      const res = (await post(api, '/diemDanh/nhapLarkBase/xemTruoc', {
        baseTen: parsed.baseName,
        bangTen: extracted.tableName,
        capNhatDongLark,
        dong: extracted.rows,
      })) as { data: PreviewResult };
      const data = res.data;
      setPreview(data);
      const actionable = data.cacDong
        .filter((r) => r.phanLoai === 'moi' || r.phanLoai === 'cap_nhat')
        .map((r) => r.recordId);
      setSelectedIds(new Set(actionable));
      if (data.tongKet.moi > 0) setActiveTab('moi');
      else if (data.tongKet.capNhat > 0) setActiveTab('cap_nhat');
      else if (data.tongKet.loi > 0) setActiveTab('loi');
      else setActiveTab('bo_qua');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(undefined);
    }
  }

  async function handleCommit() {
    if (!parsed || !extracted || !preview || selectedIds.size === 0) return;
    setConfirmOpen(false);
    setBusy('commit');
    setError(undefined);
    try {
      const res = (await post(api, '/diemDanh/nhapLarkBase/xacNhan', {
        baseTen: parsed.baseName,
        bangTen: extracted.tableName,
        capNhatDongLark,
        dong: extracted.rows,
        selectedRecordIds: [...selectedIds],
      })) as { data: CommitResult };
      setCommitResult(res.data);
      setPreview(undefined);
      setSelectedIds(new Set());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(undefined);
    }
  }

  const grouped = useMemo(() => {
    const moi: PreviewRow[] = [];
    const capNhat: PreviewRow[] = [];
    const loi: PreviewRow[] = [];
    const boQua: PreviewRow[] = [];
    for (const row of preview?.cacDong ?? []) {
      if (row.phanLoai === 'moi') moi.push(row);
      else if (row.phanLoai === 'cap_nhat') capNhat.push(row);
      else if (row.phanLoai === 'loi') loi.push(row);
      else boQua.push(row);
    }
    return { moi, capNhat, loi, boQua };
  }, [preview]);

  // Recompute student balance impacts live as the user checks/unchecks rows.
  const liveBalanceImpacts = useMemo(() => {
    if (!preview) return [];
    const baseStudentInfo = new Map<
      number,
      { ma: string; hoTen: string; lopTen: string | null; soBuoiTruoc: number }
    >();
    for (const item of preview.tacDongSoDu) {
      baseStudentInfo.set(item.hocVienId, {
        ma: item.ma,
        hoTen: item.hoTen,
        lopTen: item.lopTen,
        soBuoiTruoc: item.soBuoiTruoc,
      });
    }
    const deltaByStudent = new Map<number, number>();
    for (const row of preview.cacDong) {
      if (
        (row.phanLoai === 'moi' || row.phanLoai === 'cap_nhat') &&
        selectedIds.has(row.recordId) &&
        row.hocVienId !== null &&
        row.thayDoiSoBuoi !== 0
      ) {
        deltaByStudent.set(
          row.hocVienId,
          (deltaByStudent.get(row.hocVienId) ?? 0) + row.thayDoiSoBuoi,
        );
      }
    }
    const list: BalanceImpact[] = [];
    for (const [hocVienId, thayDoi] of deltaByStudent.entries()) {
      if (thayDoi === 0) continue;
      const info = baseStudentInfo.get(hocVienId);
      if (!info) continue;
      const soBuoiSau = info.soBuoiTruoc + thayDoi;
      list.push({
        hocVienId,
        ma: info.ma,
        hoTen: info.hoTen,
        lopTen: info.lopTen,
        soBuoiTruoc: info.soBuoiTruoc,
        thayDoi,
        soBuoiSau,
        canhBao: balanceBand(soBuoiSau),
      });
    }
    list.sort((a, b) => a.soBuoiSau - b.soBuoiSau || a.ma.localeCompare(b.ma));
    return list;
  }, [preview, selectedIds]);

  const selectionCounts = useMemo(() => {
    let newCount = 0;
    let updateCount = 0;
    for (const row of preview?.cacDong ?? []) {
      if (!selectedIds.has(row.recordId)) continue;
      if (row.phanLoai === 'moi') newCount += 1;
      else if (row.phanLoai === 'cap_nhat') updateCount += 1;
    }
    return {
      newCount,
      updateCount,
      total: newCount + updateCount,
    };
  }, [preview, selectedIds]);

  function toggleRow(recordId: string, checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(recordId);
      else next.delete(recordId);
      return next;
    });
  }

  function toggleGroup(rows: readonly PreviewRow[], checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const row of rows) {
        if (checked) next.add(row.recordId);
        else next.delete(row.recordId);
      }
      return next;
    });
  }

  function formatDiffValue(field: string, value: string | null): string {
    if (value === null || value === '') return t('edu.common.none');
    if (field === 'trangThai') {
      return t(`edu.diemDanh.s.${value}`, { defaultValue: value });
    }
    if (field === 'daLamBtvn') {
      return value === '1' ? t('edu.common.yes') : t('edu.common.no');
    }
    return value;
  }

  function openRegisterForImportedRange() {
    if (commitResult?.tuNgay && commitResult?.denNgay) {
      void navigate(
        `/diem-danh?tab=so&ky=tuyChon&tu=${encodeURIComponent(commitResult.tuNgay)}&den=${encodeURIComponent(commitResult.denNgay)}`,
      );
      return;
    }
    void navigate('/diem-danh?tab=so');
  }

  const tooManyRows = (extracted?.rows.length ?? 0) > MAX_ROWS;

  return (
    <PageContainer className='space-y-6 pb-24'>
      <PageHeader
        title={t('edu.diemDanh.larkImport.title')}
        description={t('edu.diemDanh.larkImport.subtitle')}
      />
      {props.tabs}

      {error ? (
        <Alert variant='destructive' role='alert'>
          <AlertCircle className='size-4' />
          <AlertTitle>{t('edu.common.saveError')}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {/* Success Banner */}
      {commitResult ? (
        <Card className='border-primary/30 bg-primary/5'>
          <CardContent className='flex flex-col gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between'>
            <div className='flex items-start gap-3'>
              <CheckCircle2 className='mt-0.5 size-6 shrink-0 text-primary' />
              <div className='space-y-1'>
                <h2 className='text-base font-semibold'>
                  {t('edu.diemDanh.larkImport.doneTitle')}
                </h2>
                <p className='text-sm text-muted-foreground'>
                  {t('edu.diemDanh.larkImport.doneSummary', {
                    sessions: commitResult.buoiDaTao,
                    newCount: commitResult.diemDanhMoi,
                    updateCount: commitResult.diemDanhCapNhat,
                    students: commitResult.hocVienDoiSoDu,
                  })}
                </p>
              </div>
            </div>
            <div className='flex flex-wrap gap-2'>
              <Button onClick={openRegisterForImportedRange}>
                {t('edu.diemDanh.larkImport.openRegister')}
              </Button>
              <Button
                variant='outline'
                onClick={() => setCommitResult(undefined)}
              >
                {t('edu.diemDanh.larkImport.importMore')}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Step 1: Select .base file */}
      <Card>
        <CardHeader className='pb-3'>
          <CardTitle className='flex items-center gap-2 text-base'>
            <Database className='size-4 text-primary' />
            {t('edu.diemDanh.larkImport.step1')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Input
            ref={fileInputRef}
            type='file'
            accept='.base,.json'
            aria-label={t('edu.diemDanh.larkImport.pickFile')}
            className='sr-only'
            onChange={(event) => {
              void handleFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />

          {!parsed ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={cn(
                'flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8 text-center transition-colors',
                dragging
                  ? 'border-primary bg-primary/5'
                  : 'border-border bg-muted/20 hover:border-primary/50',
              )}
            >
              <div className='flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary'>
                <FileUp className='size-6' />
              </div>
              <div className='space-y-1'>
                <p className='text-sm font-medium'>
                  {readingFile
                    ? t('edu.diemDanh.larkImport.readingFile')
                    : t('edu.diemDanh.larkImport.dropHint')}
                </p>
                <p className='max-w-lg text-xs text-muted-foreground'>
                  {t('edu.diemDanh.larkImport.dropNote')}
                </p>
              </div>
              <PendingButton
                busy={readingFile}
                pendingLabel={t('edu.diemDanh.larkImport.readingFile')}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className='mr-1.5 size-4' />
                {t('edu.diemDanh.larkImport.pickFile')}
              </PendingButton>
            </div>
          ) : (
            <div className='flex flex-col gap-3 rounded-xl border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between'>
              <div className='space-y-1'>
                <div className='flex flex-wrap items-center gap-2'>
                  <span className='font-semibold'>{parsed.baseName}</span>
                  <StatusBadge>{fileInfo?.name}</StatusBadge>
                </div>
                <p className='text-xs text-muted-foreground'>
                  {t('edu.diemDanh.larkImport.fileMeta', {
                    tables: parsed.tables.length,
                    candidates: candidateCount,
                    size: formatFileSize(fileInfo?.size ?? 0),
                  })}
                </p>
              </div>
              <Button
                variant='outline'
                size='sm'
                onClick={() => fileInputRef.current?.click()}
              >
                <RefreshCw className='mr-1.5 size-3.5' />
                {t('edu.diemDanh.larkImport.changeFile')}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Step 2: Select Table & Filters */}
      {parsed ? (
        <Card>
          <CardHeader className='pb-3'>
            <CardTitle className='flex items-center gap-2 text-base'>
              <Filter className='size-4 text-primary' />
              {t('edu.diemDanh.larkImport.step2')}
            </CardTitle>
          </CardHeader>
          <CardContent className='space-y-4'>
            <div className='grid gap-4 md:grid-cols-2 lg:grid-cols-4'>
              {/* Table selector */}
              <div className='space-y-1.5 lg:col-span-2'>
                <Label htmlFor='lark-base-table-select'>
                  {t('edu.diemDanh.larkImport.tableLabel')}
                </Label>
                <Select
                  value={selectedTableId}
                  onValueChange={(val) => {
                    if (val) resetFiltersAndPreview(val);
                  }}
                >
                  <SelectTrigger
                    id='lark-base-table-select'
                    className='h-9 w-full'
                  >
                    <SelectValue>
                      {(() => {
                        const selected = parsed.tables.find(
                          (tb) => tb.id === selectedTableId,
                        );
                        if (!selected) return selectedTableId;
                        return `${selected.name} (${
                          selected.isAttendanceCandidate
                            ? `${t('edu.diemDanh.larkImport.tableCandidateTag')} · `
                            : ''
                        }${t('edu.diemDanh.larkImport.tableRecords', {
                          count: selected.recordCount,
                        })})`;
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {parsed.tables.map((tb) => (
                      <SelectItem key={tb.id} value={tb.id}>
                        {tb.name} (
                        {tb.isAttendanceCandidate
                          ? `${t('edu.diemDanh.larkImport.tableCandidateTag')} · `
                          : ''}
                        {t('edu.diemDanh.larkImport.tableRecords', {
                          count: tb.recordCount,
                        })}
                        )
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Date range */}
              <div className='space-y-1.5'>
                <Label htmlFor='lark-base-from'>
                  {t('edu.diemDanh.larkImport.fromDate')}
                </Label>
                {/* ui-component-exception: date input kept: the application has no DatePicker yet (needs the calendar primitive with react-day-picker and date-fns, not installed); swap to DatePicker once added */}
                <Input
                  id='lark-base-from'
                  type='date'
                  value={tuNgay}
                  onChange={(e) => {
                    setTuNgay(e.target.value);
                    setPreview(undefined);
                  }}
                />
              </div>

              <div className='space-y-1.5'>
                <Label htmlFor='lark-base-to'>
                  {t('edu.diemDanh.larkImport.toDate')}
                </Label>
                {/* ui-component-exception: date input kept: the application has no DatePicker yet (needs the calendar primitive with react-day-picker and date-fns, not installed); swap to DatePicker once added */}
                <Input
                  id='lark-base-to'
                  type='date'
                  value={denNgay}
                  onChange={(e) => {
                    setDenNgay(e.target.value);
                    setPreview(undefined);
                  }}
                />
              </div>
            </div>

            {/* Quick range pills + Class filter */}
            <div className='flex flex-wrap items-center gap-2'>
              <CalendarRange className='size-4 text-muted-foreground' />
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={() => applyQuickRange('7d')}
              >
                {t('edu.diemDanh.larkImport.quick7d')}
              </Button>
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={() => applyQuickRange('month')}
              >
                {t('edu.diemDanh.larkImport.quickMonth')}
              </Button>
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={() => applyQuickRange('all')}
              >
                {t('edu.diemDanh.larkImport.quickAll')}
              </Button>

              <div className='sm:ml-auto'>
                <FilterSelect
                  label={t('edu.diemDanh.larkImport.classFilter')}
                  allLabel={t('edu.diemDanh.larkImport.allClasses')}
                  value={lopFilter}
                  onChange={(val) => {
                    setLopFilter(val);
                    setPreview(undefined);
                  }}
                  options={(tableMeta?.classes ?? []).map((cls) => ({
                    value: cls,
                    label: cls,
                  }))}
                />
              </div>
            </div>

            {/* Update mode toggle */}
            <div className='flex flex-col gap-3 rounded-xl border bg-muted/20 p-3.5 sm:flex-row sm:items-center sm:justify-between'>
              <div className='flex items-start gap-2.5'>
                <ShieldCheck className='mt-0.5 size-4 shrink-0 text-primary' />
                <div className='space-y-0.5'>
                  <Label
                    htmlFor='lark-base-update-toggle'
                    className='cursor-pointer text-sm font-medium'
                  >
                    {t('edu.diemDanh.larkImport.updateToggle')}
                  </Label>
                  <p className='text-xs text-muted-foreground'>
                    {t('edu.diemDanh.larkImport.updateToggleHint')}
                  </p>
                </div>
              </div>
              <Switch
                id='lark-base-update-toggle'
                checked={capNhatDongLark}
                onCheckedChange={(checked) => {
                  setCapNhatDongLark(checked);
                  setPreview(undefined);
                }}
              />
            </div>

            {/* Filtered summary + Preview button */}
            <div className='flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between'>
              <div className='text-sm text-muted-foreground'>
                {extracted
                  ? t('edu.diemDanh.larkImport.filteredSummary', {
                      count: extracted.rows.length,
                      total: extracted.totalInTable,
                      empty: extracted.emptyRowsSkipped,
                    })
                  : null}
                {tooManyRows ? (
                  <p className='mt-1 font-medium text-destructive'>
                    {t('edu.diemDanh.larkImport.tooManyRows', {
                      count: extracted?.rows.length ?? 0,
                      max: MAX_ROWS,
                    })}
                  </p>
                ) : null}
              </div>

              <PendingButton
                busy={busy === 'preview'}
                pendingLabel={t('edu.diemDanh.larkImport.previewing')}
                disabled={
                  !extracted || extracted.rows.length === 0 || tooManyRows
                }
                onClick={() => void handlePreview()}
              >
                <Sparkles className='mr-1.5 size-4' />
                {t('edu.diemDanh.larkImport.previewBtn')}
              </PendingButton>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Step 3: Visual Preview & Selection */}
      {preview ? (
        <div className='space-y-4'>
          <h2 className='text-base font-semibold'>
            {t('edu.diemDanh.larkImport.step3')}
          </h2>

          {/* KPI Summary Cards */}
          <div className='grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6'>
            <KpiButton
              label={t('edu.diemDanh.larkImport.kpi.total')}
              value={preview.tongKet.tongDong}
              active={false}
              onClick={() => setActiveTab('moi')}
            />
            <KpiButton
              label={t('edu.diemDanh.larkImport.kpi.new')}
              value={preview.tongKet.moi}
              sub={
                preview.tongKet.buoiMoi > 0
                  ? t('edu.diemDanh.larkImport.kpi.newSessions', {
                      count: preview.tongKet.buoiMoi,
                    })
                  : undefined
              }
              tone='success'
              active={activeTab === 'moi'}
              onClick={() => setActiveTab('moi')}
            />
            <KpiButton
              label={t('edu.diemDanh.larkImport.kpi.update')}
              value={preview.tongKet.capNhat}
              tone='info'
              active={activeTab === 'cap_nhat'}
              onClick={() => setActiveTab('cap_nhat')}
            />
            <KpiButton
              label={t('edu.diemDanh.larkImport.kpi.balance')}
              value={liveBalanceImpacts.length}
              tone='warning'
              active={activeTab === 'so_du'}
              onClick={() => setActiveTab('so_du')}
            />
            <KpiButton
              label={t('edu.diemDanh.larkImport.kpi.error')}
              value={preview.tongKet.loi}
              tone={preview.tongKet.loi > 0 ? 'destructive' : 'neutral'}
              active={activeTab === 'loi'}
              onClick={() => setActiveTab('loi')}
            />
            <KpiButton
              label={t('edu.diemDanh.larkImport.kpi.skip')}
              value={preview.tongKet.boQua}
              tone='neutral'
              active={activeTab === 'bo_qua'}
              onClick={() => setActiveTab('bo_qua')}
            />
          </div>

          {/* 5 Preview Tabs */}
          <Card>
            <CardHeader className='space-y-3 pb-3'>
              <Tabs
                value={activeTab}
                onValueChange={(v) => setActiveTab(v as PreviewTabKey)}
              >
                <TabsList className='flex h-auto w-full flex-wrap justify-start gap-1'>
                  <TabsTrigger value='moi'>
                    {t('edu.diemDanh.larkImport.tab.new', {
                      count: grouped.moi.length,
                    })}
                  </TabsTrigger>
                  <TabsTrigger value='cap_nhat'>
                    {t('edu.diemDanh.larkImport.tab.update', {
                      count: grouped.capNhat.length,
                    })}
                  </TabsTrigger>
                  <TabsTrigger value='so_du'>
                    <Wallet className='mr-1.5 size-3.5' />
                    {t('edu.diemDanh.larkImport.tab.balance', {
                      count: liveBalanceImpacts.length,
                    })}
                  </TabsTrigger>
                  <TabsTrigger value='loi'>
                    <AlertTriangle className='mr-1.5 size-3.5' />
                    {t('edu.diemDanh.larkImport.tab.error', {
                      count: grouped.loi.length,
                    })}
                  </TabsTrigger>
                  <TabsTrigger value='bo_qua'>
                    <SkipForward className='mr-1.5 size-3.5' />
                    {t('edu.diemDanh.larkImport.tab.skip', {
                      count: grouped.boQua.length,
                    })}
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              {/* Select/Deselect all bar for actionable tabs */}
              {(activeTab === 'moi' && grouped.moi.length > 0) ||
              (activeTab === 'cap_nhat' && grouped.capNhat.length > 0) ? (
                <div className='flex flex-wrap items-center gap-2 border-t pt-3'>
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    onClick={() =>
                      toggleGroup(
                        activeTab === 'moi' ? grouped.moi : grouped.capNhat,
                        true,
                      )
                    }
                  >
                    {t('edu.diemDanh.larkImport.selectAll')}
                  </Button>
                  <Button
                    type='button'
                    variant='ghost'
                    size='sm'
                    onClick={() =>
                      toggleGroup(
                        activeTab === 'moi' ? grouped.moi : grouped.capNhat,
                        false,
                      )
                    }
                  >
                    {t('edu.diemDanh.larkImport.deselectAll')}
                  </Button>
                </div>
              ) : null}
            </CardHeader>

            <CardContent className='pt-0'>
              {activeTab === 'moi' ? (
                <ActionableRowsView
                  rows={grouped.moi}
                  selectedIds={selectedIds}
                  onToggle={toggleRow}
                  mode='moi'
                  formatDiffValue={formatDiffValue}
                />
              ) : activeTab === 'cap_nhat' ? (
                <ActionableRowsView
                  rows={grouped.capNhat}
                  selectedIds={selectedIds}
                  onToggle={toggleRow}
                  mode='cap_nhat'
                  formatDiffValue={formatDiffValue}
                />
              ) : activeTab === 'so_du' ? (
                <BalanceImpactView items={liveBalanceImpacts} />
              ) : activeTab === 'loi' ? (
                <IssueRowsView rows={grouped.loi} kind='loi' />
              ) : (
                <IssueRowsView rows={grouped.boQua} kind='bo_qua' />
              )}
            </CardContent>
          </Card>

          {/* Sticky Bottom Action Bar */}
          <div className='sticky bottom-3 z-20 flex flex-col gap-3 rounded-xl border bg-background/95 p-4 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between'>
            <div className='text-sm font-medium'>
              {t('edu.diemDanh.larkImport.selectionSummary', {
                total: selectionCounts.total,
                newCount: selectionCounts.newCount,
                updateCount: selectionCounts.updateCount,
              })}
            </div>
            <PendingButton
              busy={busy === 'commit'}
              pendingLabel={t('edu.diemDanh.larkImport.committing')}
              disabled={selectionCounts.total === 0}
              onClick={() => setConfirmOpen(true)}
            >
              <CheckCircle2 className='mr-1.5 size-4' />
              {t('edu.diemDanh.larkImport.confirmBtn')}
            </PendingButton>
          </div>
        </div>
      ) : null}

      {/* Final Confirmation Dialog */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('edu.diemDanh.larkImport.dialogTitle')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('edu.diemDanh.larkImport.dialogDesc', {
                total: selectionCounts.total,
                newCount: selectionCounts.newCount,
                updateCount: selectionCounts.updateCount,
                students: liveBalanceImpacts.length,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('edu.common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleCommit()}>
              {t('edu.diemDanh.larkImport.dialogConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageContainer>
  );
}

function KpiButton(props: {
  readonly label: string;
  readonly value: number;
  readonly sub?: string;
  readonly tone?: 'success' | 'info' | 'warning' | 'destructive' | 'neutral';
  readonly active: boolean;
  readonly onClick: () => void;
}): ReactElement {
  const toneClass =
    props.tone === 'success'
      ? 'text-primary'
      : props.tone === 'destructive'
        ? 'text-destructive'
        : props.tone === 'warning'
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-foreground';
  return (
    <Button
      type='button'
      variant='outline'
      onClick={props.onClick}
      className={cn(
        'h-auto flex-col items-start justify-start gap-1 rounded-xl p-3.5 text-left font-normal whitespace-normal hover:border-primary/50',
        props.active
          ? 'border-primary ring-2 ring-primary/20'
          : 'border-border',
      )}
    >
      <span className='text-xs text-muted-foreground'>{props.label}</span>
      <span className={cn('text-2xl font-bold tabular-nums', toneClass)}>
        {props.value}
      </span>
      {props.sub ? (
        <span className='text-xs text-muted-foreground'>{props.sub}</span>
      ) : null}
    </Button>
  );
}

function ActionableRowsView(props: {
  readonly rows: readonly PreviewRow[];
  readonly selectedIds: ReadonlySet<string>;
  readonly onToggle: (recordId: string, checked: boolean) => void;
  readonly mode: 'moi' | 'cap_nhat';
  readonly formatDiffValue: (field: string, value: string | null) => string;
}): ReactElement {
  const { t } = useTranslation();
  if (props.rows.length === 0) {
    return (
      <Empty className='py-10'>
        <EmptyHeader>
          <EmptyTitle>{t('edu.diemDanh.larkImport.emptyTab')}</EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <>
      {/* Mobile cards */}
      <div className='space-y-3 md:hidden'>
        {props.rows.map((row) => {
          const checked = props.selectedIds.has(row.recordId);
          return (
            // ui-component-exception: phone card of the same preview row the desktop Table below shows, with a selection checkbox; the table is the record list
            <div
              key={row.recordId}
              className={cn(
                'space-y-2 rounded-xl border p-3.5 transition-colors',
                checked
                  ? 'border-primary/40 bg-card'
                  : 'bg-muted/20 opacity-70',
              )}
            >
              <div className='flex items-start gap-2.5'>
                <Checkbox
                  checked={checked}
                  aria-label={`${row.hocVienTen ?? row.recordId}`}
                  onCheckedChange={(v) =>
                    props.onToggle(row.recordId, Boolean(v))
                  }
                />
                <div className='min-w-0 flex-1 space-y-1'>
                  <div className='flex flex-wrap items-center justify-between gap-1'>
                    <span className='font-medium'>
                      {row.hocVienTen}{' '}
                      {row.hocVienMa ? (
                        <span className='text-xs text-muted-foreground'>
                          ({row.hocVienMa})
                        </span>
                      ) : null}
                    </span>
                    {row.trangThai ? (
                      <AttendanceStatusBadge status={row.trangThai} size='sm' />
                    ) : null}
                  </div>
                  <div className='flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground'>
                    <span>{row.ngay ? displayDay(row.ngay) : '–'}</span>
                    <span>·</span>
                    <span>{row.lopTen ?? '–'}</span>
                    {row.buoiMoi ? (
                      <StatusBadge>
                        {t('edu.diemDanh.larkImport.newSessionBadge')}
                      </StatusBadge>
                    ) : null}
                  </div>
                  {props.mode === 'cap_nhat' ? (
                    <DiffList
                      diffs={row.khacBiet}
                      formatDiffValue={props.formatDiffValue}
                    />
                  ) : (
                    <RowDetails row={row} />
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop table */}
      <div className='hidden overflow-x-auto md:block'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className='w-10' />
              <TableHead>{t('edu.diemDanh.larkImport.col.date')}</TableHead>
              <TableHead>{t('edu.diemDanh.larkImport.col.class')}</TableHead>
              <TableHead>{t('edu.diemDanh.larkImport.col.student')}</TableHead>
              <TableHead>{t('edu.diemDanh.larkImport.col.status')}</TableHead>
              <TableHead>
                {props.mode === 'cap_nhat'
                  ? t('edu.diemDanh.larkImport.col.diff')
                  : t('edu.diemDanh.larkImport.col.details')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {props.rows.map((row) => {
              const checked = props.selectedIds.has(row.recordId);
              return (
                <TableRow
                  key={row.recordId}
                  className={checked ? undefined : 'opacity-55'}
                >
                  <TableCell>
                    <Checkbox
                      checked={checked}
                      aria-label={`${row.hocVienTen ?? row.recordId}`}
                      onCheckedChange={(v) =>
                        props.onToggle(row.recordId, Boolean(v))
                      }
                    />
                  </TableCell>
                  <TableCell className='whitespace-nowrap tabular-nums'>
                    {row.ngay ? displayDay(row.ngay) : '–'}
                  </TableCell>
                  <TableCell>
                    <div className='flex items-center gap-1.5'>
                      <span className='font-medium'>{row.lopTen ?? '–'}</span>
                      {row.buoiMoi ? (
                        <StatusBadge>
                          {t('edu.diemDanh.larkImport.newSessionBadge')}
                        </StatusBadge>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className='font-medium'>{row.hocVienTen ?? '–'}</div>
                    {row.hocVienMa ? (
                      <div className='text-xs text-muted-foreground'>
                        {row.hocVienMa}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    {row.trangThai ? (
                      <AttendanceStatusBadge status={row.trangThai} size='sm' />
                    ) : (
                      '–'
                    )}
                  </TableCell>
                  <TableCell className='max-w-md'>
                    {props.mode === 'cap_nhat' ? (
                      <DiffList
                        diffs={row.khacBiet}
                        formatDiffValue={props.formatDiffValue}
                      />
                    ) : (
                      <RowDetails row={row} />
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

function RowDetails(props: { readonly row: PreviewRow }): ReactElement {
  const { t } = useTranslation();
  return (
    <div className='space-y-1 text-xs'>
      <div className='flex flex-wrap gap-1.5'>
        {props.row.daLamBtvn ? (
          <StatusBadge tone='success'>
            {t('edu.diemDanh.larkImport.btvnDone')}
          </StatusBadge>
        ) : null}
        {props.row.yThucDiem !== null ? (
          <StatusBadge>
            {t('edu.diemDanh.larkImport.awareness', {
              score: props.row.yThucDiem,
            })}
          </StatusBadge>
        ) : null}
      </div>
      {props.row.nhanXet ? (
        <p
          className='line-clamp-2 text-muted-foreground'
          title={props.row.nhanXet}
        >
          {props.row.nhanXet}
        </p>
      ) : null}
    </div>
  );
}

function DiffList(props: {
  readonly diffs: readonly DiffItem[];
  readonly formatDiffValue: (field: string, value: string | null) => string;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <ul className='space-y-1 text-xs'>
      {props.diffs.map((d) => (
        <li key={d.truong} className='flex flex-wrap items-center gap-1'>
          <span className='font-medium text-foreground'>
            {t(`edu.diemDanh.larkImport.field.${d.truong}`, {
              defaultValue: d.truong,
            })}
            :
          </span>
          <span className='text-muted-foreground line-through'>
            {props.formatDiffValue(d.truong, d.truoc)}
          </span>
          <ArrowRight className='size-3 text-muted-foreground' />
          <span className='font-medium text-primary'>
            {props.formatDiffValue(d.truong, d.sau)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function BalanceImpactView(props: {
  readonly items: readonly BalanceImpact[];
}): ReactElement {
  const { t } = useTranslation();
  if (props.items.length === 0) {
    return (
      <Empty className='py-10'>
        <EmptyHeader>
          <EmptyTitle>{t('edu.diemDanh.larkImport.emptyTab')}</EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <>
      <div className='space-y-3 md:hidden'>
        {props.items.map((item) => (
          // ui-component-exception: phone card of the same row the desktop Table below shows; the table is the record list
          <div
            key={item.hocVienId}
            className='flex flex-col gap-2 rounded-xl border bg-card p-3.5'
          >
            <div className='flex items-center justify-between gap-2'>
              <div>
                <div className='font-medium'>{item.hoTen}</div>
                <div className='text-xs text-muted-foreground'>
                  {item.ma}
                  {item.lopTen ? ` · ${item.lopTen}` : ''}
                </div>
              </div>
              <StatusBadge
                tone={item.thayDoi < 0 ? 'warning' : 'neutral'}
                className='tabular-nums'
              >
                {item.thayDoi > 0 ? `+${item.thayDoi}` : item.thayDoi}
              </StatusBadge>
            </div>
            <div className='flex items-center gap-2'>
              <SessionBalanceBadge balance={item.soBuoiTruoc} size='sm' />
              <ArrowRight className='size-3.5 text-muted-foreground' />
              <SessionBalanceBadge balance={item.soBuoiSau} size='sm' />
            </div>
          </div>
        ))}
      </div>

      <div className='hidden overflow-x-auto md:block'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('edu.diemDanh.larkImport.col.student')}</TableHead>
              <TableHead>{t('edu.diemDanh.larkImport.col.class')}</TableHead>
              <TableHead>{t('edu.diemDanh.larkImport.col.before')}</TableHead>
              <TableHead>{t('edu.diemDanh.larkImport.col.delta')}</TableHead>
              <TableHead>{t('edu.diemDanh.larkImport.col.after')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {props.items.map((item) => (
              <TableRow key={item.hocVienId}>
                <TableCell>
                  <div className='font-medium'>{item.hoTen}</div>
                  <div className='text-xs text-muted-foreground'>{item.ma}</div>
                </TableCell>
                <TableCell>{item.lopTen ?? '–'}</TableCell>
                <TableCell>
                  <SessionBalanceBadge balance={item.soBuoiTruoc} size='sm' />
                </TableCell>
                <TableCell>
                  <StatusBadge
                    tone={item.thayDoi < 0 ? 'warning' : 'neutral'}
                    className='tabular-nums'
                  >
                    {item.thayDoi > 0 ? `+${item.thayDoi}` : item.thayDoi}
                  </StatusBadge>
                </TableCell>
                <TableCell>
                  <SessionBalanceBadge balance={item.soBuoiSau} size='sm' />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

function IssueRowsView(props: {
  readonly rows: readonly PreviewRow[];
  readonly kind: 'loi' | 'bo_qua';
}): ReactElement {
  const { t } = useTranslation();
  if (props.rows.length === 0) {
    return (
      <Empty className='py-10'>
        <EmptyHeader>
          <EmptyTitle>{t('edu.diemDanh.larkImport.emptyTab')}</EmptyTitle>
          <EmptyDescription />
        </EmptyHeader>
      </Empty>
    );
  }

  const reasonText = (row: PreviewRow) => {
    if (props.kind === 'loi' && row.maLoi) {
      return t(`edu.diemDanh.larkImport.err.${row.maLoi}`, {
        defaultValue: row.maLoi,
      });
    }
    if (row.lyDoBoQua) {
      return t(`edu.diemDanh.larkImport.skip.${row.lyDoBoQua}`, {
        defaultValue: row.lyDoBoQua,
      });
    }
    return '–';
  };

  return (
    <>
      <div className='space-y-3 md:hidden'>
        {props.rows.map((row) => (
          // ui-component-exception: phone card of the same row the desktop Table below shows; the table is the record list
          <div
            key={row.recordId}
            className='space-y-1.5 rounded-xl border bg-card p-3.5 text-sm'
          >
            <div className='flex items-center justify-between gap-2'>
              <span className='font-medium'>
                {row.hocVienTen ?? row.hocVienTenNguon ?? row.recordId}
              </span>
              <StatusBadge
                tone={props.kind === 'loi' ? 'warning' : 'neutral'}
                size='sm'
              >
                {row.maLoi ?? row.lyDoBoQua ?? props.kind}
              </StatusBadge>
            </div>
            <div className='text-xs text-muted-foreground'>
              {row.ngay ? displayDay(row.ngay) : '–'} ·{' '}
              {row.lopTen ?? row.lopTenNguon ?? '–'}
            </div>
            <p className='text-xs text-muted-foreground'>{reasonText(row)}</p>
          </div>
        ))}
      </div>

      <div className='hidden overflow-x-auto md:block'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('edu.diemDanh.larkImport.col.date')}</TableHead>
              <TableHead>{t('edu.diemDanh.larkImport.col.class')}</TableHead>
              <TableHead>{t('edu.diemDanh.larkImport.col.student')}</TableHead>
              <TableHead>{t('edu.diemDanh.larkImport.col.reason')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {props.rows.map((row) => (
              <TableRow key={row.recordId}>
                <TableCell className='whitespace-nowrap tabular-nums'>
                  {row.ngay ? displayDay(row.ngay) : '–'}
                </TableCell>
                <TableCell>{row.lopTen ?? row.lopTenNguon ?? '–'}</TableCell>
                <TableCell>
                  {row.hocVienTen ?? row.hocVienTenNguon ?? '–'}
                </TableCell>
                <TableCell className='text-sm text-muted-foreground'>
                  {reasonText(row)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
