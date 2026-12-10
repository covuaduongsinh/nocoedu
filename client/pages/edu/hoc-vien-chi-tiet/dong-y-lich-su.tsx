import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { text, usePagedRows } from '../kit.js';
import { RowsTable } from '../list-page.js';

/** A timestamp as `24/01/2027 18:05`, in the time of Vietnam. */
function moment(value: unknown): string {
  if (typeof value !== 'string' || !value) return '';
  const time = new Date(value);
  return Number.isNaN(time.getTime())
    ? value
    : time.toLocaleString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
}

/**
 * The consents on record for the student, newest first: what was answered, through which channel, when and to which
 * version of the terms (D4-07). A withdrawn one stays in the list. Shown only to who holds `edu.dongY` `view`.
 */
export function ConsentHistory({
  studentId,
}: {
  readonly studentId: number;
}): ReactElement | null {
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.dongY' },
    action: 'view',
  });
  return can ? <ConsentTable studentId={studentId} /> : null;
}

function ConsentTable({
  studentId,
}: {
  readonly studentId: number;
}): ReactElement {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const consents = usePagedRows('dongY', {
    page,
    where: { hocVienId: studentId },
    descending: true,
  });
  return (
    <section className='flex flex-col gap-3'>
      <h2 className='text-base font-semibold'>{t('edu.consent.title')}</h2>
      <RowsTable
        loaded={consents.loaded}
        onRetry={consents.reload}
        emptyTitle={t('edu.consent.empty')}
        emptyHint={t('edu.consent.emptyHint')}
        paging={{ page, total: consents.total, onPage: setPage }}
        columns={[
          {
            key: 'mucDich',
            label: t('edu.consent.purpose'),
            render: (row) => t(`edu.consent.purposeName.${text(row.mucDich)}`),
          },
          {
            key: 'dongY',
            label: t('edu.consent.answer'),
            render: (row) =>
              row.dongY !== true
                ? t('edu.consent.no')
                : row.treDongY === true
                  ? t('edu.consent.yesWithChild')
                  : t('edu.consent.yes'),
          },
          {
            key: 'kenh',
            label: t('edu.consent.channel'),
            render: (row) => t(`edu.consent.channelName.${text(row.kenh)}`),
          },
          {
            key: 'thoiDiem',
            label: t('edu.consent.time'),
            render: (row) => moment(row.thoiDiem),
          },
          {
            key: 'phienBanDieuKhoan',
            label: t('edu.consent.version'),
            render: (row) => text(row.phienBanDieuKhoan),
          },
          {
            key: 'rutLaiLuc',
            label: t('edu.consent.withdrawn'),
            render: (row) => moment(row.rutLaiLuc),
          },
        ]}
      />
    </section>
  );
}
