import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';

import { useRequest } from './kit.js';

function Label({ hocVienId }: { readonly hocVienId: number }) {
  const { t } = useTranslation();
  const { result } = useRequest<{ readonly total: number }>(
    '/phanAnh/danhSach',
    { trangThai: 'mo', hocVienId, limit: 1 },
  );
  if (result.state !== 'ready' || !result.data.total) return null;
  return (
    <StatusBadge size='sm' tone='warning'>
      {t('edu.phanAnh.openLabel')}
    </StatusBadge>
  );
}

/**
 * "Có phản ánh đang mở" next to a student's name (D2-07), only for who may read complaints (never a coach: a complaint
 * may be about them). Nothing of the complaint itself is shown.
 */
export function OpenComplaintLabel(props: {
  readonly hocVienId: number;
}): ReactElement | null {
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.phanAnh' },
    action: 'view',
  });
  return can ? <Label hocVienId={props.hocVienId} /> : null;
}
