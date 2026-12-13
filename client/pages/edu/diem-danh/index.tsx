import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { useSearchParams } from 'react-router';

import { Tabs, TabsList, TabsTrigger } from '#components/ui/tabs';

import { DiemDanhTab } from './diem-danh-tab.js';
import { NhapLarkBaseTab } from './nhap-lark-base-tab.js';
import { SoDiemDanhTab } from './so-diem-danh-tab.js';

type TabKey = 'diem-danh' | 'so' | 'nhap-lark';

/**
 * Attendance (`/diem-danh`): up to three tabs kept in the URL. "Điểm danh" (default) takes the register of a session
 * (`?buoi=<id>` opens one); "Sổ điểm danh" (`?tab=so`) looks attendance up over a period; "Nhập từ Lark Base"
 * (`?tab=nhap-lark`) imports attendance directly from an exported `.base` file and is visible only to roles holding
 * `edu.hocVien` `import`, `edu.diemDanh` `record`, and `edu.buoiHoc` `manage` (Administrator & Branch Manager).
 */
export default function DiemDanhPage(): ReactElement {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { can: canImportStudents } = useCan({
    resource: { type: 'composite', id: 'edu.hocVien' },
    action: 'import',
  });
  const { can: canRecordAttendance } = useCan({
    resource: { type: 'composite', id: 'edu.diemDanh' },
    action: 'record',
  });
  const { can: canManageSessions } = useCan({
    resource: { type: 'composite', id: 'edu.buoiHoc' },
    action: 'manage',
  });
  const canImportLarkBase =
    canImportStudents && canRecordAttendance && canManageSessions;

  const rawTab = params.get('tab');
  const tab: TabKey =
    rawTab === 'so'
      ? 'so'
      : rawTab === 'nhap-lark' && canImportLarkBase
        ? 'nhap-lark'
        : 'diem-danh';

  const tabs = (
    <Tabs
      value={tab}
      onValueChange={(value) =>
        setParams(
          value === 'so'
            ? { tab: 'so' }
            : value === 'nhap-lark'
              ? { tab: 'nhap-lark' }
              : {},
          { replace: false },
        )
      }
    >
      <TabsList aria-label={t('edu.diemDanh.title')}>
        <TabsTrigger value='diem-danh'>
          {t('edu.diemDanh.tab.take')}
        </TabsTrigger>
        <TabsTrigger value='so'>{t('edu.diemDanh.tab.register')}</TabsTrigger>
        {canImportLarkBase ? (
          <TabsTrigger value='nhap-lark'>
            {t('edu.diemDanh.tab.larkImport')}
          </TabsTrigger>
        ) : null}
      </TabsList>
    </Tabs>
  );

  if (tab === 'so') return <SoDiemDanhTab tabs={tabs} />;
  if (tab === 'nhap-lark') return <NhapLarkBaseTab tabs={tabs} />;
  return <DiemDanhTab tabs={tabs} />;
}
