import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { StatusBadge } from '#components/status-badge';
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
import { scheduleChangesOpen } from './format.js';
import { post, text, todayVn, useRequest, useRows } from './kit.js';

interface Holiday {
  id: number;
  tuNgay: string;
  denNgay: string;
  coSoId: number | null;
  lyDo: string;
  trangThai: 'hieu_luc' | 'da_huy';
}

/** The days the center, or one branch, is closed. A holiday is cancelled, never deleted. */
export default function LichNghiPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const holidays = useRequest<Holiday[]>('/lichNghi/danhSach', {});
  const branches = useRows('coSo').loaded;
  const branchRows = branches.state === 'ready' ? branches.rows : [];
  const { can: canClose } = useCan({
    resource: { type: 'composite', id: 'edu.buoiHoc' },
    action: 'nghi',
  });
  // Closing the whole center belongs to whoever manages the branches.
  const { can: canCloseAll } = useCan({
    resource: { type: 'composite', id: 'edu.coSo' },
    action: 'manage',
  });
  const open = scheduleChangesOpen(todayVn());
  const [adding, setAdding] = useState(false);
  const [cancelling, setCancelling] = useState<Holiday>();

  const scope = (id: number | null): string =>
    id === null
      ? t('edu.lichNghi.allCenter')
      : text(branchRows.find((row) => row.id === id)?.ten);

  return (
    <PageContainer className='mx-auto max-w-5xl'>
      <PageHeader
        title={t('edu.lichNghi.title')}
        description={t('edu.lichNghi.description')}
        actions={
          canClose && open ? (
            <Button size='sm' onClick={() => setAdding(true)}>
              {t('edu.lichNghi.add')}
            </Button>
          ) : null
        }
      />
      {holidays.result.state === 'loading' ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      ) : holidays.result.state === 'error' ? (
        <p role='alert' className='text-sm text-destructive'>
          {t('edu.common.loadError')}
        </p>
      ) : holidays.result.data.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.lichNghi.empty')}
        </p>
      ) : (
        <div className='overflow-x-auto rounded-xl border bg-card'>
          <Table>
            <TableHeader>
              <TableRow>
                {['from', 'to', 'scope', 'reason', 'status'].map((key) => (
                  <TableHead key={key}>{t(`edu.lichNghi.${key}`)}</TableHead>
                ))}
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {holidays.result.data.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>{item.tuNgay}</TableCell>
                  <TableCell>{item.denNgay}</TableCell>
                  <TableCell>{scope(item.coSoId)}</TableCell>
                  <TableCell>{item.lyDo}</TableCell>
                  <TableCell>
                    <StatusBadge
                      tone={
                        item.trangThai === 'hieu_luc' ? 'success' : 'neutral'
                      }
                    >
                      {t(`edu.lichNghi.state.${item.trangThai}`)}
                    </StatusBadge>
                  </TableCell>
                  <TableCell className='text-right'>
                    {canClose &&
                    open &&
                    item.trangThai === 'hieu_luc' &&
                    item.tuNgay >= todayVn() &&
                    (item.coSoId !== null || canCloseAll) ? (
                      <Button
                        size='sm'
                        variant='outline'
                        onClick={() => setCancelling(item)}
                      >
                        {t('edu.lichNghi.cancel')}
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {adding ? (
        <AddHoliday
          branches={branchRows.map((row) => ({
            value: String(row.id),
            label: text(row.ten),
          }))}
          allowAll={canCloseAll}
          onClose={() => setAdding(false)}
          onDone={holidays.reload}
        />
      ) : null}
      {cancelling ? (
        <FormDialog
          open
          title={t('edu.lichNghi.cancelTitle', { reason: cancelling.lyDo })}
          description={t('edu.lichNghi.cancelHint')}
          submitLabel={t('edu.lichNghi.cancel')}
          onClose={() => setCancelling(undefined)}
          onSubmit={async () => {
            await post(api, '/lichNghi/huy', { id: cancelling.id });
            holidays.reload();
          }}
        />
      ) : null}
    </PageContainer>
  );
}

function AddHoliday(props: {
  readonly branches: readonly { value: string; label: string }[];
  readonly allowAll: boolean;
  readonly onClose: () => void;
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [branch, setBranch] = useState(props.allowAll ? 'all' : '');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const input = {
    tuNgay: from,
    denNgay: to,
    coSoId: branch === 'all' ? null : Number(branch),
    lyDo: reason.trim(),
  };

  return (
    <FormDialog
      open
      title={t('edu.lichNghi.addTitle')}
      submitLabel={t('edu.lichNghi.save')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/lichNghi/tao', input);
        props.onDone();
      }}
    >
      <SelectField
        id='holiday-scope'
        label={t('edu.lichNghi.scope')}
        value={branch}
        required
        onChange={setBranch}
        options={[
          ...(props.allowAll
            ? [{ value: 'all', label: t('edu.lichNghi.allCenter') }]
            : []),
          ...props.branches,
        ]}
      />
      <TextField
        id='holiday-from'
        label={t('edu.lichNghi.from')}
        type='date'
        value={from}
        required
        onChange={setFrom}
      />
      <TextField
        id='holiday-to'
        label={t('edu.lichNghi.to')}
        type='date'
        value={to}
        required
        onChange={setTo}
      />
      <TextField
        id='holiday-reason'
        label={t('edu.lichNghi.reason')}
        value={reason}
        required
        onChange={setReason}
      />
      {branch && from && to && to >= from ? (
        <Preview input={{ ...input, lyDo: input.lyDo || '-' }} />
      ) : null}
    </FormDialog>
  );
}

/** What saving would close, asked from the server without saving. */
function Preview({
  input,
}: {
  readonly input: {
    tuNgay: string;
    denNgay: string;
    coSoId: number | null;
    lyDo: string;
  };
}): ReactElement | null {
  const { t } = useTranslation();
  // The reason does not change the count, so it is not sent again on every keystroke.
  const { result } = useRequest<{
    soBuoi: number;
    soLop: number;
    daDiemDanh: { ngay: string; gioBatDau: string; tenLop: string }[];
  }>('/lichNghi/tao', { ...input, lyDo: '-', xemTruoc: true });
  if (result.state !== 'ready') return null;
  if (result.data.daDiemDanh.length) {
    return (
      <div role='alert' className='text-sm text-destructive'>
        <p>{t('edu.errors.EDU_HOLIDAY_SESSIONS_MARKED')}</p>
        <ul className='list-disc pl-5'>
          {result.data.daDiemDanh.map((row) => (
            <li key={`${row.tenLop}-${row.ngay}-${row.gioBatDau}`}>
              {`${row.tenLop} · ${row.ngay} ${row.gioBatDau}`}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <p className='text-sm text-muted-foreground'>
      {t('edu.lichNghi.preview', {
        sessions: result.data.soBuoi,
        classes: result.data.soLop,
      })}
    </p>
  );
}
