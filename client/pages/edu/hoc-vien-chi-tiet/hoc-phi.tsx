import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { AlertTriangle } from 'lucide-react';
import { useCallback, useState, type ReactElement } from 'react';
import { Link } from 'react-router';

import { RowActions } from '#components/row-actions';
import { StatusBadge } from '#components/status-badge';
import { Button, buttonVariants } from '#components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import { formatDay, formatMoney } from '../format.js';
import { FormDialog, TextField } from '../form-parts.js';
import { post, text, usePagedRows } from '../kit.js';
import { RowsTable } from '../list-page.js';
import { ReceiptPrint, type ReceiptFormat } from './bien-nhan.js';
import { PickTermSessionsDialog } from './gan-ky-dialog.js';
import type { Payment, SessionRow, Term } from './types.js';
import { termLabel } from './terms.js';
import { AdjustButton, ReverseDialog } from './dieu-chinh.js';
import { VoidPackageButton } from './huy-goi.js';
import { ChangeDayDialog } from './sua-ngay-nop.js';

const signed = (value: unknown): string =>
  Number(value) > 0 ? `+${Number(value)}` : String(Number(value));

/**
 * The terms the student paid for, with the sessions allocated to each (first in, first out, as the server worked it out),
 * and below them the balance history. A term opens its sessions on the "Sessions" tab, filtered to it.
 */
export function Tuition(props: {
  readonly terms: readonly Term[];
  readonly payments: readonly Payment[];
  readonly sessions: readonly SessionRow[] | null;
  readonly studentId: number;
  readonly sessionsLink: (kySo: number) => string;
  readonly canSeeSessions: boolean;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  // Only the administrator may void a package (`edu.goiHocHuy` `void`); the server checks it again.
  const { can: canVoidPackage } = useCan({
    resource: { type: 'composite', id: 'edu.goiHocHuy' },
    action: 'void',
  });
  const { can: canManagePackages } = useCan({
    resource: { type: 'composite', id: 'edu.goiHoc' },
    action: 'manage',
  });
  const [pickingTerm, setPickingTerm] = useState<Term>();
  const canPickSessions = canManagePackages && props.sessions !== null;
  const showActions = props.canSeeSessions || canVoidPackage || canPickSessions;
  return (
    <div className='flex flex-col gap-8'>
      <section className='flex flex-col gap-3'>
        <h2 className='text-base font-semibold'>{t('edu.hoSo.termsTitle')}</h2>
        {props.terms.length === 0 ? (
          <div className='rounded-lg border border-dashed p-6 text-center'>
            <p className='text-sm font-medium'>{t('edu.hocVien.noPackages')}</p>
            <p className='text-sm text-muted-foreground'>
              {t('edu.hocVien.noPackagesHint')}
            </p>
          </div>
        ) : (
          <div className='overflow-x-auto rounded-lg border'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('edu.hoSo.col.ky')}</TableHead>
                  <TableHead>{t('edu.hocVien.ngayMua')}</TableHead>
                  <TableHead className='text-right'>
                    {t('edu.hocPhi.sessions')}
                  </TableHead>
                  <TableHead className='text-right'>
                    {t('edu.hoSo.col.daDung')}
                  </TableHead>
                  <TableHead className='text-right'>
                    {t('edu.hoSo.col.conLai')}
                  </TableHead>
                  <TableHead className='text-right'>
                    {t('edu.hocVien.thanhTien')}
                  </TableHead>
                  <TableHead className='text-right'>
                    {t('edu.hoSo.col.daNop')}
                  </TableHead>
                  <TableHead className='text-right'>
                    {t('edu.hoSo.col.conNo')}
                  </TableHead>
                  <TableHead>{t('edu.hocVien.trangThai')}</TableHead>
                  {showActions ? <TableHead /> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {props.terms.map((term) => {
                  const unknown = term.chuaRoTien === true;
                  const paid =
                    !unknown && (term.goiHocId === null || term.conNo === 0);
                  const money = (value: number) =>
                    unknown ? t('edu.hoSo.chuaRoTien') : formatMoney(value);
                  return (
                    <TableRow key={term.kySo}>
                      <TableCell className='font-medium'>
                        {termLabel(t, term)}
                      </TableCell>
                      <TableCell>{formatDay(term.ngayMua)}</TableCell>
                      <TableCell className='text-right'>
                        {term.soBuoi}
                      </TableCell>
                      <TableCell className='text-right'>
                        {term.daDung} / {term.soBuoi}
                      </TableCell>
                      <TableCell
                        className={
                          term.conLai < 0
                            ? 'text-right font-semibold text-destructive'
                            : 'text-right font-medium'
                        }
                      >
                        {term.conLai}
                      </TableCell>
                      <TableCell className='text-right'>
                        {money(term.thanhTien)}
                      </TableCell>
                      <TableCell className='text-right'>
                        {formatMoney(term.daThanhToan)}
                      </TableCell>
                      <TableCell
                        className={
                          term.conNo > 0
                            ? 'text-right text-destructive'
                            : 'text-right'
                        }
                      >
                        {money(term.conNo)}
                      </TableCell>
                      <TableCell>
                        {term.goiHocId === null ? null : (
                          <StatusBadge
                            tone={
                              unknown
                                ? 'neutral'
                                : paid
                                  ? 'success'
                                  : term.daThanhToan > 0
                                    ? 'warning'
                                    : 'neutral'
                            }
                            size='sm'
                          >
                            {unknown
                              ? t('edu.hoSo.pay.unknown')
                              : paid
                                ? t('edu.hoSo.pay.paid')
                                : term.daThanhToan > 0
                                  ? t('edu.hoSo.pay.partial')
                                  : t('edu.hoSo.pay.none')}
                          </StatusBadge>
                        )}
                        {/* E-04: the money of this term looks wrong; read only, nothing is fixed for you. */}
                        {Object.keys(term.canhBao ?? {}).map((flag) => (
                          <span
                            key={flag}
                            className='mt-1 flex items-center gap-1 text-[11px] text-destructive'
                          >
                            <AlertTriangle
                              className='size-3 shrink-0'
                              aria-hidden
                            />
                            {t(`edu.hoSo.canhBao.${flag}`)}
                          </span>
                        ))}
                      </TableCell>
                      {showActions ? (
                        <TableCell className='whitespace-nowrap text-right'>
                          <div className='flex justify-end gap-2'>
                            {canPickSessions && term.goiHocId !== null ? (
                              <Button
                                size='sm'
                                variant='outline'
                                onClick={() => setPickingTerm(term)}
                              >
                                {t('edu.hoSo.assign.pickForTerm')}
                              </Button>
                            ) : null}
                            {canVoidPackage &&
                            term.goiHocId !== null &&
                            term.trangThaiGoi === 'hieu_luc' &&
                            term.daDung === 0 &&
                            term.daThanhToan === 0 ? (
                              <VoidPackageButton
                                goiHocId={term.goiHocId}
                                onSaved={props.onChanged}
                              />
                            ) : null}
                            {props.canSeeSessions ? (
                              <Link
                                to={props.sessionsLink(term.kySo)}
                                className={buttonVariants({
                                  variant: 'outline',
                                  size: 'sm',
                                })}
                              >
                                {t('edu.hoSo.viewSessions')}
                              </Link>
                            ) : null}
                          </div>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
      <Payments payments={props.payments} onChanged={props.onChanged} />
      <Ledger studentId={props.studentId} onChanged={props.onChanged} />
      {pickingTerm && props.sessions ? (
        <PickTermSessionsDialog
          studentId={props.studentId}
          term={pickingTerm}
          terms={props.terms}
          sessions={props.sessions}
          onClose={() => setPickingTerm(undefined)}
          onSaved={props.onChanged}
        />
      ) : null}
    </div>
  );
}

/** Every payment of the student with the term it pays for; a payment Lark could not place says "no term". */
function Payments({
  payments,
  onChanged,
}: {
  readonly payments: readonly Payment[];
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  // Only the administrator may void (`edu.thanhToanHuy` `void`); the server checks it again.
  const { can: canVoid } = useCan({
    resource: { type: 'composite', id: 'edu.thanhToanHuy' },
    action: 'void',
  });
  // The administrator and the accountant correct the day money was received (`edu.thanhToanSuaNgay` `editDate`).
  const { can: canChangeDay } = useCan({
    resource: { type: 'composite', id: 'edu.thanhToanSuaNgay' },
    action: 'editDate',
  });
  const [voiding, setVoiding] = useState<Payment>();
  const [changingDay, setChangingDay] = useState<Payment>();
  // The receipt of a payment printed on 80 mm or A5 (L3-5).
  const [printing, setPrinting] = useState<{
    readonly id: number;
    readonly format: ReceiptFormat;
  }>();
  const donePrinting = useCallback(() => setPrinting(undefined), []);
  const method = (value: string) =>
    value === 'chuyen_khoan'
      ? t('edu.hocPhi.transfer')
      : value === 'tien_mat'
        ? t('edu.hocPhi.cash')
        : t('edu.hoSo.hinhThucKhongRo');
  return (
    <section className='flex flex-col gap-3'>
      <h2 className='text-base font-semibold'>{t('edu.hoSo.paymentsTitle')}</h2>
      {payments.length === 0 ? (
        <div className='rounded-lg border border-dashed p-6 text-center'>
          <p className='text-sm text-muted-foreground'>
            {t('edu.hoSo.paymentsEmpty')}
          </p>
        </div>
      ) : (
        <div className='overflow-x-auto rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('edu.hocVien.ngay')}</TableHead>
                <TableHead className='text-right'>
                  {t('edu.hoSo.col.soTien')}
                </TableHead>
                <TableHead>{t('edu.hoSo.col.hinhThuc')}</TableHead>
                <TableHead>{t('edu.hoSo.col.ky')}</TableHead>
                <TableHead>{t('edu.thanhToan.col.soPhieu')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.map((payment) => (
                <TableRow
                  key={payment.id}
                  className={
                    payment.daHuy ? 'text-muted-foreground' : undefined
                  }
                >
                  <TableCell>{formatDay(payment.ngay)}</TableCell>
                  <TableCell
                    className={
                      payment.daHuy ? 'text-right line-through' : 'text-right'
                    }
                  >
                    {formatMoney(payment.soTien)}
                  </TableCell>
                  <TableCell>{method(payment.hinhThuc)}</TableCell>
                  <TableCell>
                    {payment.kySo === null ? (
                      <span className='text-muted-foreground'>
                        {t('edu.hoSo.payNoTerm')}
                      </span>
                    ) : (
                      t('edu.hoSo.kyShort', { n: payment.kySo })
                    )}
                  </TableCell>
                  <TableCell>
                    {payment.soPhieu ?? ''}{' '}
                    {payment.daHuy ? (
                      <StatusBadge tone='neutral' size='sm'>
                        {t('edu.thanhToan.voided')}
                      </StatusBadge>
                    ) : null}
                  </TableCell>
                  <TableCell className='text-right'>
                    <RowActions
                      label={t('edu.thanhToan.void.rowActions', {
                        number: payment.soPhieu ?? `#${payment.id}`,
                      })}
                      actions={[
                        {
                          key: 'print80',
                          label: t('edu.bienNhan.print80'),
                          onClick: () =>
                            setPrinting({ id: payment.id, format: 'mm80' }),
                        },
                        {
                          key: 'printA5',
                          label: t('edu.bienNhan.printA5'),
                          onClick: () =>
                            setPrinting({ id: payment.id, format: 'a5' }),
                        },
                        canChangeDay && !payment.daHuy
                          ? {
                              key: 'changeDay',
                              label: t('edu.thanhToan.doiNgay.action'),
                              onClick: () => setChangingDay(payment),
                            }
                          : null,
                        canVoid && !payment.daHuy
                          ? {
                              key: 'void',
                              label: t('edu.thanhToan.void.action'),
                              destructive: true,
                              onClick: () => setVoiding(payment),
                            }
                          : null,
                      ]}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {printing ? (
        <ReceiptPrint
          paymentId={printing.id}
          format={printing.format}
          onDone={donePrinting}
        />
      ) : null}
      {changingDay ? (
        <ChangeDayDialog
          payment={changingDay}
          onClose={() => setChangingDay(undefined)}
          onSaved={() => {
            setChangingDay(undefined);
            onChanged();
          }}
        />
      ) : null}
      {voiding ? (
        <VoidDialog
          payment={voiding}
          onClose={() => setVoiding(undefined)}
          onSaved={() => {
            setVoiding(undefined);
            onChanged();
          }}
        />
      ) : null}
    </section>
  );
}

/** Voids a payment with a reason (`POST /thanhToan/huy`): the row stays, marked as voided. */
function VoidDialog(props: {
  readonly payment: Payment;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.thanhToan.void.title', {
        number: props.payment.soPhieu ?? `#${props.payment.id}`,
      })}
      description={t('edu.thanhToan.void.hint')}
      submitLabel={t('edu.thanhToan.void.submit')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/thanhToan/huy', {
          id: props.payment.id,
          lyDo: reason.trim(),
        });
        props.onSaved();
      }}
    >
      <TextField
        id='tt-ly-do-huy'
        label={t('edu.thanhToan.void.reason')}
        value={reason}
        required
        onChange={setReason}
      />
    </FormDialog>
  );
}

function Ledger({
  studentId,
  onChanged,
}: {
  readonly studentId: number;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  // The administrator and the accountant adjust (`edu.soDuDieuChinh` `adjust`); the server checks it again.
  const { can: canAdjust } = useCan({
    resource: { type: 'composite', id: 'edu.soDuDieuChinh' },
    action: 'adjust',
  });
  const [reversing, setReversing] = useState<number>();
  const [page, setPage] = useState(1);
  const ledger = usePagedRows('soDuNhatKy', {
    page,
    where: { hocVienId: studentId },
    descending: true,
  });
  return (
    <section className='flex flex-col gap-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <h2 className='text-base font-semibold'>
          {t('edu.hocVien.tab.ledger')}
        </h2>
        {canAdjust ? (
          <AdjustButton
            studentId={studentId}
            onChanged={() => {
              ledger.reload();
              onChanged();
            }}
          />
        ) : null}
      </div>
      {reversing !== undefined ? (
        <ReverseDialog
          rowId={reversing}
          onClose={() => setReversing(undefined)}
          onSaved={() => {
            setReversing(undefined);
            ledger.reload();
            onChanged();
          }}
        />
      ) : null}
      <RowsTable
        loaded={ledger.loaded}
        onRetry={ledger.reload}
        emptyTitle={t('edu.hocPhi.ledgerEmpty')}
        emptyHint={t('edu.hocVien.noLedgerHint')}
        paging={{ page, total: ledger.total, onPage: setPage }}
        columns={[
          {
            key: 'createdAt',
            label: t('edu.hocVien.ngay'),
            render: (row) => formatDay(row.createdAt),
          },
          {
            key: 'thayDoi',
            label: t('edu.hocVien.thayDoi'),
            render: (row) => signed(row.thayDoi),
          },
          {
            key: 'soDuSau',
            label: t('edu.hocVien.soDuSau'),
            render: (row) => text(row.soDuSau),
          },
          {
            key: 'lyDo',
            label: t('edu.hocVien.lyDo'),
            render: (row) =>
              t(`edu.hocPhi.reason.${text(row.lyDo)}`, {
                defaultValue: text(row.lyDo),
              }),
          },
          {
            key: 'ghiChu',
            label: t('edu.hocVien.ghiChuSo'),
            render: (row) => text(row.ghiChu),
          },
          ...(canAdjust
            ? [
                {
                  key: 'dao',
                  label: t('edu.common.actions'),
                  render: (row: Record<string, unknown>) =>
                    // Only a manual adjustment that is not itself a reversal; the server refuses a second reversal.
                    text(row.lyDo) === 'dieu_chinh' &&
                    row.goiHocId == null &&
                    row.daoNguocId == null ? (
                      <Button
                        variant='ghost'
                        size='sm'
                        onClick={() => setReversing(Number(row.id))}
                      >
                        {t('edu.dieuChinh.reverse')}
                      </Button>
                    ) : null,
                },
              ]
            : []),
        ]}
      />
    </section>
  );
}
