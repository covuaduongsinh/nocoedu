import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useState, type ReactElement } from 'react';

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
import { CloseDialog } from './khoa-ky-dialog.js';
import { ExtraPay, type ExtraRow } from './ky-luong-khoan-them.js';
import { SalaryQrDialog } from './ky-luong-qr.js';
import { Advances, type AdvanceRow } from './ky-luong-ung.js';
import { post, todayVn, useRequest } from './kit.js';
import { PaySentence, PayslipDialog } from './phieu-luong.js';
import type { PayExplanation } from './phieu-luong-cau.js';

interface PayRow {
  readonly userId: string;
  readonly ten: string;
  readonly thuong: number;
  readonly khoanThem?: number;
  readonly tong: number;
  /** The line as a sentence (E-08). */
  readonly phepTinh?: PayExplanation;
}

interface PeriodView {
  readonly daKhoa: boolean;
  readonly khoaLuc: string | null;
  readonly batDauTu: string;
  readonly rows: readonly PayRow[];
  readonly khoanThem?: readonly ExtraRow[];
  readonly ung?: readonly AdvanceRow[];
  readonly conUng?: readonly {
    readonly userId: string;
    readonly conLai: number;
  }[];
  readonly tong: number;
  readonly bacDangDung: readonly {
    readonly tuHocVien: number;
    readonly tienMotBuoi: number;
  }[];
  readonly daChi: readonly {
    readonly id: number;
    readonly userId: string;
    readonly soTien: number;
    readonly truUng?: number;
    readonly soChungTu: string;
  }[];
}

type Payout = PeriodView['daChi'][number];

interface Fund {
  readonly id: number;
  readonly ten: string;
  readonly soDu: number;
}

/**
 * The pay period of a month (L5-2): the bonus by headcount, closing the month (the administrator), paying a coach from a
 * fund (the accountant), cancelling a payment (the administrator) and the CSV for the accounting export. Every figure comes from the server; this screen only
 * collects the month, the fund and the date.
 */
export function PayPeriodSection(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  // The month that is closed and paid is the one that just ended.
  const [month, setMonth] = useState(() => previousMonth(todayVn()));
  const [closing, setClosing] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [paying, setPaying] = useState<PayRow>();
  const [transferring, setTransferring] = useState<PayRow>();
  const [slipOf, setSlipOf] = useState<PayRow>();
  const [cancelling, setCancelling] = useState<{ row: PayRow; paid: Payout }>();
  const [tiers, setTiers] = useState(false);
  const { can: canFinalize } = useCan({
    resource: { type: 'composite', id: 'edu.luong' },
    action: 'finalize',
  });
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.luong' },
    action: 'manage',
  });
  const { can: canPay } = useCan({
    resource: { type: 'composite', id: 'edu.soQuy' },
    action: 'manage',
  });
  // The salary QR carries the whole account number: only whoever reads the accounts (the administrator) gets it (E-09).
  const { can: canSeeAccounts } = useCan({
    resource: { type: 'composite', id: 'edu.hoSoGv' },
    action: 'manage',
  });
  const accounts = useCoachesWithAccount(canSeeAccounts && canPay);
  const { result, reload } = useRequest<PeriodView>('/kyLuong/xem', {
    thang: month,
  });
  const data = result.state === 'ready' ? result.data : undefined;
  const open = data !== undefined && month >= data.batDauTu;
  const paidBy = (userId: string) =>
    data?.daChi.find((row) => row.userId === userId);
  const download = async (): Promise<void> => {
    const answer = (await post(api, '/kyLuong/xuatCsv', { thang: month })) as {
      data: { tenTep: string; csv: string };
    };
    const url = URL.createObjectURL(
      new Blob([`﻿${answer.data.csv}`], { type: 'text/csv' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = answer.data.tenTep;
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <section className='mx-auto w-full max-w-6xl px-4 pb-8'>
      <h2 className='mb-1 text-lg font-semibold'>{t('edu.kyLuong.title')}</h2>
      <p className='mb-3 text-sm text-muted-foreground'>
        {t('edu.kyLuong.hint')}
      </p>
      <div className='mb-3 flex flex-wrap items-end gap-3'>
        <div className='max-w-48'>
          <TextField
            id='ky-luong-thang'
            label={t('edu.hoSoGv.thang')}
            type='month'
            value={month}
            onChange={setMonth}
          />
        </div>
        {data ? (
          <p className='text-sm'>
            {data.daKhoa ? t('edu.kyLuong.closed') : t('edu.kyLuong.notClosed')}
          </p>
        ) : null}
        {open && canManage && !data.daKhoa ? (
          <Button variant='outline' onClick={() => setTiers(true)}>
            {t('edu.kyLuong.tiers')}
          </Button>
        ) : null}
        {open && canFinalize && !data.daKhoa ? (
          <Button onClick={() => setClosing(true)}>
            {t('edu.kyLuong.close')}
          </Button>
        ) : null}
        {data?.daKhoa && canFinalize && data.daChi.length === 0 ? (
          <Button variant='outline' onClick={() => setReopening(true)}>
            {t('edu.kyLuong.reopen')}
          </Button>
        ) : null}
        {data ? (
          <Button variant='outline' onClick={() => void download()}>
            {t('edu.kyLuong.csv')}
          </Button>
        ) : null}
      </div>
      {data && data.bacDangDung.length > 0 ? (
        <p className='mb-3 text-sm text-muted-foreground'>
          {t('edu.kyLuong.tiersNow', {
            steps: data.bacDangDung
              .map(
                (step) =>
                  `${step.tuHocVien}+: ${formatMoney(step.tienMotBuoi)}`,
              )
              .join('; '),
          })}
        </p>
      ) : null}
      {data && data.rows.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('edu.hoSoGv.tenVietTat')}</TableHead>
              <TableHead>{t('edu.kyLuong.bonus')}</TableHead>
              <TableHead>{t('edu.kyLuong.extraColumn')}</TableHead>
              <TableHead>{t('edu.hoSoGv.tong')}</TableHead>
              <TableHead>{t('edu.kyLuong.paid')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.rows.map((row) => {
              const paid = paidBy(row.userId);
              return (
                <TableRow key={row.userId}>
                  <TableCell className='max-w-md whitespace-normal'>
                    <div className='flex flex-wrap items-center gap-2'>
                      <span>{row.ten}</span>
                      <Button
                        size='sm'
                        variant='ghost'
                        onClick={() => setSlipOf(row)}
                      >
                        {t('edu.phieuLuong.slip.button')}
                      </Button>
                    </div>
                    {/* The flag is for who can act on it: the administrator. */}
                    <PaySentence
                      line={row.phepTinh}
                      withMoney
                      showFlag={canFinalize}
                    />
                  </TableCell>
                  <TableCell>{formatMoney(row.thuong)}</TableCell>
                  <TableCell>{formatMoney(row.khoanThem ?? 0)}</TableCell>
                  <TableCell>{formatMoney(row.tong)}</TableCell>
                  <TableCell>
                    {paid ? (
                      <span className='flex flex-wrap items-center gap-2'>
                        {paid.soChungTu || t('edu.kyLuong.advance.coveredAll')}
                        {paid.truUng ? (
                          <span className='text-xs text-muted-foreground'>
                            {t('edu.kyLuong.advance.deducted', {
                              amount: formatMoney(paid.truUng),
                            })}
                          </span>
                        ) : null}
                        {canFinalize ? (
                          <Button
                            size='sm'
                            variant='ghost'
                            onClick={() => setCancelling({ row, paid })}
                          >
                            {t('edu.kyLuong.cancelPay')}
                          </Button>
                        ) : null}
                      </span>
                    ) : data.daKhoa && canPay && row.tong > 0 ? (
                      <span className='flex flex-wrap items-center gap-2'>
                        <Button
                          size='sm'
                          variant='outline'
                          onClick={() => setPaying(row)}
                        >
                          {t('edu.kyLuong.pay')}
                        </Button>
                        {accounts.has(row.userId) ? (
                          <Button
                            size='sm'
                            variant='outline'
                            onClick={() => setTransferring(row)}
                          >
                            {t('edu.kyLuong.qr.button')}
                          </Button>
                        ) : null}
                      </span>
                    ) : null}
                  </TableCell>
                </TableRow>
              );
            })}
            <TableRow>
              <TableCell colSpan={3}>{t('edu.hoSoGv.tongCong')}</TableCell>
              <TableCell colSpan={2}>{formatMoney(data.tong)}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      ) : null}
      {data && open ? (
        <ExtraPay
          thang={month}
          people={data.rows}
          rows={data.khoanThem ?? []}
          canWrite={canManage && !data.daKhoa}
          onSaved={reload}
        />
      ) : null}
      {data && open ? (
        <Advances
          people={data.rows}
          rows={data.ung ?? []}
          canGive={canPay}
          canCancel={canFinalize}
          onSaved={reload}
        />
      ) : null}
      {closing ? (
        <CloseDialog
          thang={month}
          onClose={() => setClosing(false)}
          onSaved={reload}
        />
      ) : null}
      {reopening ? (
        <ReopenDialog
          thang={month}
          onClose={() => setReopening(false)}
          onSaved={reload}
        />
      ) : null}
      {tiers ? (
        <TiersDialog
          thang={month}
          onClose={() => setTiers(false)}
          onSaved={reload}
        />
      ) : null}
      {cancelling ? (
        <CancelPayDialog
          row={cancelling.row}
          paid={cancelling.paid}
          onClose={() => setCancelling(undefined)}
          onSaved={reload}
        />
      ) : null}
      {transferring ? (
        <SalaryQrDialog
          thang={month}
          userId={transferring.userId}
          name={transferring.ten}
          onClose={() => setTransferring(undefined)}
          onSaved={reload}
        />
      ) : null}
      {slipOf ? (
        <PayslipDialog
          thang={month}
          userId={slipOf.userId}
          showFlag={canFinalize}
          onClose={() => setSlipOf(undefined)}
        />
      ) : null}
      {paying ? (
        <PayDialog
          thang={month}
          row={paying}
          owed={
            data?.conUng?.find((item) => item.userId === paying.userId)
              ?.conLai ?? 0
          }
          onClose={() => setPaying(undefined)}
          onSaved={reload}
        />
      ) : null}
    </section>
  );
}

/** The coaches who have a payee account; asked only when `enabled` (the administrator), else empty. */
function useCoachesWithAccount(enabled: boolean): {
  readonly has: (userId: string) => boolean;
} {
  const api = useApiClient();
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    api
      .request<{ data: { userIds: readonly string[] } }>({
        path: '/kyLuong/maQr/danhSach',
        method: 'POST',
        json: {},
      })
      .then((response) => {
        if (live) setIds(new Set(response.data.userIds));
      })
      .catch(() => {
        // No list, no button: paying stays possible through the ordinary button.
        if (live) setIds(new Set());
      });
    return () => {
      live = false;
    };
  }, [api, enabled]);
  return { has: (userId) => enabled && ids.has(userId) };
}

/** `YYYY-MM` of the month before the day given. */
function previousMonth(day: string): string {
  const [year, month] = day.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7);
}

function TiersDialog(props: {
  readonly thang: string;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [text, setText] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.kyLuong.tiersTitle', { month: props.thang })}
      description={t('edu.kyLuong.tiersHint')}
      onClose={props.onClose}
      onSubmit={async () => {
        // One step per line: "6 20000" is 20.000 more per session from 6 students.
        const bac = text
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line !== '')
          .map((line) => {
            const [from, amount] = line.split(/[\s:;,]+/u);
            return {
              tuHocVien: Number(from),
              tienMotBuoi: Number(amount),
            };
          });
        await post(api, '/kyLuong/bac/dat', { tuThang: props.thang, bac });
        props.onSaved();
      }}
    >
      <TextField
        id='ky-luong-bac'
        label={t('edu.kyLuong.tiersField')}
        hint={t('edu.kyLuong.tiersFieldHint')}
        value={text}
        required
        onChange={setText}
      />
    </FormDialog>
  );
}

function ReopenDialog(props: {
  readonly thang: string;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.kyLuong.reopenTitle', { month: props.thang })}
      description={t('edu.kyLuong.reopenHint')}
      submitLabel={t('edu.kyLuong.reopen')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/kyLuong/moLai', {
          thang: props.thang,
          lyDo: reason,
        });
        props.onSaved();
      }}
    >
      <TextField
        id='ky-luong-ly-do-mo'
        label={t('edu.kyLuong.reopenReason')}
        value={reason}
        required
        onChange={setReason}
      />
    </FormDialog>
  );
}

function CancelPayDialog(props: {
  readonly row: PayRow;
  readonly paid: Payout;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.kyLuong.cancelPayTitle', {
        name: props.row.ten,
        amount: formatMoney(props.paid.soTien),
      })}
      description={t('edu.kyLuong.cancelPayHint', {
        number: props.paid.soChungTu,
      })}
      submitLabel={t('edu.kyLuong.cancelPay')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/kyLuong/huyChi', {
          chiLuongId: props.paid.id,
          lyDo: reason,
        });
        props.onSaved();
      }}
    >
      <TextField
        id='ky-luong-ly-do-huy'
        label={t('edu.kyLuong.cancelReason')}
        value={reason}
        required
        onChange={setReason}
      />
    </FormDialog>
  );
}

function PayDialog(props: {
  readonly thang: string;
  readonly row: PayRow;
  /** What is still owed of advances: it comes out of this payment, down to zero. */
  readonly owed: number;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [fund, setFund] = useState('');
  const deducted = Math.min(props.owed, props.row.tong);
  const [date, setDate] = useState(() => todayVn());
  const funds = useRequest<{ quy: readonly Fund[] }>('/soQuy/quy/danhSach', {});
  const list = funds.result.state === 'ready' ? funds.result.data.quy : [];
  return (
    <FormDialog
      open
      title={t('edu.kyLuong.payTitle', {
        name: props.row.ten,
        amount: formatMoney(props.row.tong - deducted),
      })}
      description={
        deducted > 0
          ? `${t('edu.kyLuong.advance.payNote', {
              total: formatMoney(props.row.tong),
              amount: formatMoney(deducted),
            })} ${t('edu.kyLuong.payHint')}`
          : t('edu.kyLuong.payHint')
      }
      submitLabel={t('edu.kyLuong.pay')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/kyLuong/chi', {
          thang: props.thang,
          userId: props.row.userId,
          quyId: Number(fund),
          ngay: date,
        });
        props.onSaved();
      }}
    >
      <SelectField
        id='ky-luong-quy'
        label={t('edu.kyLuong.fund')}
        value={fund}
        required
        onChange={setFund}
        options={list.map((item) => ({
          value: String(item.id),
          label: `${item.ten} (${formatMoney(item.soDu)})`,
        }))}
      />
      <TextField
        id='ky-luong-ngay'
        label={t('edu.kyLuong.date')}
        type='date'
        value={date}
        required
        onChange={setDate}
      />
    </FormDialog>
  );
}
