import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, type ReactElement } from 'react';

import { BodyPortal } from '#components/body-portal';

import { formatDay, formatMoney } from '../format.js';
import { useRequest } from '../kit.js';

/** The two paper sizes of a receipt: a thermal roll of 80 mm and a sheet of A5. */
export type ReceiptFormat = 'mm80' | 'a5';

interface ReceiptLine {
  readonly loai: 'hocPhi' | 'sach' | 'sachMien' | 'qua';
  readonly ten: string | null;
  readonly soTien: number;
  readonly giaTri: number;
}
interface ReceiptData {
  readonly soPhieu: string | null;
  readonly ngay: string;
  readonly hinhThuc: string;
  readonly daHuy: boolean;
  readonly soTien: number;
  readonly soTienBangChu: string;
  readonly hocVien: { readonly ma: string; readonly hoTen: string } | null;
  readonly phuHuynh: {
    readonly hoTen: string;
    readonly soDienThoai: string;
  } | null;
  readonly nguoiThu: string | null;
  readonly goi: {
    readonly soBuoi: number;
    readonly dot: number | null;
    readonly hanNopDot2: string | null;
    readonly tietKiem: number | null;
  };
  readonly dong: readonly ReceiptLine[];
  readonly daThu: number;
  readonly conNo: number;
}

/**
 * The printed receipt of a payment (L3-5), 80 mm or A5. It fetches the data, renders the sheet into the page's body (shown
 * on paper only, like the reconciliation sheet) and opens the print dialog once. Colours are the fixed DSC palette of a
 * printed form (`--receipt-navy`, `--receipt-green` in `client/styles.css`), the one exception to the theme tokens.
 * Shown: the club, receipt number, day, student, parent's name and phone, package and instalment, each line, the total in
 * figures and in words, how it was paid and who took it. Not shown: the address of the branch, a tax code, the sessions left.
 */
export function ReceiptPrint(props: {
  readonly paymentId: number;
  readonly format: ReceiptFormat;
  readonly onDone: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const { onDone } = props;
  const request = useRequest<ReceiptData>('/thanhToan/bienNhan', {
    id: props.paymentId,
  });
  const ready = request.result.state === 'ready';
  const failed = request.result.state === 'error';
  useEffect(() => {
    if (!ready) return undefined;
    const finish = (): void => onDone();
    window.addEventListener('afterprint', finish, { once: true });
    // Let the sheet paint before the dialog opens.
    const timer = window.setTimeout(() => window.print(), 50);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', finish);
    };
  }, [ready, onDone]);
  useEffect(() => {
    if (failed) onDone();
  }, [failed, onDone]);
  if (request.result.state !== 'ready') return null;
  const data = request.result.data;
  const money = (value: number): string =>
    t('edu.common.money', { amount: formatMoney(value) });
  const method =
    data.hinhThuc === 'chuyen_khoan'
      ? t('edu.hocPhi.transfer')
      : data.hinhThuc === 'tien_mat'
        ? t('edu.hocPhi.cash')
        : t('edu.hoSo.hinhThucKhongRo');
  const narrow = props.format === 'mm80';
  return (
    <BodyPortal>
      <style>{`@page { size: ${narrow ? '80mm auto' : 'A5'}; margin: ${
        narrow ? '3mm' : '10mm'
      }; }`}</style>
      {/* ui-component-exception: printed receipt text is black ink regardless of theme; theme tokens would invert in dark mode */}
      <div className='text-black'>
        {/* ui-component-exception: printed receipt is white paper regardless of theme; theme tokens would invert in dark mode */}
        <div
          data-print-sheet
          data-receipt-format={props.format}
          className={`relative hidden bg-white font-sans print:block ${
            narrow ? 'w-[74mm]' : 'w-full p-2'
          }`}
        >
          {data.daHuy ? (
            <p className='pointer-events-none absolute inset-0 flex -rotate-12 items-center justify-center text-5xl font-extrabold uppercase tracking-widest text-(--receipt-green) opacity-40'>
              {t('edu.bienNhan.voided')}
            </p>
          ) : null}
          {/* ui-component-exception: thermal-roll receipt text is a fixed 11px to fit 74mm; no step of the scale matches */}
          <div className={narrow ? 'text-[11px]' : 'text-sm'}>
            <header className='mb-2 border-b-2 border-(--receipt-navy) pb-2 text-center'>
              <p className='font-bold uppercase text-(--receipt-navy)'>
                {t('edu.hoSo.print.club')}
              </p>
              <h1 className='mt-1 text-base font-bold uppercase text-(--receipt-navy)'>
                {t('edu.bienNhan.title')}
              </h1>
              <p>
                {t('edu.bienNhan.number')}:{' '}
                <strong>{data.soPhieu ?? '—'}</strong> · {formatDay(data.ngay)}
              </p>
            </header>
            <section className='mb-2'>
              <p>
                {t('edu.hoSo.print.student')}:{' '}
                <strong>{data.hocVien?.hoTen ?? '—'}</strong>
              </p>
              <p>
                {t('edu.hoSo.print.parent')}:{' '}
                <strong>{data.phuHuynh?.hoTen ?? '—'}</strong>
              </p>
              <p>
                {t('edu.phuHuynh.soDienThoai')}:{' '}
                <strong>{data.phuHuynh?.soDienThoai ?? '—'}</strong>
              </p>
            </section>
            <table className='mb-2 w-full border-collapse'>
              <tbody>
                {data.dong.map((line) => (
                  <tr key={`${line.loai}-${line.ten ?? ''}`}>
                    <td className='py-0.5 pr-2'>
                      {line.loai === 'hocPhi'
                        ? data.goi.dot === null
                          ? t('edu.bienNhan.tuition', { n: data.goi.soBuoi })
                          : t('edu.bienNhan.tuitionInstalment', {
                              n: data.goi.soBuoi,
                              k: data.goi.dot,
                            })
                        : line.loai === 'sach'
                          ? t('edu.bienNhan.books')
                          : line.loai === 'sachMien'
                            ? t('edu.bienNhan.booksWaived', {
                                value: formatMoney(line.giaTri),
                              })
                            : t('edu.bienNhan.gift', {
                                name: line.ten ?? '',
                                value: formatMoney(line.giaTri),
                              })}
                    </td>
                    <td className='whitespace-nowrap py-0.5 text-right'>
                      {money(line.soTien)}
                    </td>
                  </tr>
                ))}
                {data.goi.tietKiem === null ? null : (
                  <tr>
                    <td className='py-0.5 pr-2 italic'>
                      {t('edu.bienNhan.saving', {
                        value: formatMoney(data.goi.tietKiem),
                      })}
                    </td>
                    <td className='whitespace-nowrap py-0.5 text-right italic' />
                  </tr>
                )}
              </tbody>
            </table>
            <div className='mb-2 border-y border-(--receipt-navy) py-1'>
              <p className='flex justify-between font-bold'>
                <span>{t('edu.bienNhan.total')}</span>
                <span>{money(data.soTien)}</span>
              </p>
              <p className='italic'>{data.soTienBangChu}</p>
              <p className='flex justify-between'>
                <span>{t('edu.bienNhan.collected')}</span>
                <span>{money(data.daThu)}</span>
              </p>
              <p className='flex justify-between font-bold text-(--receipt-green)'>
                <span>{t('edu.bienNhan.owed')}</span>
                <span>{money(data.conNo)}</span>
              </p>
              {data.goi.hanNopDot2 && data.conNo > 0 ? (
                <p>
                  {t('edu.bienNhan.dueDate', {
                    date: formatDay(data.goi.hanNopDot2),
                  })}
                </p>
              ) : null}
            </div>
            <p>
              {t('edu.bienNhan.method')}: <strong>{method}</strong>
            </p>
            <p>
              {t('edu.bienNhan.collector')}:{' '}
              <strong>{data.nguoiThu ?? '—'}</strong>
            </p>
          </div>
        </div>
      </div>
    </BodyPortal>
  );
}
