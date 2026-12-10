import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';

import { CreateDemandDialog } from '../../de-nghi-thu.js';
import { formatMoney } from '../../format.js';
import { useRequest } from '../../kit.js';
import type { Term } from '../types.js';

/** The part of an open demand to pay the notice needs. */
export interface OpenDemand {
  readonly id: number;
  readonly ma: string;
  readonly soTien: number;
}

/**
 * The demand to pay on the notice (D1-09a). With an open one, the transfer code of the picture is the demand's: its
 * amount, and a note that carries its `DN-` code so the bank line is matched to it. Without one, whoever may make
 * demands makes it here. Mounted only for who may read demands.
 */
export function NoticeDemand(props: {
  readonly studentId: number;
  readonly term: Term;
  /** Whether the picture uses the open demand. */
  readonly used: boolean;
  readonly onUsed: (used: boolean) => void;
  readonly onDemand: (demand: OpenDemand | null) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const { onDemand, term } = props;
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.deNghiThu' },
    action: 'manage',
  });
  const [creating, setCreating] = useState(false);
  const { result, reload } = useRequest<{
    readonly rows: readonly OpenDemand[];
  }>('/deNghiThu/danhSach', {
    hocVienId: props.studentId,
    trangThai: 'mo',
    limit: 1,
  });
  const demand =
    result.state === 'ready' ? (result.data.rows[0] ?? null) : null;
  useEffect(() => {
    onDemand(demand);
  }, [demand, onDemand]);
  if (result.state !== 'ready') return null;
  if (!demand && !canManage) return null;
  // A package that still owes money is asked for itself; otherwise the next one, of the same size.
  const owes = term.conNo > 0 && term.goiHocId !== null;
  return (
    <div className='flex flex-col gap-2 border-t pt-3'>
      {demand ? (
        <label className='flex items-center gap-2 text-sm'>
          <Checkbox
            checked={props.used}
            onCheckedChange={(checked) => props.onUsed(checked === true)}
          />
          {t('edu.deNghiThu.onNotice', {
            ma: demand.ma,
            amount: formatMoney(demand.soTien),
          })}
        </label>
      ) : (
        <Button
          variant='outline'
          size='sm'
          className='self-start'
          onClick={() => setCreating(true)}
        >
          {t('edu.deNghiThu.create')}
        </Button>
      )}
      {creating ? (
        <CreateDemandDialog
          studentId={String(props.studentId)}
          initialPackageId={owes ? String(term.goiHocId) : ''}
          initialSessions={owes ? '' : String(term.soBuoi)}
          onClose={() => setCreating(false)}
          onSaved={reload}
        />
      ) : null}
    </div>
  );
}
