import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Plus } from 'lucide-react';
import { useState, type ReactElement } from 'react';

import { RowActions } from '#components/row-actions';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';

import { formatDay, formatMoney } from './format.js';
import { FormDialog, TextField } from './form-parts.js';
import { post, text, todayVn, useRequest } from './kit.js';
import type { Loaded, Row } from './kit.js';
import { ListPage } from './list-page.js';

interface PriceList {
  readonly bangGia: readonly Row[];
}

/**
 * "Bảng giá" (`/bang-gia`, L3-1): every version of the price of each package. Everyone who sells a package reads it;
 * only who holds `edu.bangGia` `manage` (the administrator) sets a price, which is a new row from a day, never an edit.
 */
export default function BangGiaPage(): ReactElement {
  const { t } = useTranslation();
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.bangGia' },
    action: 'manage',
  });
  const api = useApiClient();
  const [creating, setCreating] = useState(false);
  const prices = useRequest<PriceList>('/bangGia/danhSach', {});
  const loaded: Loaded<Row> =
    prices.result.state === 'ready'
      ? { state: 'ready', rows: prices.result.data.bangGia }
      : { state: prices.result.state };
  const money = (amount: unknown): string =>
    t('edu.common.money', { amount: formatMoney(Number(amount)) });
  const statusOf = (row: Row): string =>
    row.trangThai === 'ngung'
      ? 'ngung'
      : row.hienHanh
        ? 'hien_hanh'
        : row.chuaToi
          ? 'sap_toi'
          : 'da_thay';

  return (
    <>
      <ListPage
        title={t('edu.bangGia.title')}
        description={t('edu.bangGia.description')}
        emptyTitle={t('edu.bangGia.empty')}
        emptyHint={t('edu.bangGia.emptyHint')}
        loaded={loaded}
        onRetry={prices.reload}
        actions={
          canManage ? (
            <Button onClick={() => setCreating(true)} className='gap-1.5'>
              <Plus className='h-4 w-4' />
              <span>{t('edu.bangGia.new')}</span>
            </Button>
          ) : null
        }
        columns={[
          {
            key: 'soBuoi',
            label: t('edu.bangGia.col.sessions'),
            render: (row) => text(row.soBuoi),
          },
          {
            key: 'hocPhi',
            label: t('edu.bangGia.col.tuition'),
            render: (row) => money(row.hocPhi),
          },
          {
            key: 'donGia',
            label: t('edu.bangGia.col.unit'),
            render: (row) => money(Number(row.hocPhi) / Number(row.soBuoi)),
          },
          {
            key: 'tienSach',
            label: t('edu.bangGia.col.book'),
            render: (row) =>
              Number(row.giaTriSachMien) > 0
                ? t('edu.bangGia.bookFree', {
                    amount: formatMoney(Number(row.giaTriSachMien)),
                  })
                : money(row.tienSach),
          },
          {
            key: 'qua',
            label: t('edu.bangGia.col.gift'),
            render: (row) =>
              row.qua
                ? t('edu.bangGia.giftValue', {
                    name: text(row.qua),
                    amount: formatMoney(Number(row.giaTriQua)),
                  })
                : '',
          },
          {
            key: 'soNgayHanNop',
            label: t('edu.bangGia.col.deadline'),
            render: (row) =>
              row.soNgayHanNop
                ? t('edu.bangGia.days', { count: Number(row.soNgayHanNop) })
                : '',
          },
          {
            key: 'tuNgay',
            label: t('edu.bangGia.col.from'),
            render: (row) => formatDay(text(row.tuNgay)),
          },
          {
            key: 'trangThai',
            label: t('edu.bangGia.col.status'),
            render: (row) => (
              <StatusBadge
                size='sm'
                tone={
                  statusOf(row) === 'hien_hanh'
                    ? 'success'
                    : statusOf(row) === 'sap_toi'
                      ? 'info'
                      : 'neutral'
                }
              >
                {t(`edu.bangGia.status.${statusOf(row)}`)}
              </StatusBadge>
            ),
          },
        ]}
        rowActions={(row) =>
          canManage && row.chuaToi && row.trangThai === 'hoat_dong' ? (
            <RowActions
              label={t('edu.bangGia.rowActions', {
                sessions: text(row.soBuoi),
                from: formatDay(text(row.tuNgay)),
              })}
              actions={[
                {
                  key: 'stop',
                  label: t('edu.bangGia.stop'),
                  destructive: true,
                  onClick: () => {
                    void post(api, '/bangGia/ngung', { id: row.id }).then(
                      prices.reload,
                    );
                  },
                },
              ]}
            />
          ) : null
        }
      />
      {creating ? (
        <PriceDialog
          onClose={() => setCreating(false)}
          onSaved={prices.reload}
        />
      ) : null}
    </>
  );
}

/** Sets a new price for a package from a day. */
function PriceDialog(props: {
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [form, setForm] = useState({
    soBuoi: '20',
    hocPhi: '',
    tienSach: '0',
    qua: '',
    giaTriQua: '0',
    giaTriSachMien: '0',
    soNgayHanNop: '',
    tuNgay: todayVn(),
    ghiChu: '',
  });
  const set = (key: keyof typeof form) => (value: string) =>
    setForm({ ...form, [key]: value });
  return (
    <FormDialog
      open
      title={t('edu.bangGia.form.title')}
      description={t('edu.bangGia.form.hint')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/bangGia/taoMoi', {
          soBuoi: Number(form.soBuoi),
          hocPhi: Number(form.hocPhi),
          tienSach: Number(form.tienSach),
          qua: form.qua.trim() || null,
          giaTriQua: Number(form.giaTriQua),
          giaTriSachMien: Number(form.giaTriSachMien),
          soNgayHanNop: form.soNgayHanNop ? Number(form.soNgayHanNop) : null,
          tuNgay: form.tuNgay,
          ghiChu: form.ghiChu.trim() || null,
        });
        props.onSaved();
      }}
    >
      <div className='grid gap-4 sm:grid-cols-2'>
        <TextField
          id='bg-so-buoi'
          type='number'
          label={t('edu.bangGia.col.sessions')}
          value={form.soBuoi}
          required
          onChange={set('soBuoi')}
        />
        <TextField
          id='bg-hoc-phi'
          type='number'
          label={t('edu.bangGia.col.tuition')}
          value={form.hocPhi}
          required
          onChange={set('hocPhi')}
        />
        <TextField
          id='bg-tien-sach'
          type='number'
          label={t('edu.bangGia.col.book')}
          value={form.tienSach}
          required
          onChange={set('tienSach')}
        />
        <TextField
          id='bg-sach-mien'
          type='number'
          label={t('edu.bangGia.form.bookWaived')}
          value={form.giaTriSachMien}
          onChange={set('giaTriSachMien')}
        />
        <TextField
          id='bg-qua'
          label={t('edu.bangGia.form.gift')}
          value={form.qua}
          onChange={set('qua')}
        />
        <TextField
          id='bg-gia-tri-qua'
          type='number'
          label={t('edu.bangGia.form.giftValue')}
          value={form.giaTriQua}
          onChange={set('giaTriQua')}
        />
        <TextField
          id='bg-han-nop'
          type='number'
          label={t('edu.bangGia.form.deadline')}
          value={form.soNgayHanNop}
          onChange={set('soNgayHanNop')}
        />
        <TextField
          id='bg-tu-ngay'
          type='date'
          label={t('edu.bangGia.col.from')}
          value={form.tuNgay}
          required
          onChange={set('tuNgay')}
        />
      </div>
      <TextField
        id='bg-ghi-chu'
        label={t('edu.bangGia.form.note')}
        value={form.ghiChu}
        onChange={set('ghiChu')}
      />
    </FormDialog>
  );
}
