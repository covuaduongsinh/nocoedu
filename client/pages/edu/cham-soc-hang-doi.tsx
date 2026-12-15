import { useTranslation } from '@nocobase/i18n/client';
import { Phone } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { StatusBadge } from '#components/status-badge';
import { buttonVariants } from '#components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '#components/ui/card';

import type { MauTin } from '../../../shared/edu-mau-tin.js';
import { ZaloMessageButton } from './mau-tin/nut-soan-tin.js';
import { CareLogButton, type CareSubject } from './tuong-tac/cham-soc.js';
import { formatDay } from './format.js';
import { useRequest } from './kit.js';

interface QueueItem {
  readonly khoa: string;
  readonly tinHieu: string;
  readonly loai: 'lienHe' | 'hocVien' | 'phanAnh';
  readonly id: number;
  readonly ngay: string;
  readonly hanChot: string | null;
  readonly quaHanGio: number;
  readonly diem: number;
  readonly ten: string;
  readonly ma?: string;
  readonly soDienThoai: string | null;
  readonly phuHuynhId?: number | null;
  /** Calls nobody answered since the item began. */
  readonly soLanGoi?: number;
  readonly dotChuaThu?: boolean;
  readonly yeuCauGiaHan?: boolean;
}

interface Today {
  readonly ngay: string;
  readonly dem: { readonly tong: number; readonly quaHan: number };
  readonly muc: readonly QueueItem[];
}

interface Counts {
  readonly tong: number;
  readonly quaHan: number;
  readonly slaTuan: { readonly tong: number; readonly dungHan: number };
}

/** The words of an item: a package with an instalment left to pay is not asked to renew (V-12). */
const wording = (item: QueueItem): string =>
  item.dotChuaThu ? 'dot_2' : item.tinHieu;

/** The ready-made messages that fit a piece of work (V-14). */
const TEMPLATES: Readonly<Record<string, readonly MauTin[]>> = {
  sap_het_buoi: ['tien_bo', 'hoc_phi'],
  vang_nhieu: ['vang'],
  vang_lien_tiep: ['vang'],
  lau_khong_den: ['vang'],
  hoc_thu_ngay_mai: ['hoc_thu_mai'],
  hoc_thu_chua_ket_qua: ['sau_hoc_thu'],
  bao_luu_sap_het: ['bao_luu'],
};

const digits = (phone: string): string => phone.replace(/\D/gu, '');

/** Who a care log of this item is written for; a complaint has its own page and a student's family needs a readable parent. */
function subjectOf(item: QueueItem): CareSubject | undefined {
  if (item.loai === 'lienHe') return { lienHeId: item.id };
  if (item.loai === 'hocVien' && item.phuHuynhId)
    return { phuHuynhId: item.phuHuynhId, hocVienId: item.id };
  return undefined;
}

/**
 * "Chăm sóc hôm nay" (`/cham-soc`, D2-04b): the care queue of the branches the caller reads, the most urgent first. Each
 * card says why, how late it is, and offers a call, Zalo, the quick log and a fixed opening line (no generated text).
 * The server decides what is shown; the phone is only there for who may read parents.
 */
export default function ChamSocHangDoiPage(): ReactElement {
  const { t } = useTranslation();
  const today = useRequest<Today>('/chamSoc/homNay', { limit: 100 });
  const counts = useRequest<Counts>('/chamSoc/dem', {});
  const data = today.result.state === 'ready' ? today.result.data : undefined;
  const sla =
    counts.result.state === 'ready' ? counts.result.data.slaTuan : undefined;

  // One card for each person, with all their work on it, in the order of the most urgent piece (V-10).
  const people = new Map<string, QueueItem[]>();
  for (const item of data?.muc ?? []) {
    const key = `${item.loai}:${item.id}`;
    const list = people.get(key);
    if (list) list.push(item);
    else people.set(key, [item]);
  }
  const cards = [...people.values()];
  const isOverdueFreeze = (items: readonly QueueItem[]) =>
    items.some((item) => item.tinHieu === 'bao_luu_qua_han');
  // Freezes past their deadline are a list of their own, above the rest: those families are called first (V-13).
  const overdue = cards.filter(isOverdueFreeze);
  const rest = cards.filter((items) => !isOverdueFreeze(items));
  const card = (items: QueueItem[]): ReactElement => {
    const item = items[0];
    const subject = subjectOf(item);
    const hasSiblingWork = cards.some((other) => {
      const first = other[0];
      return (
        first.loai === 'hocVien' &&
        first.id !== item.id &&
        Boolean(item.phuHuynhId) &&
        first.phuHuynhId === item.phuHuynhId
      );
    });
    const complaint = item.loai === 'phanAnh';
    return (
      <Card key={`${item.loai}:${item.id}`} className='shadow-xs'>
        <CardHeader className='pb-2'>
          <CardTitle className='text-base'>
            {item.ten || item.ma}
            {item.ma && item.loai === 'hocVien' ? (
              <span className='ml-2 font-mono text-xs text-muted-foreground'>
                {item.ma}
              </span>
            ) : null}
          </CardTitle>
        </CardHeader>
        <CardContent className='flex flex-col gap-3'>
          <ul className='flex flex-col gap-2'>
            {items.map((work) => (
              // ui-component-exception: the few queued tasks of one person inside that person's care card, each a signal line with badges rather than a table row
              <li key={work.khoa} className='flex flex-col gap-1'>
                <div className='flex flex-wrap items-center gap-2'>
                  <StatusBadge
                    size='sm'
                    tone={work.quaHanGio > 0 ? 'warning' : 'info'}
                  >
                    {t(`edu.hangDoi.signal.${wording(work)}`)}
                  </StatusBadge>
                  {work.soLanGoi ? (
                    <StatusBadge size='sm' tone='info'>
                      {t('edu.hangDoi.called', { calls: work.soLanGoi })}
                    </StatusBadge>
                  ) : null}
                  {work.yeuCauGiaHan ? (
                    <StatusBadge size='sm' tone='warning'>
                      {t('edu.hangDoi.askedToRenew')}
                    </StatusBadge>
                  ) : null}
                  {work.quaHanGio > 0 ? (
                    <StatusBadge size='sm' tone='warning'>
                      {t('edu.hangDoi.late', { hours: work.quaHanGio })}
                    </StatusBadge>
                  ) : null}
                </div>
                <p className='text-sm text-muted-foreground'>
                  {t(`edu.hangDoi.why.${wording(work)}`, {
                    day: formatDay(work.ngay),
                  })}
                </p>
              </li>
            ))}
          </ul>
          <p className='text-sm italic text-muted-foreground'>
            {t(`edu.hangDoi.script.${wording(item)}`)}
          </p>
          <div className='flex flex-wrap items-center gap-2'>
            {item.soDienThoai ? (
              <>
                <a
                  href={`tel:${digits(item.soDienThoai)}`}
                  className={buttonVariants({ size: 'sm', variant: 'outline' })}
                >
                  <Phone className='h-3.5 w-3.5' />
                  {t('edu.hangDoi.call')}
                </a>
                <a
                  href={`https://zalo.me/${digits(item.soDienThoai)}`}
                  target='_blank'
                  rel='noreferrer'
                  className={buttonVariants({ size: 'sm', variant: 'outline' })}
                >
                  {t('edu.hangDoi.zalo')}
                </a>
              </>
            ) : null}
            {item.loai === 'hocVien' && item.phuHuynhId ? (
              <ZaloMessageButton
                hocVienId={item.id}
                phuHuynhId={item.phuHuynhId}
                name={item.ten}
                templates={[
                  ...new Set(
                    items.flatMap((work) => TEMPLATES[work.tinHieu] ?? []),
                  ),
                ]}
                onSent={today.reload}
              />
            ) : null}
            {subject ? (
              <CareLogButton
                subject={subject}
                name={item.ten}
                hasSiblingWork={hasSiblingWork}
                renewal={items.some(
                  (work) => work.tinHieu === 'sap_het_buoi' && !work.dotChuaThu,
                )}
              />
            ) : null}
            {items.some((work) => work.tinHieu.startsWith('bao_luu')) ? (
              <Link
                to='/hoc-phi?tab=bao-luu'
                className={buttonVariants({ size: 'sm', variant: 'outline' })}
              >
                {t('edu.hangDoi.openFreeze')}
              </Link>
            ) : null}
            {complaint ? (
              <Link
                to='/phan-anh'
                className={buttonVariants({ size: 'sm', variant: 'outline' })}
              >
                {t('edu.hangDoi.openComplaint')}
              </Link>
            ) : null}
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <PageContainer className='mx-auto max-w-4xl space-y-6'>
      <PageHeader
        title={t('edu.hangDoi.title')}
        description={t('edu.hangDoi.description')}
      />
      {data ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.hangDoi.summary', {
            total: data.dem.tong,
            late: data.dem.quaHan,
          })}
          {sla && sla.tong > 0
            ? ` ${t('edu.hangDoi.sla', { done: sla.dungHan, total: sla.tong })}`
            : ''}
        </p>
      ) : null}
      {today.result.state === 'error' ? (
        <p role='alert' className='text-sm text-destructive'>
          {t('edu.hangDoi.loadError')}
        </p>
      ) : null}
      {data && data.muc.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.hangDoi.empty')}
        </p>
      ) : null}
      {overdue.length > 0 ? (
        <section
          aria-labelledby='hang-doi-qua-han'
          className='flex flex-col gap-3'
        >
          <h2 id='hang-doi-qua-han' className='text-lg font-semibold'>
            {t('edu.hangDoi.overdueTitle')}
          </h2>
          {overdue.map(card)}
        </section>
      ) : null}
      <div className='flex flex-col gap-3'>{rest.map(card)}</div>
    </PageContainer>
  );
}
