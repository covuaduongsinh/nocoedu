import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { text, useListState, usePagedRows, type Row } from './kit.js';
import { ListPage, type Column } from './list-page.js';
import { RowManage } from './sua-xoa.js';
import { FamilyRiskButton, RiskBadge } from './phu-huynh-360.js';
import { useFamilyRisks } from './use-family-risks.js';
import { CareLogButton } from './tuong-tac/cham-soc.js';
import { PortalLinkButton } from './cong-phu-huynh/link-button.js';
import { usePortal } from './cong-phu-huynh/use-portal.js';

export default function PhuHuynhPage(): ReactElement {
  const { t } = useTranslation();
  const list = useListState();
  const { loaded, total, reload } = usePagedRows('phuHuynh', {
    page: list.page,
    search: list.applied,
    searchFields: ['ma', 'hoTen', 'soDienThoai'],
    // A merged parent (D2-05) stays only as a tombstone of the merge: the list shows the parent it was merged into.
    whereEmpty: ['gopVaoId'],
  });
  // The risk column and the "needs attention" tab (D2-12): only for who may read the care log.
  const { can: canCare } = useCan({
    resource: { type: 'composite', id: 'edu.chamSoc' },
    action: 'view',
  });
  const [tab, setTab] = useState('all');
  const attention = canCare && tab === 'attention';
  const ids = loaded.state === 'ready' ? loaded.rows.map((row) => row.id) : [];
  const risks = useFamilyRisks(
    canCare && !attention && ids.length > 0 ? { phuHuynhIds: ids } : null,
  );
  const riskOf = new Map(
    (risks.data?.rows ?? []).map((risk) => [risk.phuHuynhId, risk]),
  );
  const worst = useFamilyRisks(attention ? {} : null);
  const portal = usePortal();

  const rowActions = (row: Row): ReactElement => (
    <>
      <CareLogButton
        subject={{ phuHuynhId: Number(row.id) }}
        name={text(row.hoTen)}
      />
      <FamilyRiskButton phuHuynhId={Number(row.id)} name={text(row.hoTen)} />
      {portal.on ? (
        <PortalLinkButton
          phuHuynhId={Number(row.id)}
          name={text(row.hoTen)}
          canManage={portal.canManage}
        />
      ) : null}
      {attention ? null : (
        <RowManage kind='phuHuynh' row={row} onChanged={reload} />
      )}
    </>
  );

  const identity: Column[] = [
    { key: 'ma', label: t('edu.phuHuynh.ma') },
    { key: 'hoTen', label: t('edu.phuHuynh.hoTen') },
  ];
  const columns: Column[] = attention
    ? [
        ...identity,
        {
          key: 'risk',
          label: t('edu.giaDinh.column'),
          render: (row) => (
            <RiskBadge
              risk={worst.data?.rows.find((r) => r.phuHuynhId === row.id)}
            />
          ),
        },
        { key: 'reasons', label: t('edu.giaDinh.attentionReasons') },
      ]
    : [
        ...identity,
        { key: 'soDienThoai', label: t('edu.phuHuynh.soDienThoai') },
        {
          key: 'zalo',
          label: t('edu.phuHuynh.zalo'),
          render: (row) => text(row.zalo),
        },
        ...(canCare
          ? [
              {
                key: 'risk',
                label: t('edu.giaDinh.column'),
                render: (row: Row) => <RiskBadge risk={riskOf.get(row.id)} />,
              },
            ]
          : []),
      ];

  return (
    <ListPage
      title={t('edu.phuHuynh.title')}
      description={
        attention
          ? t('edu.giaDinh.attentionHint')
          : t('edu.phuHuynh.description')
      }
      emptyTitle={
        attention ? t('edu.giaDinh.attentionEmpty') : t('edu.phuHuynh.empty')
      }
      emptyHint={attention ? '' : t('edu.phuHuynh.emptyHint')}
      loaded={
        !attention
          ? loaded
          : worst.data
            ? {
                state: 'ready',
                rows: worst.data.rows.map((risk) => ({
                  id: risk.phuHuynhId,
                  ma: risk.ma,
                  hoTen: risk.hoTen,
                  reasons: risk.lyDo
                    .map((reason) => t(`edu.giaDinh.reasonShort.${reason}`))
                    .join(', '),
                })),
              }
            : { state: worst.failed ? 'error' : 'loading' }
      }
      onRetry={attention ? worst.reload : reload}
      tabs={
        canCare
          ? [
              { key: 'all', label: t('edu.giaDinh.tabAll') },
              { key: 'attention', label: t('edu.giaDinh.tabAttention') },
            ]
          : undefined
      }
      activeTab={tab}
      onTabChange={setTab}
      rowActions={rowActions}
      paging={
        attention ? undefined : { page: list.page, total, onPage: list.setPage }
      }
      search={
        attention
          ? undefined
          : {
              value: list.search,
              label: t('edu.common.search'),
              onChange: list.setSearch,
            }
      }
      columns={columns}
    />
  );
}
