import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, type ReactElement } from 'react';

import { BodyPortal } from '#components/body-portal';

import type { PrintableCertificate } from '../../../../shared/edu-chung-nhan.js';
import { formatDayVn } from '../format.js';
import { useRequest } from '../kit.js';
import { QrCode } from './qr.js';

/**
 * The printed certificate (D4-06), one A4 sheet, landscape. It fetches the data, renders the sheet into the page's body
 * (shown on paper only, like the receipt) and opens the print dialog once. Colours are the fixed DSC palette of a
 * printed form (`--cert-navy`, `--cert-gold` in `client/styles.css`). The name is the abbreviated one the server sends;
 * the director signs on the blank line by hand.
 */
export function CertificatePrint(props: {
  readonly certificateId: number;
  readonly onDone: () => void;
  readonly onError: (message: string) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const { onDone, onError } = props;
  const request = useRequest<PrintableCertificate>('/chungNhan/xem', {
    id: props.certificateId,
  });
  const ready = request.result.state === 'ready';
  const failure =
    request.result.state === 'error'
      ? t(
          request.result.reason
            ? `edu.errors.${request.result.reason}`
            : 'edu.errors.generic',
        )
      : undefined;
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
    if (!failure) return;
    onError(failure);
    onDone();
  }, [failure, onDone, onError]);
  if (request.result.state !== 'ready') return null;
  return (
    <BodyPortal>
      <style>{'@page { size: A4 landscape; margin: 10mm; }'}</style>
      <CertificateSheet data={request.result.data} t={t} />
    </BodyPortal>
  );
}

function CertificateSheet({
  data,
  t,
}: {
  readonly data: PrintableCertificate;
  readonly t: ReturnType<typeof useTranslation>['t'];
}): ReactElement {
  const to = t(`edu.level.${data.denCap}`);
  return (
    // ui-component-exception: printed certificate text is black ink regardless of theme; theme tokens would invert in dark mode
    <div className='text-black'>
      {/* ui-component-exception: printed certificate is white paper regardless of theme; theme tokens would invert in dark mode */}
      <div
        data-print-sheet
        data-certificate
        className='hidden h-[188mm] w-full border-4 border-double border-(--cert-navy) bg-white font-sans print:flex print:flex-col print:items-center print:justify-between'
        style={{ padding: '8mm' }}
      >
        <header className='flex flex-col items-center gap-2 text-center'>
          <p className='text-lg font-bold tracking-wide text-(--cert-navy) uppercase'>
            {t('edu.chungNhan.sheet.club')}
          </p>
          <h1 className='text-4xl font-extrabold text-(--cert-navy) uppercase'>
            {t('edu.chungNhan.sheet.title')}
          </h1>
          <div className='h-1 w-40 bg-(--cert-gold)' />
        </header>

        <section className='flex flex-col items-center gap-3 text-center'>
          <p className='text-lg'>{t('edu.chungNhan.sheet.certifies')}</p>
          <p className='text-5xl font-bold text-(--cert-navy)'>{data.ten}</p>
          <p className='text-2xl'>
            {data.tuCap
              ? t('edu.chungNhan.sheet.achieved', {
                  from: t(`edu.level.${data.tuCap}`),
                  to,
                })
              : t('edu.chungNhan.sheet.achievedNoFrom', { to })}
          </p>
          <p className='text-base'>
            {t('edu.chungNhan.sheet.levelUpOn', {
              day: formatDayVn(data.ngayLenCap),
            })}
          </p>
        </section>

        <footer className='flex w-full items-end justify-between gap-8'>
          <div className='flex items-end gap-3'>
            <QrCode
              value={data.urlTraCuu}
              label={t('edu.chungNhan.sheet.scan')}
              className='size-[32mm]'
            />
            <div className='flex flex-col gap-1 text-sm'>
              <p>{t('edu.chungNhan.sheet.scan')}</p>
              <p className='font-mono text-base font-bold'>
                {t('edu.chungNhan.sheet.code', { code: data.ma })}
              </p>
              <p className='break-all'>{data.urlTraCuu}</p>
              <p>
                {t('edu.chungNhan.sheet.issuedOn', {
                  day: formatDayVn(data.ngayCap),
                })}
              </p>
            </div>
          </div>
          <div className='flex w-[70mm] flex-col items-center text-center'>
            <p className='text-base font-bold uppercase'>
              {t('edu.chungNhan.sheet.director')}
            </p>
            <p className='text-xs italic'>
              {t('edu.chungNhan.sheet.signHint')}
            </p>
            {/* Room for the director's signature, left blank on purpose. */}
            <div className='h-[24mm] w-full border-b border-dotted border-current' />
          </div>
        </footer>
      </div>
    </div>
  );
}
