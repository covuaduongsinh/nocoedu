import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import { formatDay, formatMoney } from './format.js';
import { FormDialog } from './form-parts.js';
import { post, useRequest } from './kit.js';

interface FortyRow {
  readonly goiHocId: number;
  readonly ma: string;
  readonly hoTen: string;
  readonly hanNop: string;
  readonly conNo: number;
  readonly quaHan: boolean;
  readonly sapDenHan: boolean;
}
interface FortyList {
  readonly tong: number;
  readonly quaHan: number;
  readonly goi: readonly FortyRow[];
}
interface ConvertPreview {
  readonly soBuoi: number;
  readonly hocPhi: number;
  readonly daThu: number;
  readonly tienSachPhaiNop: number;
  readonly conNo: number;
  readonly quaCu: string | null;
  readonly quaMoi: string | null;
}
interface GiftCost {
  readonly thang: readonly {
    readonly thang: string;
    readonly soGoi: number;
    readonly giaTriQua: number;
    readonly giaTriSachMien: number;
  }[];
}

/**
 * The 40-session packages waiting for their second instalment (L3-4), overdue first, with the "Chuyển thành gói 20"
 * button for the manager and the administrator (a preview first; nothing is converted by itself), and what the gifts and
 * the waived books cost by month.
 */
export function FortySection(props: {
  readonly reloadKey: number;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const [converting, setConverting] = useState<FortyRow>();
  const { can: canConvert } = useCan({
    resource: { type: 'composite', id: 'edu.goiHocChuyen' },
    action: 'convert',
  });
  const list = useRequest<FortyList>('/goi40/danhSach', { k: props.reloadKey });
  const cost = useRequest<GiftCost>('/baoCao/chiPhiQua', {
    k: props.reloadKey,
  });
  return (
    <section className='flex flex-col gap-4'>
      <h2 className='text-base font-semibold'>{t('edu.goi40.title')}</h2>
      {list.result.state !== 'ready' ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      ) : list.result.data.goi.length === 0 ? (
        <div className='rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground'>
          {t('edu.goi40.empty')}
        </div>
      ) : (
        <div className='overflow-x-auto rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('edu.congNo.col.student')}</TableHead>
                <TableHead>{t('edu.goi40.due')}</TableHead>
                <TableHead className='text-right'>
                  {t('edu.thuDot.debt')}
                </TableHead>
                {canConvert ? <TableHead /> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.result.data.goi.map((row) => (
                <TableRow key={row.goiHocId}>
                  <TableCell>
                    <span className='font-medium'>{row.hoTen}</span>{' '}
                    <span className='font-mono text-xs text-muted-foreground'>
                      {row.ma}
                    </span>
                  </TableCell>
                  <TableCell>
                    {formatDay(row.hanNop)}{' '}
                    {row.quaHan ? (
                      <StatusBadge tone='warning' size='sm'>
                        {t('edu.goi40.overdue')}
                      </StatusBadge>
                    ) : row.sapDenHan ? (
                      <StatusBadge tone='info' size='sm'>
                        {t('edu.goi40.soon')}
                      </StatusBadge>
                    ) : null}
                  </TableCell>
                  <TableCell className='text-right font-bold'>
                    {formatMoney(row.conNo)}
                  </TableCell>
                  {canConvert ? (
                    <TableCell className='text-right'>
                      {row.quaHan ? (
                        <Button
                          size='sm'
                          variant='outline'
                          onClick={() => setConverting(row)}
                        >
                          {t('edu.goi40.convert')}
                        </Button>
                      ) : null}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {cost.result.state === 'ready' && cost.result.data.thang.length > 0 ? (
        <div className='flex flex-col gap-2'>
          <h3 className='text-sm font-semibold'>{t('edu.goi40.costTitle')}</h3>
          <div className='overflow-x-auto rounded-lg border'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('edu.goi40.month')}</TableHead>
                  <TableHead className='text-right'>
                    {t('edu.goi40.packages')}
                  </TableHead>
                  <TableHead className='text-right'>
                    {t('edu.goi40.giftValue')}
                  </TableHead>
                  <TableHead className='text-right'>
                    {t('edu.goi40.bookWaived')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cost.result.data.thang.map((row) => (
                  <TableRow key={row.thang}>
                    <TableCell>{row.thang}</TableCell>
                    <TableCell className='text-right'>{row.soGoi}</TableCell>
                    <TableCell className='text-right'>
                      {formatMoney(row.giaTriQua)}
                    </TableCell>
                    <TableCell className='text-right'>
                      {formatMoney(row.giaTriSachMien)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : null}
      {converting ? (
        <ConvertDialog
          row={converting}
          onClose={() => setConverting(undefined)}
          onSaved={() => {
            list.reload();
            props.onChanged();
          }}
        />
      ) : null}
    </section>
  );
}

/** "Chuyển thành gói 20": the dialog fetches the preview first and converts only on confirm. */
function ConvertDialog(props: {
  readonly row: FortyRow;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const preview = useRequest<ConvertPreview>('/goi40/chuyenGoi20', {
    goiHocId: props.row.goiHocId,
    xemTruoc: true,
  });
  return (
    <FormDialog
      open
      title={t('edu.goi40.convertTitle', { name: props.row.hoTen })}
      description={t('edu.goi40.convertHint')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/goi40/chuyenGoi20', {
          goiHocId: props.row.goiHocId,
        });
        props.onSaved();
      }}
    >
      {preview.result.state === 'ready' ? (
        <p className='text-sm' role='status'>
          {t('edu.goi40.convertPreview', {
            paid: formatMoney(preview.result.data.daThu),
            books: formatMoney(preview.result.data.tienSachPhaiNop),
            gift: preview.result.data.quaMoi ?? '—',
          })}
        </p>
      ) : preview.result.state === 'error' ? (
        <p role='alert' className='text-sm text-destructive'>
          {t('edu.common.loadError')}
        </p>
      ) : (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      )}
    </FormDialog>
  );
}
