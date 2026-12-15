import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useCallback, useState, type ReactElement } from 'react';
import { useSearchParams } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RecordLink } from '#components/record-link';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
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
  CERT_REASON_MAX,
  type CertificateList,
  type CertificateRow,
  type PendingCertificateList,
  type PendingCertificateRow,
} from '../../../../shared/edu-chung-nhan.js';
import { FormDialog, TextField } from '../form-parts.js';
import { formatDayVn } from '../format.js';
import { PAGE_SIZE, post, useRequest, type Result } from '../kit.js';
import { CertificatePrint } from './phieu.js';

/**
 * "Chứng nhận" (`/chung-nhan`, D4-06): the level-ups waiting for a certificate, and those issued (`?tab=da-cap`). It
 * opens with the page grant of the tests page; what is listed and which buttons show is decided by `edu.chungNhan`:
 * `view` reads and prints, `manage` issues, `revoke` takes back.
 */
export default function ChungNhanPage(): ReactElement {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'da-cap' ? 'da-cap' : 'cho-cap';
  return (
    <PageContainer className='mx-auto max-w-5xl'>
      <PageHeader
        title={t('edu.chungNhan.title')}
        description={t('edu.chungNhan.description')}
      />
      <Tabs
        value={tab}
        onValueChange={(value) =>
          setParams(value === 'da-cap' ? { tab: 'da-cap' } : {})
        }
      >
        <TabsList aria-label={t('edu.chungNhan.title')}>
          <TabsTrigger value='cho-cap'>
            {t('edu.chungNhan.tab.pending')}
          </TabsTrigger>
          <TabsTrigger value='da-cap'>
            {t('edu.chungNhan.tab.issued')}
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {tab === 'da-cap' ? <IssuedTab /> : <PendingTab />}
    </PageContainer>
  );
}

function useLevels(): (from: string | null, to: string) => string {
  const { t } = useTranslation();
  return (from, to) =>
    from
      ? `${t(`edu.level.${from}`)} → ${t(`edu.level.${to}`)}`
      : t(`edu.level.${to}`);
}

/** Loading, a failure with a retry, or an empty list; otherwise the rows. */
function ListState<T extends { tong: number; danhSach: readonly unknown[] }>({
  result,
  reload,
  empty,
  children,
}: {
  readonly result: Result<T>;
  readonly reload: () => void;
  readonly empty: string;
  readonly children: (data: T) => ReactElement;
}): ReactElement {
  const { t } = useTranslation();
  if (result.state === 'loading')
    return (
      <p role='status' className='text-sm text-muted-foreground'>
        {t('edu.common.loading')}
      </p>
    );
  if (result.state === 'error')
    return (
      <div className='flex items-center gap-3'>
        <p role='alert' className='text-sm'>
          {t('edu.errors.generic')}
        </p>
        <Button variant='outline' size='sm' onClick={reload}>
          {t('edu.common.retry')}
        </Button>
      </div>
    );
  if (result.data.danhSach.length === 0)
    return <p className='text-sm text-muted-foreground'>{empty}</p>;
  return children(result.data);
}

function Pages({
  page,
  total,
  onPage,
}: {
  readonly page: number;
  readonly total: number;
  readonly onPage: (page: number) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (pages <= 1 && page === 1) return null;
  return (
    <div className='flex items-center justify-end gap-2 text-sm'>
      <Button
        variant='outline'
        size='sm'
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        {t('edu.common.prev')}
      </Button>
      <span>
        {page}/{pages}
      </span>
      <Button
        variant='outline'
        size='sm'
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        {t('edu.common.next')}
      </Button>
    </div>
  );
}

function PendingTab(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const levels = useLevels();
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.chungNhan' },
    action: 'manage',
  });
  const [page, setPage] = useState(1);
  const [issuing, setIssuing] = useState<PendingCertificateRow>();
  const [requireTest, setRequireTest] = useState(false);
  const { result, reload } = useRequest<PendingCertificateList>(
    '/chungNhan/choCap',
    { trang: page, limit: PAGE_SIZE },
  );
  return (
    <section className='flex flex-col gap-4'>
      <ListState
        result={result}
        reload={reload}
        empty={t('edu.chungNhan.pending.empty')}
      >
        {(data) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('edu.chungNhan.col.student')}</TableHead>
                <TableHead>{t('edu.chungNhan.col.levels')}</TableHead>
                <TableHead>{t('edu.chungNhan.col.date')}</TableHead>
                <TableHead>{t('edu.chungNhan.col.test')}</TableHead>
                {canManage ? (
                  <TableHead>{t('edu.chungNhan.col.actions')}</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.danhSach.map((row) => (
                <TableRow key={row.lenCapId}>
                  <TableCell>
                    <RecordLink to={`/hoc-vien/${row.hocVienId}`}>
                      {row.hoTen} ({row.ma})
                    </RecordLink>
                  </TableCell>
                  <TableCell>{levels(row.tuCap, row.denCap)}</TableCell>
                  <TableCell>{formatDayVn(row.ngayLenCap)}</TableCell>
                  <TableCell>
                    <StatusBadge
                      size='sm'
                      tone={row.coBaiDat ? 'success' : 'neutral'}
                    >
                      {t(
                        row.coBaiDat
                          ? 'edu.chungNhan.test.passed'
                          : 'edu.chungNhan.test.none',
                      )}
                    </StatusBadge>
                  </TableCell>
                  {canManage ? (
                    <TableCell>
                      <Button
                        size='sm'
                        onClick={() => {
                          setRequireTest(false);
                          setIssuing(row);
                        }}
                      >
                        {t('edu.chungNhan.issue.button')}
                      </Button>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </ListState>
      <Pages
        page={page}
        total={result.state === 'ready' ? result.data.tong : 0}
        onPage={setPage}
      />
      {issuing ? (
        <FormDialog
          open
          title={t('edu.chungNhan.issue.button')}
          description={t('edu.chungNhan.issue.description', {
            name: issuing.hoTen,
            levels: levels(issuing.tuCap, issuing.denCap),
          })}
          submitLabel={t('edu.chungNhan.issue.button')}
          onClose={() => setIssuing(undefined)}
          onSubmit={async () => {
            await post(api, '/chungNhan/cap', {
              lenCapId: issuing.lenCapId,
              yeuCauBaiDat: requireTest,
            });
            reload();
          }}
        >
          <label className='flex items-center gap-2 text-sm'>
            <Checkbox
              checked={requireTest}
              onCheckedChange={(checked) => setRequireTest(checked === true)}
            />
            {t('edu.chungNhan.issue.requireTest')}
          </label>
        </FormDialog>
      ) : null}
    </section>
  );
}

function IssuedTab(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const levels = useLevels();
  const { can: canRevoke } = useCan({
    resource: { type: 'composite', id: 'edu.chungNhan' },
    action: 'revoke',
  });
  const [page, setPage] = useState(1);
  const [printing, setPrinting] = useState<number>();
  const [printError, setPrintError] = useState<string>();
  const [revoking, setRevoking] = useState<CertificateRow>();
  const [reason, setReason] = useState('');
  const donePrinting = useCallback(() => setPrinting(undefined), []);
  const { result, reload } = useRequest<CertificateList>(
    '/chungNhan/danhSach',
    { trang: page, limit: PAGE_SIZE },
  );
  const settings = result.state === 'ready' ? result.data.cauHinh : undefined;
  return (
    <section className='flex flex-col gap-4'>
      {settings && !settings.trangTraCuuMo ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.chungNhan.warn.closed')}
        </p>
      ) : null}
      {settings && !settings.daCauHinhUrl ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.chungNhan.warn.defaultUrl', { url: settings.urlTraCuu })}
        </p>
      ) : null}
      {printError ? (
        <p role='alert' className='text-sm font-medium text-destructive'>
          {printError}
        </p>
      ) : null}
      <ListState
        result={result}
        reload={reload}
        empty={t('edu.chungNhan.issued.empty')}
      >
        {(data) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('edu.chungNhan.col.code')}</TableHead>
                <TableHead>{t('edu.chungNhan.col.student')}</TableHead>
                <TableHead>{t('edu.chungNhan.col.levels')}</TableHead>
                <TableHead>{t('edu.chungNhan.col.issuedOn')}</TableHead>
                <TableHead>{t('edu.chungNhan.col.status')}</TableHead>
                <TableHead>{t('edu.chungNhan.col.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.danhSach.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className='font-mono'>{row.maChungNhan}</TableCell>
                  <TableCell>
                    <RecordLink to={`/hoc-vien/${row.hocVienId}`}>
                      {row.hoTen} ({row.ma})
                    </RecordLink>
                  </TableCell>
                  <TableCell>{levels(row.tuCap, row.denCap)}</TableCell>
                  <TableCell>{formatDayVn(row.ngayCap)}</TableCell>
                  <TableCell>
                    <StatusBadge
                      size='sm'
                      tone={
                        row.trangThai === 'hieu_luc' ? 'success' : 'warning'
                      }
                    >
                      {t(`edu.chungNhan.status.${row.trangThai}`)}
                    </StatusBadge>
                  </TableCell>
                  <TableCell>
                    {row.trangThai === 'hieu_luc' ? (
                      <div className='flex flex-wrap gap-2'>
                        <Button
                          variant='outline'
                          size='sm'
                          disabled={printing !== undefined}
                          onClick={() => {
                            setPrintError(undefined);
                            setPrinting(row.id);
                          }}
                        >
                          {t('edu.chungNhan.print')}
                        </Button>
                        {canRevoke ? (
                          <Button
                            variant='outline'
                            size='sm'
                            onClick={() => {
                              setReason('');
                              setRevoking(row);
                            }}
                          >
                            {t('edu.chungNhan.revoke.button')}
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </ListState>
      <Pages
        page={page}
        total={result.state === 'ready' ? result.data.tong : 0}
        onPage={setPage}
      />
      {printing !== undefined ? (
        <CertificatePrint
          certificateId={printing}
          onDone={donePrinting}
          onError={setPrintError}
        />
      ) : null}
      {revoking ? (
        <FormDialog
          open
          title={t('edu.chungNhan.revoke.button')}
          description={t('edu.chungNhan.revoke.description', {
            code: revoking.maChungNhan,
          })}
          submitLabel={t('edu.chungNhan.revoke.button')}
          onClose={() => setRevoking(undefined)}
          onSubmit={async () => {
            await post(api, '/chungNhan/thuHoi', {
              id: revoking.id,
              lyDo: reason.trim(),
            });
            reload();
          }}
        >
          <TextField
            id='chung-nhan-ly-do'
            label={t('edu.chungNhan.revoke.reason')}
            value={reason}
            onChange={(value) => setReason(value.slice(0, CERT_REASON_MAX))}
            required
          />
        </FormDialog>
      ) : null}
    </section>
  );
}
