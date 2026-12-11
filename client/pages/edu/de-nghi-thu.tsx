import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import { formatMoney } from './format.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { post, todayVn, useRequest } from './kit.js';
import { useNoFundNotice } from './no-fund-notice.js';

interface Demand {
  readonly id: number;
  readonly ma: string;
  readonly hocVienId: number;
  readonly tenGoi: string;
  readonly dotThu: number;
  readonly soTien: number;
  readonly hanNop: string | null;
  readonly noiDungCk: string;
  readonly trangThai: string;
  readonly quaHan: boolean;
}

interface DemandList {
  readonly tong: number;
  readonly rows: readonly Demand[];
}

const METHODS = ['chuyen_khoan', 'tien_mat'] as const;

/**
 * The demands to pay of a family (D1-09a), the "Đề nghị thu" tab of the tuition page. The amount, the code and the
 * transfer note are the server's: this screen only picks the student (the one open in the cashier) and the package, and
 * confirms or cancels. Confirming records the payment through the same instalment payment the cashier uses.
 */
export function DemandSection(props: {
  readonly studentId: string;
  readonly reloadKey: number;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const [creating, setCreating] = useState(false);
  const [confirming, setConfirming] = useState<Demand>();
  const [cancelling, setCancelling] = useState<Demand>();
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.deNghiThu' },
    action: 'manage',
  });
  const { result, reload } = useRequest<DemandList>('/deNghiThu/danhSach', {
    limit: 100,
    reload: props.reloadKey,
  });
  const data = result.state === 'ready' ? result.data : undefined;
  const changed = (): void => {
    reload();
    props.onChanged();
  };
  return (
    <section className='flex flex-col gap-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div>
          <h2 className='text-lg font-semibold'>{t('edu.deNghiThu.title')}</h2>
          <p className='text-sm text-muted-foreground'>
            {t('edu.deNghiThu.hint')}
          </p>
        </div>
        {canManage ? (
          <Button
            disabled={props.studentId === ''}
            onClick={() => setCreating(true)}
          >
            {t('edu.deNghiThu.create')}
          </Button>
        ) : null}
      </div>
      {data && data.rows.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('edu.deNghiThu.ma')}</TableHead>
              <TableHead>{t('edu.deNghiThu.goi')}</TableHead>
              <TableHead>{t('edu.deNghiThu.soTien')}</TableHead>
              <TableHead>{t('edu.deNghiThu.hanNop')}</TableHead>
              <TableHead>{t('edu.deNghiThu.noiDungCk')}</TableHead>
              <TableHead>{t('edu.deNghiThu.trangThai')}</TableHead>
              {canManage ? (
                <TableHead>{t('edu.common.actions')}</TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>{row.ma}</TableCell>
                <TableCell>
                  {row.tenGoi} ({t('edu.deNghiThu.dot', { count: row.dotThu })})
                </TableCell>
                <TableCell>{formatMoney(row.soTien)}</TableCell>
                <TableCell>{row.hanNop ?? ''}</TableCell>
                <TableCell>{row.noiDungCk}</TableCell>
                <TableCell>
                  {row.trangThai === 'mo' && row.quaHan
                    ? t('edu.deNghiThu.status.quaHan')
                    : t(`edu.deNghiThu.status.${row.trangThai}`)}
                </TableCell>
                {canManage ? (
                  <TableCell>
                    {row.trangThai === 'mo' ? (
                      <div className='flex gap-2'>
                        <Button size='sm' onClick={() => setConfirming(row)}>
                          {t('edu.deNghiThu.confirm')}
                        </Button>
                        <Button
                          size='sm'
                          variant='outline'
                          onClick={() => setCancelling(row)}
                        >
                          {t('edu.deNghiThu.cancel')}
                        </Button>
                      </div>
                    ) : null}
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className='text-sm text-muted-foreground'>
          {t('edu.deNghiThu.empty')}
        </p>
      )}
      {creating ? (
        <CreateDemandDialog
          studentId={props.studentId}
          onClose={() => setCreating(false)}
          onSaved={changed}
        />
      ) : null}
      {confirming ? (
        <ConfirmDialog
          demand={confirming}
          onClose={() => setConfirming(undefined)}
          onSaved={changed}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          demand={cancelling}
          onClose={() => setCancelling(undefined)}
          onSaved={changed}
        />
      ) : null}
    </section>
  );
}

/** Also opened from the tuition notice (`phieu-bao/demand.tsx`), with the package filled in. */
export function CreateDemandDialog(props: {
  readonly studentId: string;
  readonly initialPackageId?: string;
  readonly initialSessions?: string;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [packageId, setPackageId] = useState(props.initialPackageId ?? '');
  const [sessions, setSessions] = useState(props.initialSessions ?? '');
  const [deadline, setDeadline] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.deNghiThu.createTitle')}
      description={t('edu.deNghiThu.createHint')}
      submitLabel={t('edu.deNghiThu.create')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/deNghiThu/tao', {
          hocVienId: Number(props.studentId),
          goiHocId: packageId === '' ? null : Number(packageId),
          ...(packageId === '' && sessions !== ''
            ? { soBuoi: Number(sessions) }
            : {}),
          ...(deadline !== '' ? { hanNop: deadline } : {}),
        });
        props.onSaved();
      }}
    >
      <TextField
        id='dn-goi'
        label={t('edu.deNghiThu.packageId')}
        hint={t('edu.deNghiThu.packageIdHint')}
        type='number'
        value={packageId}
        onChange={setPackageId}
      />
      <TextField
        id='dn-so-buoi'
        label={t('edu.deNghiThu.sessions')}
        hint={t('edu.deNghiThu.sessionsHint')}
        type='number'
        value={sessions}
        onChange={setSessions}
      />
      <TextField
        id='dn-han-nop'
        label={t('edu.deNghiThu.hanNop')}
        type='date'
        value={deadline}
        onChange={setDeadline}
      />
    </FormDialog>
  );
}

function ConfirmDialog(props: {
  readonly demand: Demand;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [method, setMethod] = useState<string>(METHODS[0]);
  const [date, setDate] = useState(() => todayVn());
  const noFundNotice = useNoFundNotice();
  return (
    <FormDialog
      open
      title={t('edu.deNghiThu.confirmTitle', {
        ma: props.demand.ma,
        amount: formatMoney(props.demand.soTien),
      })}
      description={t('edu.deNghiThu.confirmHint')}
      submitLabel={t('edu.deNghiThu.confirm')}
      onClose={props.onClose}
      onSubmit={async () => {
        noFundNotice(
          await post(api, '/deNghiThu/xacNhanDaThu', {
            id: props.demand.id,
            hinhThuc: method,
            ngay: date,
          }),
        );
        props.onSaved();
      }}
    >
      <SelectField
        id='dn-hinh-thuc'
        label={t('edu.deNghiThu.method')}
        value={method}
        required
        onChange={setMethod}
        options={METHODS.map((value) => ({
          value,
          label: t(`edu.deNghiThu.methods.${value}`),
        }))}
      />
      <TextField
        id='dn-ngay'
        label={t('edu.deNghiThu.date')}
        type='date'
        value={date}
        required
        onChange={setDate}
      />
    </FormDialog>
  );
}

function CancelDialog(props: {
  readonly demand: Demand;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.deNghiThu.cancelTitle', { ma: props.demand.ma })}
      description={t('edu.deNghiThu.cancelHint')}
      submitLabel={t('edu.deNghiThu.cancel')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/deNghiThu/huy', {
          id: props.demand.id,
          lyDo: reason,
        });
        props.onSaved();
      }}
    >
      <TextField
        id='dn-ly-do'
        label={t('edu.deNghiThu.reason')}
        value={reason}
        required
        onChange={setReason}
      />
    </FormDialog>
  );
}
