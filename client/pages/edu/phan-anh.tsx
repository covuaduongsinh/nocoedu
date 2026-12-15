import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Plus } from 'lucide-react';
import { useState, type ReactElement } from 'react';

import { RowActions } from '#components/row-actions';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';

import {
  PHAN_ANH_KENH,
  PHAN_ANH_MUC_DO,
  PHAN_ANH_NGUYEN_NHAN,
  PHAN_ANH_NOI_DUNG_MAX,
  PHAN_ANH_TRANG_THAI,
} from '../../../shared/edu-phan-anh.js';
import { formatDay } from './format.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { post, text, useRequest, useRows } from './kit.js';
import type { Loaded, Row } from './kit.js';
import { ListPage } from './list-page.js';

interface ComplaintList {
  readonly rows: readonly Row[];
  readonly total: number;
  readonly quaHan: number;
}

interface ComplaintDetail {
  readonly phanAnh: Row;
  readonly tuongTac: readonly Row[];
}

type TabKey = 'mo' | 'qua_han' | 'da_giai_quyet' | 'dong';

const PAGE_SIZE = 25;

/** The filter a tab sends: the open ones, the overdue ones, the resolved ones, the closed ones. */
function filterOf(tab: TabKey): Record<string, unknown> {
  return tab === 'qua_han'
    ? { trangThai: 'mo', quaHan: true }
    : { trangThai: tab };
}

const toneOf = (level: string): 'warning' | 'info' | 'neutral' =>
  level === 'rat_nghiem_trong' || level === 'nghiem_trong'
    ? 'warning'
    : level === 'trung_binh'
      ? 'info'
      : 'neutral';

/**
 * "Phản ánh" (`/phan-anh`, D2-07): the complaints of the caller's branches, the most urgent first. Whoever may `record`
 * logs and updates them; whoever may only `view` reads them. The coach has no access: a complaint may be about them.
 */
export default function PhanAnhPage(): ReactElement {
  const { t } = useTranslation();
  const { can: canRecord } = useCan({
    resource: { type: 'composite', id: 'edu.phanAnh' },
    action: 'record',
  });
  const [tab, setTab] = useState<TabKey>('mo');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState<Row>();
  const [editing, setEditing] = useState<Row>();
  const [asking, setAsking] = useState<Row>();
  const list = useRequest<ComplaintList>('/phanAnh/danhSach', {
    ...filterOf(tab),
    trang: page,
    limit: PAGE_SIZE,
  });
  const data = list.result.state === 'ready' ? list.result.data : undefined;
  const loaded: Loaded<Row> = data
    ? { state: 'ready', rows: data.rows }
    : list.result.state === 'ready'
      ? { state: 'loading' }
      : { state: list.result.state };

  return (
    <>
      <ListPage
        title={t('edu.phanAnh.title')}
        description={t('edu.phanAnh.description')}
        emptyTitle={t('edu.phanAnh.empty')}
        emptyHint={t('edu.phanAnh.emptyHint')}
        loaded={loaded}
        onRetry={list.reload}
        tabs={(['mo', 'qua_han', 'da_giai_quyet', 'dong'] as const).map(
          (key) => ({
            key,
            label: t(`edu.phanAnh.tab.${key}`),
            ...(key === 'qua_han' && data ? { count: data.quaHan } : {}),
          }),
        )}
        activeTab={tab}
        onTabChange={(key) => {
          setTab(key as TabKey);
          setPage(1);
        }}
        paging={{ page, total: data?.total ?? 0, onPage: setPage }}
        actions={
          canRecord ? (
            <Button onClick={() => setCreating(true)} className='gap-1.5'>
              <Plus className='h-4 w-4' />
              <span>{t('edu.phanAnh.new')}</span>
            </Button>
          ) : null
        }
        columns={[
          {
            key: 'ma',
            label: t('edu.phanAnh.col.ma'),
            render: (r) => text(r.ma),
          },
          {
            key: 'mucDo',
            label: t('edu.phanAnh.col.level'),
            render: (r) => (
              <StatusBadge size='sm' tone={toneOf(text(r.mucDo))}>
                {t(`edu.phanAnh.level.${text(r.mucDo)}`)}
              </StatusBadge>
            ),
          },
          {
            key: 'trangThai',
            label: t('edu.phanAnh.col.status'),
            render: (r) => t(`edu.phanAnh.status.${text(r.trangThai)}`),
          },
          {
            key: 'kenh',
            label: t('edu.phanAnh.col.channel'),
            render: (r) => t(`edu.phanAnh.channel.${text(r.kenh)}`),
          },
          {
            key: 'noiDung',
            label: t('edu.phanAnh.col.content'),
            render: (r) => text(r.noiDung).slice(0, 80),
          },
          {
            key: 'hanXuLy',
            label: t('edu.phanAnh.col.due'),
            render: (r) => (
              <span>
                {formatDay(r.hanXuLy)}
                {r.quaHan ? (
                  <StatusBadge size='sm' tone='warning'>
                    {t('edu.phanAnh.overdue')}
                  </StatusBadge>
                ) : null}
              </span>
            ),
          },
        ]}
        rowActions={(row) => (
          <RowActions
            label={t('edu.phanAnh.rowActions', { ma: text(row.ma) })}
            actions={[
              {
                key: 'view',
                label: t('edu.phanAnh.view'),
                onClick: () => setViewing(row),
              },
              canRecord && {
                key: 'edit',
                label: t('edu.phanAnh.edit'),
                onClick: () => setEditing(row),
              },
              canRecord &&
                (row.trangThai === 'da_giai_quyet' ||
                  row.trangThai === 'dong') && {
                  key: 'ask',
                  label: t('edu.phanAnh.ask'),
                  onClick: () => setAsking(row),
                },
            ]}
          />
        )}
      />
      {creating ? (
        <CreateDialog
          onClose={() => setCreating(false)}
          onSaved={list.reload}
        />
      ) : null}
      {viewing ? (
        <DetailDialog
          id={Number(viewing.id)}
          onClose={() => setViewing(undefined)}
        />
      ) : null}
      {editing ? (
        <EditDialog
          row={editing}
          onClose={() => setEditing(undefined)}
          onSaved={list.reload}
        />
      ) : null}
      {asking ? (
        <SatisfactionDialog
          row={asking}
          onClose={() => setAsking(undefined)}
          onSaved={list.reload}
        />
      ) : null}
    </>
  );
}

function CreateDialog(props: {
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const branches = useRows('eduCoSo');
  const [form, setForm] = useState({
    coSoId: '',
    hocVienId: '',
    kenh: 'goi',
    mucDo: 'trung_binh',
    noiDung: '',
  });
  const set =
    (key: keyof typeof form) =>
    (value: string): void =>
      setForm((current) => ({ ...current, [key]: value }));
  return (
    <FormDialog
      open
      title={t('edu.phanAnh.new')}
      description={t('edu.phanAnh.newHint')}
      submitLabel={t('edu.phanAnh.new')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/phanAnh/tao', {
          coSoId: Number(form.coSoId),
          ...(form.hocVienId !== ''
            ? { hocVienId: Number(form.hocVienId) }
            : {}),
          kenh: form.kenh,
          mucDo: form.mucDo,
          noiDung: form.noiDung,
        });
        props.onSaved();
      }}
    >
      <SelectField
        id='pa-co-so'
        label={t('edu.phanAnh.form.branch')}
        value={form.coSoId}
        required
        onChange={set('coSoId')}
        options={(branches.loaded.state === 'ready'
          ? branches.loaded.rows
          : []
        ).map((row) => ({ value: String(row.id), label: text(row.ten) }))}
      />
      <TextField
        id='pa-hoc-vien'
        type='number'
        label={t('edu.phanAnh.form.student')}
        hint={t('edu.phanAnh.form.studentHint')}
        value={form.hocVienId}
        onChange={set('hocVienId')}
      />
      <SelectField
        id='pa-kenh'
        label={t('edu.phanAnh.col.channel')}
        value={form.kenh}
        required
        onChange={set('kenh')}
        options={PHAN_ANH_KENH.map((value) => ({
          value,
          label: t(`edu.phanAnh.channel.${value}`),
        }))}
      />
      <SelectField
        id='pa-muc-do'
        label={t('edu.phanAnh.col.level')}
        value={form.mucDo}
        required
        onChange={set('mucDo')}
        options={PHAN_ANH_MUC_DO.map((value) => ({
          value,
          label: t(`edu.phanAnh.level.${value}`),
        }))}
      />
      <TextField
        id='pa-noi-dung'
        label={t('edu.phanAnh.col.content')}
        hint={t('edu.phanAnh.form.contentHint', { max: PHAN_ANH_NOI_DUNG_MAX })}
        value={form.noiDung}
        required
        onChange={set('noiDung')}
      />
    </FormDialog>
  );
}

function EditDialog(props: {
  readonly row: Row;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [status, setStatus] = useState(text(props.row.trangThai));
  const [level, setLevel] = useState(text(props.row.mucDo));
  const [cause, setCause] = useState(text(props.row.nguyenNhan));
  const [resolution, setResolution] = useState(text(props.row.cachGiaiQuyet));
  return (
    <FormDialog
      open
      title={t('edu.phanAnh.editTitle', { ma: text(props.row.ma) })}
      description={t('edu.phanAnh.editHint')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/phanAnh/capNhat', {
          id: props.row.id,
          ...(status !== props.row.trangThai ? { trangThai: status } : {}),
          ...(level !== props.row.mucDo ? { mucDo: level } : {}),
          ...(cause !== '' ? { nguyenNhan: cause } : {}),
          ...(resolution !== '' ? { cachGiaiQuyet: resolution } : {}),
        });
        props.onSaved();
      }}
    >
      <SelectField
        id='pa-trang-thai'
        label={t('edu.phanAnh.col.status')}
        value={status}
        required
        onChange={setStatus}
        options={PHAN_ANH_TRANG_THAI.map((value) => ({
          value,
          label: t(`edu.phanAnh.status.${value}`),
        }))}
      />
      <SelectField
        id='pa-muc-do-sua'
        label={t('edu.phanAnh.col.level')}
        value={level}
        required
        onChange={setLevel}
        options={PHAN_ANH_MUC_DO.map((value) => ({
          value,
          label: t(`edu.phanAnh.level.${value}`),
        }))}
      />
      <SelectField
        id='pa-nguyen-nhan'
        label={t('edu.phanAnh.form.cause')}
        value={cause}
        allowEmpty
        onChange={setCause}
        options={PHAN_ANH_NGUYEN_NHAN.map((value) => ({
          value,
          label: t(`edu.phanAnh.cause.${value}`),
        }))}
      />
      <TextField
        id='pa-cach-giai-quyet'
        label={t('edu.phanAnh.form.resolution')}
        hint={t('edu.phanAnh.form.resolutionHint')}
        value={resolution}
        onChange={setResolution}
      />
    </FormDialog>
  );
}

function SatisfactionDialog(props: {
  readonly row: Row;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [score, setScore] = useState(
    props.row.diemHaiLong ? text(props.row.diemHaiLong) : '5',
  );
  return (
    <FormDialog
      open
      title={t('edu.phanAnh.askTitle', { ma: text(props.row.ma) })}
      description={t('edu.phanAnh.askHint')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/phanAnh/hoiHaiLong', {
          id: props.row.id,
          diem: Number(score),
        });
        props.onSaved();
      }}
    >
      <SelectField
        id='pa-diem'
        label={t('edu.phanAnh.score')}
        value={score}
        required
        onChange={setScore}
        options={['1', '2', '3', '4', '5'].map((value) => ({
          value,
          label: value,
        }))}
      />
    </FormDialog>
  );
}

/** One complaint with the talks that point at it, oldest first. */
function DetailDialog(props: {
  readonly id: number;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const { result } = useRequest<ComplaintDetail>('/phanAnh/chiTiet', {
    id: props.id,
  });
  const data = result.state === 'ready' ? result.data : undefined;
  return (
    <FormDialog
      open
      title={t('edu.phanAnh.detailTitle', {
        ma: data ? text(data.phanAnh.ma) : '',
      })}
      onClose={props.onClose}
      submitLabel={t('edu.phanAnh.close')}
      onSubmit={async () => undefined}
    >
      {data ? (
        <div className='flex flex-col gap-3 text-sm'>
          <p>{text(data.phanAnh.noiDung)}</p>
          {data.phanAnh.cachGiaiQuyet ? (
            <p>
              <strong>{t('edu.phanAnh.form.resolution')}:</strong>{' '}
              {text(data.phanAnh.cachGiaiQuyet)}
            </p>
          ) : null}
          <h3 className='font-semibold'>{t('edu.phanAnh.timeline')}</h3>
          {data.tuongTac.length === 0 ? (
            <p className='text-muted-foreground'>
              {t('edu.phanAnh.timelineEmpty')}
            </p>
          ) : (
            <ul className='flex flex-col gap-1'>
              {data.tuongTac.map((talk) => (
                // ui-component-exception: a read-only timeline of contacts inside a dialog, each a single line with no paging, sorting or selection
                <li key={talk.id}>
                  {formatDay(talk.ngay)} - {text(talk.kenh)} - {text(talk.loai)}
                  {talk.diemHaiLong ? ` (${text(talk.diemHaiLong)}/5)` : ''}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      )}
    </FormDialog>
  );
}
