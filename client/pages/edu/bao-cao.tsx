import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';
import { useSearchParams } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RecordLink } from '#components/record-link';
import { Button } from '#components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import { MissingDataReport } from './du-lieu-thieu.js';
import { SelectField, TextField } from './form-parts.js';
import { saveCsvStream } from './download.js';
import { text, useRequest, useRows } from './kit.js';

interface Report {
  columns: { key: string; label?: string }[];
  rows: Record<string, string | number | null>[];
}

/**
 * Reports for the role: headcount, attendance rate, students running out of sessions, students away for over two
 * weeks and tuition revenue. The server limits each to the caller's classes or branches (a coach has no revenue
 * report). "Download CSV" is the same report as a spreadsheet file, and the export is logged.
 */
/** A report row has no id: its cells together identify it (each report lists a branch, class or student once). */
const rowKey = (row: Record<string, string | number | null>): string =>
  Object.values(row).join('|');

const monthBefore = (month: string): string => {
  const [year = 0, number = 1] = month.split('-').map(Number);
  return number === 1
    ? `${year - 1}-12`
    : `${year}-${String(number - 1).padStart(2, '0')}`;
};

interface Bar {
  readonly label: string;
  readonly value: number;
  /** What is printed above the bar. */
  readonly shown: string;
  readonly full: string;
}

/** Bars drawn from the rows of a report; the table below keeps the exact numbers. `max` fixes the scale (e.g. 100). */
function BarChart(props: {
  title: string;
  bars: readonly Bar[];
  max?: number;
  selected?: string | null;
  onSelect?: (label: string | null) => void;
}): ReactElement | null {
  if (props.bars.length === 0) return null;
  const max = props.max ?? Math.max(...props.bars.map((bar) => bar.value), 1);
  return (
    <figure className='mb-4 rounded-lg border p-4'>
      <div className='mb-3 flex items-center justify-between'>
        <figcaption className='text-sm font-medium'>{props.title}</figcaption>
        {props.selected ? (
          <Button
            type='button'
            variant='link'
            size='xs'
            onClick={() => props.onSelect?.(null)}
          >
            ✕
          </Button>
        ) : null}
      </div>
      <ul className='flex h-40 items-end gap-2'>
        {props.bars.map((bar) => {
          const isSelected = props.selected === bar.label;
          const content = (
            <>
              <span className='text-xs text-muted-foreground'>{bar.shown}</span>
              <div
                role='img'
                aria-label={`${bar.label}: ${bar.full}`}
                className={`w-full rounded-t ${
                  isSelected
                    ? 'bg-primary ring-2 ring-primary ring-offset-2'
                    : props.selected
                      ? 'bg-primary/40'
                      : 'bg-primary'
                }`}
                style={{
                  height: `${Math.min(Math.max((bar.value / max) * 100, 2), 100)}%`,
                }}
              />
              <span className='w-full truncate text-center text-xs'>
                {bar.label}
              </span>
            </>
          );
          return (
            <li key={bar.label} className='flex h-full min-w-0 flex-1'>
              {props.onSelect ? (
                <Button
                  type='button'
                  variant='ghost'
                  aria-pressed={isSelected}
                  className='h-full w-full min-w-0 flex-col items-center justify-end gap-1 rounded-none p-0 font-normal hover:bg-transparent hover:opacity-80 dark:hover:bg-transparent'
                  onClick={() =>
                    props.onSelect?.(isSelected ? null : bar.label)
                  }
                >
                  {content}
                </Button>
              ) : (
                <div className='flex h-full w-full min-w-0 flex-col items-center justify-end gap-1'>
                  {content}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

/** The chart of a report, when it has one: revenue by month, headcount by class, attendance rate by class. */
function ReportChart(props: {
  kind: string;
  rows: Report['rows'];
  selected?: string | null;
  onSelect?: (label: string | null) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  if (props.kind === 'doanhThu') {
    const months = new Map<string, number>();
    for (const row of props.rows)
      months.set(
        text(row.thang),
        (months.get(text(row.thang)) ?? 0) + Number(row.doanhThu ?? 0),
      );
    return (
      <BarChart
        title={t('edu.baoCao.doanhThuChart')}
        selected={props.selected}
        onSelect={props.onSelect}
        bars={[...months]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([month, value]) => ({
            label: month.slice(5),
            value,
            shown: `${Math.round(value / 1000).toLocaleString('vi-VN')}k`,
            full: `${month} ${value.toLocaleString('vi-VN')}`,
          }))}
      />
    );
  }
  if (props.kind === 'kpiGiuChan')
    return (
      <BarChart
        title={t('edu.baoCao.kpiGiuChanChart')}
        max={100}
        bars={props.rows
          .filter(
            (row) => text(row.coSo) === 'Tất cả cơ sở' && row.giuChan != null,
          )
          .map((row) => ({
            label: text(row.thang).slice(5),
            value: Number(row.giuChan),
            shown: `${Number(row.giuChan)}%`,
            full: `${text(row.thang)} ${Number(row.giuChan)}%`,
          }))}
      />
    );
  if (props.kind === 'taiTuc')
    return (
      <BarChart
        title={t('edu.baoCao.taiTucChart')}
        max={100}
        bars={props.rows
          .filter(
            (row) => text(row.coSo) === 'Tất cả cơ sở' && row.tiLe != null,
          )
          .map((row) => ({
            label: text(row.thang).slice(5),
            value: Number(row.tiLe),
            shown: `${Number(row.tiLe)}%`,
            full: `${text(row.thang)} ${Number(row.tiLe)}%`,
          }))}
      />
    );
  if (props.kind === 'siSo')
    return (
      <BarChart
        title={t('edu.baoCao.siSoChart')}
        selected={props.selected}
        onSelect={props.onSelect}
        bars={props.rows.map((row) => ({
          label: text(row.lop),
          value: Number(row.soHocVien ?? 0),
          shown: String(Number(row.soHocVien ?? 0)),
          full: String(Number(row.soHocVien ?? 0)),
        }))}
      />
    );
  if (props.kind === 'chuyenCan')
    return (
      <BarChart
        title={t('edu.baoCao.chuyenCanChart')}
        selected={props.selected}
        onSelect={props.onSelect}
        max={100}
        bars={props.rows.map((row) => ({
          label: text(row.lop),
          value: Number(row.tyLe ?? 0),
          shown: `${Number(row.tyLe ?? 0)}%`,
          full: `${Number(row.tyLe ?? 0)}%`,
        }))}
      />
    );
  return null;
}

/**
 * The 12-month renewal rate beside the retention report (D1-03b): the last twelve months of `taiTuc`, all branches,
 * summed (not an average of the monthly rates).
 */
function RenewalBeside(props: {
  readonly tuThang: string;
  readonly denThang: string;
}): ReactElement | null {
  const { t } = useTranslation();
  const { result } = useRequest<Report>('/baoCao/xem', {
    loai: 'taiTuc',
    ...(props.tuThang ? { tuThang: props.tuThang } : {}),
    ...(props.denThang ? { denThang: props.denThang } : {}),
  });
  if (result.state !== 'ready') return null;
  const all = result.data.rows.filter(
    (row) => text(row.coSo) === 'Tất cả cơ sở',
  );
  const sum = (key: string): number =>
    all.reduce((total, row) => total + Number(row[key] ?? 0), 0);
  const settled = sum('dungHet') - sum('chuaChot');
  if (settled <= 0) return null;
  const rate = Math.round((sum('taiTuc') / settled) * 1000) / 10;
  return (
    <p className='mb-4 rounded-lg border p-3 text-sm'>
      {t('edu.baoCao.renewalBeside', {
        rate,
        renewed: sum('taiTuc'),
        settled,
      })}
    </p>
  );
}

export default function BaoCaoPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const { can: canRevenue } = useCan({
    resource: { type: 'composite', id: 'edu.thanhToan' },
    action: 'view',
  });
  const { can: canAttendance } = useCan({
    resource: { type: 'composite', id: 'edu.diemDanh' },
    action: 'view',
  });
  const { can: canPackages } = useCan({
    resource: { type: 'composite', id: 'edu.goiHoc' },
    action: 'view',
  });
  const { can: canLedger } = useCan({
    resource: { type: 'composite', id: 'edu.soDu' },
    action: 'view',
  });
  const { can: canExport } = useCan({
    resource: { type: 'composite', id: 'edu.baoCao' },
    action: 'export',
  });
  const { can: canKnowledge } = useCan({
    resource: { type: 'composite', id: 'edu.kienThuc' },
    action: 'view',
  });
  const { can: canAdmissions } = useCan({
    resource: { type: 'composite', id: 'edu.tuyenSinh' },
    action: 'view',
  });
  const { can: canCare } = useCan({
    resource: { type: 'composite', id: 'edu.chamSoc' },
    action: 'view',
  });
  const { can: canStudents } = useCan({
    resource: { type: 'composite', id: 'edu.hocVien' },
    action: 'view',
  });
  const { can: canHistory } = useCan({
    resource: { type: 'composite', id: 'edu.trangThaiHv' },
    action: 'view',
  });
  const { can: canAdjust } = useCan({
    resource: { type: 'composite', id: 'edu.soDuDieuChinh' },
    action: 'adjust',
  });
  const { can: isAdministrator } = useCan({
    resource: { type: 'composite', id: 'edu.luong' },
    action: 'finalize',
  });
  const kinds = [
    'siSo',
    // Studying students in no class (V-20).
    'chuaCoLop',
    'sapHetBuoi',
    'soDuAm',
    'thieuDongY',
    ...(canAttendance ? ['nhomHocVien', 'chuyenCan', 'nghiDai'] : []),
    ...(canRevenue ? ['doanhThu', 'doanhThuGhiNhan', 'hocPhiChuaDay'] : []),
    // Retention by month (D1-03a): the people who see the revenue, and only when they may read attendance.
    ...(canRevenue && canAttendance ? ['soSanhCoSo', 'kpiGiuChan'] : []),
    // Renewal by month (D1-03b): needs the packages and the balance ledger, which a coach does not hold.
    ...(canPackages && canLedger ? ['taiTuc'] : []),
    // The care KPIs (D2-13): who reads the care log.
    ...(canCare ? ['kpiChamSoc'] : []),
    // The admissions funnel (D2-02b): who reads the contacts.
    ...(canAdmissions
      ? [
          'pheuTuyenSinh',
          'tuyenSinhThoiGianChot',
          'tuyenSinhTonDong',
          'tuyenSinhTaiViec',
        ]
      : []),
    // Who left and why, and who to call back (D2-06): who reads the status history.
    ...(canHistory ? ['roiBo', 'quayLai'] : []),
    // The gaps to make up (GĐ 4): offered to whoever may view the knowledge of students.
    ...(canKnowledge && canAttendance ? ['loHongKienThuc'] : []),
    // What the import left incomplete (D1-12): its own route, the server sends the groups the caller may read.
    ...(canStudents ? ['duLieuThieu'] : []),
    // Cancellations, reopenings and cash differences of the last 30 days (V-20).
    ...(isAdministrator ? ['viecNhayCam'] : []),
  ];
  // The home page tile opens the data-gaps report with `?kind=duLieuThieu`.
  const [params] = useSearchParams();
  const [kind, setKind] = useState(
    params.get('kind') === 'duLieuThieu' ? 'duLieuThieu' : 'siSo',
  );
  const [nhom, setNhom] = useState('coSo');
  const [coSoId, setCoSoId] = useState('');
  const [lopId, setLopId] = useState('');
  const [tuNgay, setTuNgay] = useState('');
  const [denNgay, setDenNgay] = useState('');
  const [tuThang, setTuThang] = useState('');
  const [denThang, setDenThang] = useState('');
  const [selectedBar, setSelectedBar] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const branches = useRows('coSo').loaded;
  const classes = useRows('lop').loaded;
  const students = useRows('hocVien').loaded;

  const branchRows = branches.state === 'ready' ? branches.rows : [];
  const classRows = classes.state === 'ready' ? classes.rows : [];
  const studentRows = students.state === 'ready' ? students.rows : [];

  const availableClasses = coSoId
    ? classRows.filter((c) => String(c.coSoId) === coSoId)
    : classRows;

  const handleKindChange = (newKind: string) => {
    setKind(newKind);
    setSelectedBar(null);
  };

  const handleResetFilters = () => {
    setCoSoId('');
    setLopId('');
    setTuNgay('');
    setDenNgay('');
    setTuThang('');
    setDenThang('');
    setSelectedBar(null);
  };

  // Revenue and retention are asked by month; the other reports by day.
  const byMonth =
    kind === 'doanhThu' ||
    kind === 'kpiGiuChan' ||
    kind === 'doanhThuGhiNhan' ||
    kind === 'taiTuc' ||
    kind === 'pheuTuyenSinh' ||
    kind === 'tuyenSinhThoiGianChot' ||
    kind === 'roiBo';
  // The branches side by side take one month; the month before it comes with it.
  const oneMonth = kind === 'soSanhCoSo';
  // The unearned tuition is a snapshot: one day, no range.
  const asOfDay = kind === 'hocPhiChuaDay';
  // The open backlog and the workload are as of now: no dates, no class.
  const snapshot = kind === 'tuyenSinhTonDong' || kind === 'tuyenSinhTaiViec';
  const hasFilters = Boolean(
    coSoId ||
    lopId ||
    (oneMonth
      ? denThang
      : byMonth
        ? tuThang || denThang
        : asOfDay
          ? denNgay
          : tuNgay || denNgay),
  );

  // `duLieuThieu` is not a `/baoCao/xem` report: the data-gaps panel makes its own request.
  const requestParams = {
    loai: kind === 'duLieuThieu' ? 'siSo' : kind,
    ...(coSoId ? { coSoId: Number(coSoId) } : {}),
    ...(lopId ? { lopId: Number(lopId) } : {}),
    ...(kind === 'doanhThuGhiNhan' ? { nhom } : {}),
    ...(oneMonth
      ? { ...(denThang ? { denThang } : {}) }
      : byMonth
        ? {
            ...(tuThang ? { tuThang } : {}),
            ...(denThang ? { denThang } : {}),
          }
        : asOfDay
          ? { ...(denNgay ? { denNgay } : {}) }
          : {
              ...(tuNgay ? { tuNgay } : {}),
              ...(denNgay ? { denNgay } : {}),
            }),
  };

  const { result, reload } = useRequest<Report>('/baoCao/xem', requestParams);

  const download = async (): Promise<void> => {
    setFailed(false);
    try {
      const stream = await api.stream({
        path: '/baoCao/xuatCsv',
        method: 'POST',
        json: requestParams,
      });
      await saveCsvStream(stream, `bao-cao-${kind}.csv`);
    } catch {
      setFailed(true);
    }
  };

  const classIdByName = new Map<string, number>();
  for (const c of classRows) classIdByName.set(text(c.ten), c.id);

  const studentIdByMa = new Map<string, number>();
  for (const s of studentRows) studentIdByMa.set(text(s.ma), s.id);

  const filteredRows =
    result.state === 'ready'
      ? selectedBar
        ? result.data.rows.filter((row) => {
            if (kind === 'doanhThu') {
              return text(row.thang)?.slice(5) === selectedBar;
            }
            if (kind === 'siSo' || kind === 'chuyenCan') {
              return text(row.lop) === selectedBar;
            }
            return true;
          })
        : result.data.rows
      : [];

  const renderCell = (
    key: string,
    value: unknown,
    row: Record<string, string | number | null>,
  ) => {
    const valText = text(value);
    // A figure of the comparison opens the report it comes from, on the same two months.
    if (kind === 'soSanhCoSo' && key === 'chiSo') {
      return (
        <Button
          type='button'
          variant='link'
          className='h-auto p-0 text-left'
          onClick={() => {
            const month = text(row.thang);
            handleKindChange(text(row.nguon));
            setTuThang(monthBefore(month));
            setDenThang(month);
          }}
        >
          {t(`edu.baoCao.soSanh.${text(row.ma)}`)}
        </Button>
      );
    }
    if (kind === 'viecNhayCam' && key === 'viec') {
      return t(`edu.baoCao.viec.${text(row.ma)}`);
    }
    if (key === 'lop' && valText) {
      const id = classIdByName.get(valText);
      if (id) {
        return <RecordLink to={`/lop/${id}`}>{valText}</RecordLink>;
      }
    }
    if ((key === 'ma' || key === 'hoTen') && row.ma) {
      const id = studentIdByMa.get(text(row.ma));
      if (id) {
        return <RecordLink to={`/hoc-vien/${id}`}>{valText}</RecordLink>;
      }
    }
    return valText;
  };

  return (
    <PageContainer className='mx-auto max-w-5xl'>
      <PageHeader
        title={t('edu.baoCao.title')}
        description={t('edu.baoCao.description')}
        actions={
          canExport && kind !== 'duLieuThieu' ? (
            <Button variant='outline' onClick={() => void download()}>
              {t('edu.baoCao.csv')}
            </Button>
          ) : null
        }
      />
      <div className='mb-6 flex flex-wrap items-end gap-3'>
        <div className='w-56'>
          <SelectField
            id='bc-loai'
            label={t('edu.baoCao.kind')}
            value={kind}
            onChange={handleKindChange}
            options={kinds.map((key) => ({
              value: key,
              label: t(`edu.baoCao.k.${key}`),
            }))}
          />
        </div>

        {branchRows.length > 0 ? (
          <div className='w-44'>
            <SelectField
              id='bc-coso'
              label={t('edu.baoCao.filterBranch')}
              value={coSoId}
              onChange={(val) => {
                setCoSoId(val);
                setLopId('');
              }}
              options={[
                { value: '', label: t('edu.baoCao.allBranches') },
                ...branchRows.map((b) => ({
                  value: String(b.id),
                  label: text(b.ten),
                })),
              ]}
            />
          </div>
        ) : null}

        {availableClasses.length > 0 &&
        !byMonth &&
        !oneMonth &&
        !asOfDay &&
        !snapshot &&
        kind !== 'doanhThu' &&
        kind !== 'duLieuThieu' ? (
          <div className='w-44'>
            <SelectField
              id='bc-lop'
              label={t('edu.baoCao.filterClass')}
              value={lopId}
              onChange={setLopId}
              options={[
                { value: '', label: t('edu.baoCao.allClasses') },
                ...availableClasses.map((c) => ({
                  value: String(c.id),
                  label: text(c.ten),
                })),
              ]}
            />
          </div>
        ) : null}

        {oneMonth ? (
          <div className='w-36'>
            <TextField
              id='bc-thang'
              type='month'
              label={t('edu.baoCao.month')}
              value={denThang}
              onChange={setDenThang}
            />
          </div>
        ) : byMonth ? (
          <>
            <div className='w-36'>
              <TextField
                id='bc-tu-thang'
                type='month'
                label={t('edu.baoCao.fromMonth')}
                value={tuThang}
                onChange={setTuThang}
              />
            </div>
            <div className='w-36'>
              <TextField
                id='bc-den-thang'
                type='month'
                label={t('edu.baoCao.toMonth')}
                value={denThang}
                onChange={setDenThang}
              />
            </div>
          </>
        ) : asOfDay ? (
          <div className='w-36'>
            <TextField
              id='bc-den-ngay'
              type='date'
              label={t('edu.baoCao.toDate')}
              value={denNgay}
              onChange={setDenNgay}
            />
          </div>
        ) : kind === 'chuyenCan' || kind === 'nghiDai' || kind === 'quayLai' ? (
          <>
            <div className='w-36'>
              <TextField
                id='bc-tu-ngay'
                type='date'
                label={t('edu.baoCao.fromDate')}
                value={tuNgay}
                onChange={setTuNgay}
              />
            </div>
            <div className='w-36'>
              <TextField
                id='bc-den-ngay'
                type='date'
                label={t('edu.baoCao.toDate')}
                value={denNgay}
                onChange={setDenNgay}
              />
            </div>
          </>
        ) : null}

        {kind === 'doanhThuGhiNhan' ? (
          <div className='w-44'>
            <SelectField
              id='bc-nhom'
              label={t('edu.baoCao.groupByLabel')}
              value={nhom}
              onChange={setNhom}
              options={['coSo', 'lop', 'hlv'].map((key) => ({
                value: key,
                label: t(`edu.baoCao.group.${key}`),
              }))}
            />
          </div>
        ) : null}

        {hasFilters || selectedBar ? (
          <Button variant='ghost' size='sm' onClick={handleResetFilters}>
            {t('edu.baoCao.filterReset')}
          </Button>
        ) : null}
      </div>

      {kind === 'duLieuThieu' ? (
        <MissingDataReport coSoId={coSoId ? Number(coSoId) : undefined} />
      ) : null}
      {failed ? (
        <p role='alert' className='text-sm text-destructive'>
          {t('edu.common.saveError')}
        </p>
      ) : null}
      {kind === 'duLieuThieu' ? null : result.state === 'loading' ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      ) : result.state === 'error' ? (
        <div role='alert' className='flex flex-col items-start gap-3'>
          <p className='text-sm text-destructive'>
            {result.forbidden
              ? t('edu.errors.PERMISSION_DENIED')
              : t('edu.common.loadError')}
          </p>
          <Button variant='outline' onClick={reload}>
            {t('edu.common.retry')}
          </Button>
        </div>
      ) : filteredRows.length === 0 ? (
        <p className='text-sm text-muted-foreground'>{t('edu.baoCao.empty')}</p>
      ) : (
        <>
          {kind === 'kpiGiuChan' && canPackages && canLedger ? (
            <RenewalBeside tuThang={tuThang} denThang={denThang} />
          ) : null}
          <ReportChart
            kind={kind}
            rows={result.data.rows}
            selected={selectedBar}
            onSelect={setSelectedBar}
          />
          <div className='overflow-x-auto rounded-lg border'>
            <Table>
              <TableHeader>
                <TableRow>
                  {result.data.columns.map((column) => (
                    <TableHead key={column.key}>
                      {kind === 'soSanhCoSo' &&
                      (column.key === 'kyNay' || column.key === 'kyTruoc')
                        ? column.label
                        : t(`edu.baoCao.col.${column.key}`)}
                    </TableHead>
                  ))}
                  {kind === 'soDuAm' && canAdjust ? (
                    <TableHead>{t('edu.common.actions')}</TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.map((row) => (
                  <TableRow key={rowKey(row)}>
                    {result.data.columns.map((column) => (
                      <TableCell key={column.key}>
                        {renderCell(column.key, row[column.key], row)}
                      </TableCell>
                    ))}
                    {kind === 'soDuAm' && canAdjust ? (
                      <TableCell>
                        {studentIdByMa.has(text(row.ma)) ? (
                          <RecordLink
                            to={`/hoc-vien/${studentIdByMa.get(text(row.ma))}`}
                          >
                            {t('edu.baoCao.openToAdjust')}
                          </RecordLink>
                        ) : null}
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {kind === 'doanhThuGhiNhan' || kind === 'hocPhiChuaDay' ? (
            <p className='mt-3 text-xs text-muted-foreground'>
              {t(
                kind === 'doanhThuGhiNhan'
                  ? 'edu.baoCao.ghiNhanDefinitions'
                  : 'edu.baoCao.hocPhiChuaDayDefinitions',
              )}
            </p>
          ) : null}
          {kind === 'kpiGiuChan' ? (
            <p className='mt-3 text-xs text-muted-foreground'>
              {t('edu.baoCao.kpiDefinitions')}
            </p>
          ) : null}
          {kind === 'kpiChamSoc' ? (
            <p className='mt-3 text-xs text-muted-foreground'>
              {t('edu.baoCao.kpiChamSocDefinitions')}
            </p>
          ) : null}
          {kind === 'pheuTuyenSinh' ? (
            <p className='mt-3 text-xs text-muted-foreground'>
              {t('edu.baoCao.pheuTuyenSinhDefinitions')}
            </p>
          ) : null}
          {kind === 'tuyenSinhThoiGianChot' ||
          kind === 'tuyenSinhTonDong' ||
          kind === 'tuyenSinhTaiViec' ? (
            <p className='mt-3 text-xs text-muted-foreground'>
              {t(`edu.baoCao.${kind}Definitions`)}
            </p>
          ) : null}
          {kind === 'roiBo' || kind === 'quayLai' ? (
            <p className='mt-3 text-xs text-muted-foreground'>
              {t(
                kind === 'roiBo'
                  ? 'edu.baoCao.roiBoDefinitions'
                  : 'edu.baoCao.quayLaiDefinitions',
              )}
            </p>
          ) : null}
          {kind === 'taiTuc' ? (
            <p className='mt-3 text-xs text-muted-foreground'>
              {t('edu.baoCao.taiTucDefinitions')}
            </p>
          ) : null}
        </>
      )}
    </PageContainer>
  );
}
