import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Gauge } from 'lucide-react';
import { useEffect, useState, type ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';

import { useRequest } from './kit.js';

interface Line {
  readonly ma: string;
  readonly diem: number;
  readonly so: number | null;
}
interface Child {
  readonly id: number;
  readonly ma: string;
  readonly hoTen: string;
  readonly soBuoiConLai: number;
  readonly vang: number;
}
interface Family {
  readonly diem: number;
  readonly muc: 'thap' | 'trung_binh' | 'cao';
  readonly giaiDoan: string;
  readonly lyDo: readonly Line[];
  readonly con: readonly Child[];
  readonly ngayGoiGanNhat: string | null;
  readonly thieu: readonly string[];
}

const TONE = {
  thap: 'success',
  trung_binh: 'warning',
  cao: 'warning',
} as const;

export interface FamilyRisk {
  readonly phuHuynhId: number;
  readonly ma: string;
  readonly hoTen: string;
  readonly diem: number;
  readonly muc: Family['muc'];
  readonly lyDo: readonly string[];
}
export interface FamilyRisks {
  readonly rows: readonly FamilyRisk[];
  readonly tong: number;
  readonly thieu: readonly string[];
}

/**
 * `/phuHuynh/ruiRo`, asked only when `body` is given (a caller who may not read the care log asks nothing).
 * `null` until the answer of this very request is in.
 */
export function useFamilyRisks(body: { phuHuynhIds?: number[] } | null): {
  data: FamilyRisks | null;
  failed: boolean;
  reload: () => void;
} {
  const api = useApiClient();
  const [version, setVersion] = useState(0);
  const json = body ? JSON.stringify(body) : null;
  const key = json === null ? null : `${version}:${json}`;
  const [done, setDone] = useState<{
    key: string;
    data: FamilyRisks | null;
  }>();
  useEffect(() => {
    if (key === null || json === null) return;
    let live = true;
    api
      .request<{ data: FamilyRisks }>({
        path: '/phuHuynh/ruiRo',
        method: 'POST',
        json: JSON.parse(json) as unknown,
      })
      .then((response) => {
        if (live) setDone({ key, data: response.data });
      })
      .catch(() => {
        if (live) setDone({ key, data: null });
      });
    return () => {
      live = false;
    };
  }, [api, key, json]);
  const current = done && done.key === key ? done : undefined;
  return {
    data: current?.data ?? null,
    failed: current !== undefined && current.data === null,
    reload: () => setVersion((v) => v + 1),
  };
}

export function RiskBadge({
  risk,
}: {
  readonly risk: Pick<FamilyRisk, 'diem' | 'muc'> | undefined;
}): ReactElement | null {
  const { t } = useTranslation();
  if (!risk) return null;
  return (
    <StatusBadge size='sm' tone={TONE[risk.muc]}>
      {t(`edu.giaDinh.level.${risk.muc}`)} ({risk.diem})
    </StatusBadge>
  );
}

function FamilyBody({
  phuHuynhId,
}: {
  readonly phuHuynhId: number;
}): ReactElement {
  const { t } = useTranslation();
  const { result, reload } = useRequest<Family>('/phuHuynh/hoSo360', {
    phuHuynhId,
  });
  if (result.state === 'loading') {
    return <p className='text-sm text-muted-foreground'>…</p>;
  }
  if (result.state === 'error') {
    return (
      <div className='flex flex-col gap-2 text-sm'>
        <p role='alert'>{t('edu.giaDinh.loadError')}</p>
        <Button type='button' size='sm' variant='outline' onClick={reload}>
          {t('edu.common.retry')}
        </Button>
      </div>
    );
  }
  const family = result.data;
  return (
    <div className='flex flex-col gap-4 text-sm'>
      <div className='flex flex-wrap items-center gap-2'>
        <span className='text-3xl font-semibold tabular-nums'>
          {family.diem}
        </span>
        <StatusBadge size='sm' tone={TONE[family.muc]}>
          {t(`edu.giaDinh.level.${family.muc}`)}
        </StatusBadge>
        <StatusBadge size='sm' tone='info'>
          {t('edu.giaDinh.stage')}: {t(`edu.giaDinh.stages.${family.giaiDoan}`)}
        </StatusBadge>
      </div>
      <section aria-label={t('edu.giaDinh.reasons')}>
        <h3 className='mb-1 font-medium'>{t('edu.giaDinh.reasons')}</h3>
        {family.lyDo.length === 0 ? (
          <p className='text-muted-foreground'>{t('edu.giaDinh.noReason')}</p>
        ) : (
          <ul className='flex list-disc flex-col gap-1 pl-5'>
            {family.lyDo.map((line) => (
              <li key={line.ma}>
                {t(
                  line.ma === 'lau_khong_cham_soc' && line.so == null
                    ? 'edu.giaDinh.reason.lau_khong_cham_soc_chua_tung'
                    : `edu.giaDinh.reason.${line.ma}`,
                  { n: line.so ?? 0, points: line.diem },
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      {family.thieu.map((part) => (
        <p key={part} className='text-xs text-muted-foreground'>
          {t(`edu.giaDinh.missing.${part}`)}
        </p>
      ))}
      <p className='text-muted-foreground'>
        {family.ngayGoiGanNhat
          ? t('edu.giaDinh.lastCall', { day: family.ngayGoiGanNhat })
          : t('edu.giaDinh.neverCalled')}
      </p>
      {family.con.length > 0 ? (
        <section aria-label={t('edu.giaDinh.children')}>
          <h3 className='mb-1 font-medium'>{t('edu.giaDinh.children')}</h3>
          <ul className='flex flex-col gap-1'>
            {family.con.map((c) => (
              <li key={c.id}>
                {t('edu.giaDinh.child', {
                  name: c.hoTen,
                  code: c.ma,
                  left: c.soBuoiConLai,
                  absent: c.vang,
                })}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/** Opens the 360° file and risk score of a family. Only for who may read the care log (the coach may not). */
export function FamilyRiskButton({
  phuHuynhId,
  name,
}: {
  readonly phuHuynhId: number;
  readonly name: string;
}): ReactElement | null {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.chamSoc' },
    action: 'view',
  });
  if (!can) return null;
  return (
    <>
      <Button
        type='button'
        size='sm'
        variant='ghost'
        className='h-6 px-1.5 text-[11px]'
        onClick={() => setOpen(true)}
      >
        <Gauge className='mr-1 h-3.5 w-3.5' />
        {t('edu.giaDinh.open')}
      </Button>
      {open ? (
        <Dialog
          open
          onOpenChange={(next) => (next ? undefined : setOpen(false))}
        >
          <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-lg'>
            <DialogHeader>
              <DialogTitle>
                {t('edu.giaDinh.title')}: {name}
              </DialogTitle>
              <DialogDescription>
                {t('edu.giaDinh.description')}
              </DialogDescription>
            </DialogHeader>
            <FamilyBody phuHuynhId={phuHuynhId} />
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
