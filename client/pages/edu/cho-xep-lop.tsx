import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import { FormDialog, SelectField, TextField } from './form-parts.js';
import { ClassFullWarning } from './si-so-canh-bao.js';
import { useClassSizes } from './si-so.js';
import { LEVEL_KEYS, post, text, useRequest, useRows } from './kit.js';

interface Waiting {
  readonly id: number;
  readonly ma: string;
  readonly hoTen: string;
  readonly levelKey: string;
  readonly coSoId: number;
  readonly nguon: string | null;
  readonly ngayVaoCho: string | null;
  readonly ghiChu: string | null;
}

interface WaitingList {
  readonly tong: number;
  readonly rows: readonly Waiting[];
}

const SOURCES = ['nhap_tay', 'lead_chot', 'quay_lai_sau_nghi'] as const;

/**
 * The waiting list (L4-3): "Chờ xếp lớp" is the waiting list. The list is by branch and level, with where each student
 * came from and since when; a student is put on it by hand and placed in a class of his branch from here. There is no
 * deposit, so nothing here touches the cash book.
 */
export default function ChoXepLopPage(): ReactElement {
  const { t } = useTranslation();
  const [coSoId, setCoSoId] = useState('');
  const [levelKey, setLevelKey] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [adding, setAdding] = useState(false);
  const [placing, setPlacing] = useState<Waiting>();
  const branches = useRows('coSo').loaded;
  const branchRows = branches.state === 'ready' ? branches.rows : [];
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.choXepLop' },
    action: 'manage',
  });
  const { result } = useRequest<WaitingList>('/choXepLop/danhSach', {
    limit: 100,
    reload: reloadKey,
    ...(coSoId !== '' ? { coSoId: Number(coSoId) } : {}),
    ...(levelKey !== '' ? { levelKey } : {}),
  });
  const data = result.state === 'ready' ? result.data : undefined;
  const changed = (): void => setReloadKey((value) => value + 1);
  return (
    <PageContainer className='mx-auto max-w-5xl pb-16'>
      <PageHeader
        title={t('edu.choXepLop.title')}
        description={t('edu.choXepLop.description')}
        actions={
          canManage ? (
            <Button size='sm' onClick={() => setAdding(true)}>
              {t('edu.choXepLop.add')}
            </Button>
          ) : null
        }
      />
      <div className='mb-3 flex flex-wrap gap-3'>
        <SelectField
          id='cx-co-so'
          label={t('edu.choXepLop.branch')}
          value={coSoId}
          onChange={setCoSoId}
          options={[
            { value: '', label: t('edu.choXepLop.all') },
            ...branchRows.map((row) => ({
              value: String(row.id),
              label: text(row.ten),
            })),
          ]}
        />
        <SelectField
          id='cx-level'
          label={t('edu.choXepLop.level')}
          value={levelKey}
          onChange={setLevelKey}
          options={[
            { value: '', label: t('edu.choXepLop.all') },
            ...LEVEL_KEYS.map((key) => ({ value: key, label: key })),
          ]}
        />
      </div>
      {data && data.rows.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('edu.choXepLop.student')}</TableHead>
              <TableHead>{t('edu.choXepLop.level')}</TableHead>
              <TableHead>{t('edu.choXepLop.source')}</TableHead>
              <TableHead>{t('edu.choXepLop.since')}</TableHead>
              <TableHead>{t('edu.choXepLop.note')}</TableHead>
              {canManage ? (
                <TableHead>{t('edu.common.actions')}</TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  {row.hoTen} ({row.ma})
                </TableCell>
                <TableCell>{row.levelKey}</TableCell>
                <TableCell>
                  {row.nguon
                    ? t(`edu.choXepLop.sources.${row.nguon}`)
                    : t('edu.choXepLop.unknown')}
                </TableCell>
                <TableCell>{row.ngayVaoCho ?? ''}</TableCell>
                <TableCell>{row.ghiChu ?? ''}</TableCell>
                {canManage ? (
                  <TableCell>
                    <Button size='sm' onClick={() => setPlacing(row)}>
                      {t('edu.choXepLop.place')}
                    </Button>
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className='text-sm text-muted-foreground'>
          {t('edu.choXepLop.empty')}
        </p>
      )}
      {adding ? (
        <AddDialog onClose={() => setAdding(false)} onSaved={changed} />
      ) : null}
      {placing ? (
        <PlaceDialog
          student={placing}
          onClose={() => setPlacing(undefined)}
          onSaved={changed}
        />
      ) : null}
    </PageContainer>
  );
}

function AddDialog(props: {
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [studentId, setStudentId] = useState('');
  const [source, setSource] = useState<string>(SOURCES[0]);
  const [note, setNote] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.choXepLop.addTitle')}
      description={t('edu.choXepLop.addHint')}
      submitLabel={t('edu.choXepLop.add')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/choXepLop/them', {
          hocVienId: Number(studentId),
          nguon: source,
          ...(note !== '' ? { ghiChu: note } : {}),
        });
        props.onSaved();
      }}
    >
      <TextField
        id='cx-hoc-vien'
        label={t('edu.choXepLop.studentId')}
        type='number'
        value={studentId}
        required
        onChange={setStudentId}
      />
      <SelectField
        id='cx-nguon'
        label={t('edu.choXepLop.source')}
        value={source}
        required
        onChange={setSource}
        options={SOURCES.map((value) => ({
          value,
          label: t(`edu.choXepLop.sources.${value}`),
        }))}
      />
      <TextField
        id='cx-ghi-chu'
        label={t('edu.choXepLop.note')}
        value={note}
        onChange={setNote}
      />
    </FormDialog>
  );
}

function PlaceDialog(props: {
  readonly student: Waiting;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const classes = useRows('lop').loaded;
  const sizes = useClassSizes();
  const options = (classes.state === 'ready' ? classes.rows : [])
    .filter((row) => Number(row.coSoId) === props.student.coSoId)
    .map((row) => ({
      value: String(row.id),
      label: sizes.label(row.id, text(row.ten)),
    }));
  const [lopId, setLopId] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.choXepLop.placeTitle', { name: props.student.hoTen })}
      description={t('edu.choXepLop.placeHint')}
      submitLabel={t('edu.choXepLop.place')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/choXepLop/xepLop', {
          hocVienId: props.student.id,
          lopId: Number(lopId),
        });
        props.onSaved();
      }}
    >
      <SelectField
        id='cx-lop'
        label={t('edu.choXepLop.class')}
        value={lopId}
        required
        onChange={setLopId}
        options={[{ value: '', label: '' }, ...options]}
      />
      <ClassFullWarning text={sizes.warning(lopId)} />
    </FormDialog>
  );
}
