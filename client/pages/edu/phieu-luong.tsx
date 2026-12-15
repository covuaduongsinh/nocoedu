import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { BodyPortal } from '#components/body-portal';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';

import { useRequest } from './kit.js';
import {
  moneySentence,
  moneyText,
  sessionSentence,
  type PayExplanation,
} from './phieu-luong-cau.js';

/**
 * The pay line explained as a sentence and the payslip (E-08). The server sends the terms and the money groups
 * (`server/edu/phieu-luong.ts`); this file only words them in the reader's language. When the terms do not add up
 * (`khop` false) there is no sentence: the administrator sees the flag "Cần kiểm", a coach sees nothing.
 */

/**
 * The sentence of one pay line. `withMoney` adds the money part (the pay screens); `showFlag` shows "Cần kiểm" when the
 * terms do not add up (the administrator); otherwise such a line shows nothing.
 */
export function PaySentence(props: {
  readonly line: PayExplanation | undefined;
  readonly withMoney: boolean;
  readonly showFlag: boolean;
}): ReactElement | null {
  const { t } = useTranslation();
  const { line } = props;
  if (!line) return null;
  if (!line.khop)
    return props.showFlag ? (
      <StatusBadge tone='warning' title={t('edu.phieuLuong.needsCheckHint')}>
        {t('edu.phieuLuong.needsCheck')}
      </StatusBadge>
    ) : null;
  const sessions = sessionSentence(t, line);
  const amounts = props.withMoney ? moneySentence(t, line) : '';
  if (!sessions && !amounts) return null;
  return (
    <div className='flex flex-col gap-0.5 text-xs text-muted-foreground'>
      {sessions ? <p data-pay-sentence='sessions'>{sessions}</p> : null}
      {amounts ? <p data-pay-sentence='money'>{amounts}</p> : null}
    </div>
  );
}

interface Payslip {
  readonly thang: string;
  readonly daKhoa: boolean;
  readonly userId: string;
  readonly ten: string;
  readonly soBuoiChinh: number;
  readonly soBuoiTroGiang: number;
  readonly chinhTayChinh: number;
  readonly chinhTayTroGiang: number;
  readonly phepTinh: PayExplanation;
  readonly khoanThem: readonly {
    readonly id: number;
    readonly loai: string;
    readonly soTien: number;
  }[];
  readonly tong: number;
  readonly bangChu: string;
}

/** The body of the payslip, the same on screen and on paper. */
function PayslipBody(props: {
  readonly slip: Payslip;
  readonly showFlag: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const { slip } = props;
  const sessions = sessionSentence(t, slip.phepTinh);
  const amounts = moneySentence(t, slip.phepTinh);
  return (
    <div className='flex flex-col gap-3 text-sm'>
      <p>
        {t('edu.phieuLuong.slip.coach')}: <strong>{slip.ten}</strong>
      </p>
      <p>
        {t('edu.phieuLuong.slip.sessions')}:{' '}
        <strong>
          {slip.soBuoiChinh + slip.chinhTayChinh} /{' '}
          {slip.soBuoiTroGiang + slip.chinhTayTroGiang}
        </strong>
      </p>
      <div>
        <p className='font-medium'>{t('edu.phieuLuong.slip.explain')}</p>
        {slip.phepTinh.khop ? (
          <>
            {sessions ? <p>{sessions}</p> : null}
            {amounts ? <p>{amounts}</p> : null}
          </>
        ) : props.showFlag ? (
          <p role='note'>
            <strong>{t('edu.phieuLuong.needsCheck')}</strong>:{' '}
            {t('edu.phieuLuong.needsCheckHint')}
          </p>
        ) : null}
      </div>
      {slip.khoanThem.length > 0 ? (
        <div>
          <p className='font-medium'>{t('edu.phieuLuong.slip.extras')}</p>
          <ul>
            {slip.khoanThem.map((extra) => (
              // ui-component-exception: a line of the printed payslip body, a few extra amounts with no list controls
              <li key={extra.id}>
                {t(`edu.kyLuong.extra.kind.${extra.loai}`)}:{' '}
                {moneyText(t, extra.soTien)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className='text-base'>
        {t('edu.phieuLuong.slip.total')}:{' '}
        <strong data-payslip-total>{moneyText(t, slip.tong)}</strong>
      </p>
      <p>
        {t('edu.phieuLuong.slip.inWords')}: <em>{slip.bangChu}</em>
      </p>
    </div>
  );
}

/**
 * The payslip of one coach for a month, to look at before the transfer and to print. With `userId` it is read through
 * `/phieuLuong/xem` (who reads the pay); without, `/phieuLuong/cuaToi` (the signed-in coach's own).
 */
export function PayslipDialog(props: {
  readonly thang: string;
  readonly userId?: string;
  readonly showFlag: boolean;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const request =
    props.userId === undefined
      ? { path: '/phieuLuong/cuaToi', body: { thang: props.thang } }
      : {
          path: '/phieuLuong/xem',
          body: { thang: props.thang, userId: props.userId },
        };
  const { result } = useRequest<Payslip>(request.path, request.body);
  const slip = result.state === 'ready' ? result.data : undefined;
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : props.onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t('edu.phieuLuong.slip.title', { month: props.thang })}
          </DialogTitle>
          {slip && !slip.daKhoa ? (
            <DialogDescription>
              {t('edu.phieuLuong.slip.open')}
            </DialogDescription>
          ) : null}
        </DialogHeader>
        {result.state === 'loading' ? (
          <p role='status' className='text-sm text-muted-foreground'>
            {t('edu.common.loading')}
          </p>
        ) : result.state === 'error' ? (
          <p role='alert' className='text-sm text-destructive'>
            {t('edu.common.loadError')}
          </p>
        ) : slip ? (
          <PayslipBody slip={slip} showFlag={props.showFlag} />
        ) : null}
        <DialogFooter>
          <Button type='button' variant='outline' onClick={props.onClose}>
            {t('edu.phieuLuong.slip.close')}
          </Button>
          <Button type='button' disabled={!slip} onClick={() => window.print()}>
            {t('edu.phieuLuong.slip.print')}
          </Button>
        </DialogFooter>
      </DialogContent>
      {slip ? (
        <BodyPortal>
          {/* Shown on paper only (`data-print-sheet`, `client/styles.css`): black on white, a printed form. */}
          {/* ui-component-exception: printed payslip is white paper regardless of theme; theme tokens would invert in dark mode */}
          <div data-print-sheet className='hidden bg-white print:block'>
            {/* ui-component-exception: printed payslip text is black ink regardless of theme; theme tokens would invert in dark mode */}
            <div className='p-6 font-serif text-black'>
              {/* ui-component-exception: printed payslip rule is black ink regardless of theme */}
              <header className='mb-4 border-b-2 border-black pb-3 text-center'>
                <p className='text-xl font-bold uppercase tracking-wider'>
                  {t('edu.hoSo.print.club')}
                </p>
                <h1 className='mt-1 text-lg font-bold uppercase'>
                  {t('edu.phieuLuong.slip.title', { month: slip.thang })}
                </h1>
              </header>
              <PayslipBody slip={slip} showFlag={props.showFlag} />
              <footer className='mt-10 grid grid-cols-2 text-center'>
                <p className='font-medium'>
                  {t('edu.phieuLuong.slip.signMaker')}
                </p>
                <p className='font-medium'>
                  {t('edu.phieuLuong.slip.signCoach')}
                </p>
              </footer>
            </div>
          </div>
        </BodyPortal>
      ) : null}
    </Dialog>
  );
}
