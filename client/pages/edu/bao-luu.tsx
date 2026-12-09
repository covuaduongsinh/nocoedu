import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { LY_DO_NGHI } from '../../../shared/edu-ly-do-nghi.js';
import { Button } from '#components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import { formatMoney } from './format.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { post, todayVn, useRequest } from './kit.js';

interface Freeze {
  readonly id: number;
  readonly hocVienId: number;
  readonly ngayBatDau: string;
  readonly hanCuoi: string;
  readonly soBuoiDongBang: number;
  readonly soBuoiMat: number | null;
  readonly trangThai: string;
  readonly quaHan: boolean;
}

interface FreezeList {
  readonly tong: number;
  readonly rows: readonly Freeze[];
}

interface Preview {
  readonly soNgay: number;
  readonly soBuoiConLai: number;
  readonly soBuoiCho: number;
  readonly soBuoiDongBang: number;
  readonly ngayThuGanNhat: string | null;
  readonly toiDaNgay: number;
  readonly daDungNgay: number;
  readonly conLaiNgay: number;
  readonly conNo: number;
  readonly vanDe: string | null;
}

/**
 * The freezes of the sessions of a student (L4-1), the "Bảo lưu" tab of the tuition page. The figures, the 6 months and
 * the debt are the server's: this screen shows the preview of a freeze for the student open in the cashier, confirms it,
 * brings a student back, and processes the freezes past their deadline.
 */
export function FreezeSection(props: {
  readonly studentId: string;
  readonly reloadKey: number;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [creating, setCreating] = useState(false);
  const [resuming, setResuming] = useState<Freeze>();
  const [note, setNote] = useState<string>();
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.baoLuu' },
    action: 'manage',
  });
  const { result, reload } = useRequest<FreezeList>('/baoLuu/danhSach', {
    limit: 100,
    reload: props.reloadKey,
  });
  const data = result.state === 'ready' ? result.data : undefined;
  const changed = (): void => {
    reload();
    props.onChanged();
  };
  return (
    <section className='flex flex-col gap-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div>
          <h2 className='text-lg font-semibold'>{t('edu.baoLuu.title')}</h2>
          <p className='text-sm text-muted-foreground'>
            {t('edu.baoLuu.hint')}
          </p>
        </div>
        {canManage ? (
          <div className='flex gap-2'>
            <Button
              variant='outline'
              title={t('edu.baoLuu.expireHint')}
              onClick={() => {
                void post(api, '/baoLuu/xuLyHetHan', {}).then((response) => {
                  const done = (
                    response as {
                      data?: { soBaoLuu: number; soBuoiMat: number };
                    }
                  ).data;
                  setNote(
                    t('edu.baoLuu.expired', {
                      count: done?.soBaoLuu ?? 0,
                      sessions: done?.soBuoiMat ?? 0,
                    }),
                  );
                  changed();
                });
              }}
            >
              {t('edu.baoLuu.expire')}
            </Button>
            <Button
              disabled={props.studentId === ''}
              onClick={() => setCreating(true)}
            >
              {t('edu.baoLuu.create')}
            </Button>
          </div>
        ) : null}
      </div>
      {note ? <p className='text-sm text-muted-foreground'>{note}</p> : null}
      {data && data.rows.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('edu.baoLuu.student')}</TableHead>
              <TableHead>{t('edu.baoLuu.range')}</TableHead>
              <TableHead>{t('edu.baoLuu.frozen')}</TableHead>
              <TableHead>{t('edu.baoLuu.lost')}</TableHead>
              <TableHead>{t('edu.baoLuu.statusHeader')}</TableHead>
              {canManage ? (
                <TableHead>{t('edu.common.actions')}</TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>{row.hocVienId}</TableCell>
                <TableCell>
                  {row.ngayBatDau} → {row.hanCuoi}
                </TableCell>
                <TableCell>{row.soBuoiDongBang}</TableCell>
                <TableCell>{row.soBuoiMat ?? ''}</TableCell>
                <TableCell>
                  {row.trangThai === 'dang_bao_luu' && row.quaHan
                    ? t('edu.baoLuu.status.quaHan')
                    : t(`edu.baoLuu.status.${row.trangThai}`)}
                </TableCell>
                {canManage ? (
                  <TableCell>
                    {row.trangThai === 'dang_bao_luu' && !row.quaHan ? (
                      <Button size='sm' onClick={() => setResuming(row)}>
                        {t('edu.baoLuu.resume')}
                      </Button>
                    ) : null}
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className='text-sm text-muted-foreground'>{t('edu.baoLuu.empty')}</p>
      )}
      {creating ? (
        <CreateDialog
          studentId={props.studentId}
          onClose={() => setCreating(false)}
          onSaved={changed}
        />
      ) : null}
      {resuming ? (
        <ResumeDialog
          freeze={resuming}
          onClose={() => setResuming(undefined)}
          onSaved={changed}
        />
      ) : null}
    </section>
  );
}

function PreviewBlock(props: {
  readonly studentId: string;
  readonly start: string;
  readonly deadline: string;
}): ReactElement {
  const { t } = useTranslation();
  const { result } = useRequest<Preview>('/baoLuu/xemTruoc', {
    hocVienId: Number(props.studentId),
    ngayBatDau: props.start,
    hanCuoi: props.deadline,
  });
  if (result.state !== 'ready') return <></>;
  const preview = result.data;
  return (
    <div className='flex flex-col gap-1 rounded-md border p-3 text-sm'>
      <p>
        {t('edu.baoLuu.preview.frozen', {
          count: preview.soBuoiDongBang,
          left: preview.soBuoiConLai,
          waiting: preview.soBuoiCho,
        })}
      </p>
      <p>
        {t('edu.baoLuu.preview.allowance', {
          max: preview.toiDaNgay,
          since: preview.ngayThuGanNhat ?? t('edu.baoLuu.preview.noPayment'),
          used: preview.daDungNgay,
          left: preview.conLaiNgay,
          days: preview.soNgay,
        })}
      </p>
      {preview.conNo > 0 ? (
        <p>
          {t('edu.baoLuu.preview.debt', { amount: formatMoney(preview.conNo) })}
        </p>
      ) : null}
      {preview.vanDe === 'EDU_FREEZE_TOO_LONG' ? (
        <p role='alert' className='text-destructive'>
          {t('edu.baoLuu.preview.tooLong')}
        </p>
      ) : null}
      {preview.vanDe === 'EDU_FREEZE_ENDS_BEFORE_START' ? (
        <p role='alert' className='text-destructive'>
          {t('edu.baoLuu.preview.endsBeforeStart')}
        </p>
      ) : null}
    </div>
  );
}

function CreateDialog(props: {
  readonly studentId: string;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [start, setStart] = useState(() => todayVn());
  const [deadline, setDeadline] = useState('');
  const [reason, setReason] = useState<string>(LY_DO_NGHI[0]);
  return (
    <FormDialog
      open
      title={t('edu.baoLuu.createTitle')}
      description={t('edu.baoLuu.createHint')}
      submitLabel={t('edu.baoLuu.create')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/baoLuu/tao', {
          hocVienId: Number(props.studentId),
          ngayBatDau: start,
          hanCuoi: deadline,
          lyDo: reason,
        });
        props.onSaved();
      }}
    >
      <TextField
        id='bl-bat-dau'
        label={t('edu.baoLuu.start')}
        type='date'
        value={start}
        required
        onChange={setStart}
      />
      <TextField
        id='bl-han-cuoi'
        label={t('edu.baoLuu.deadline')}
        type='date'
        value={deadline}
        required
        onChange={setDeadline}
      />
      <SelectField
        id='bl-ly-do'
        label={t('edu.lyDoNghi.label')}
        value={reason}
        required
        onChange={setReason}
        options={LY_DO_NGHI.map((key) => ({
          value: key,
          label: t(`edu.lyDoNghi.${key}`),
        }))}
      />
      {deadline !== '' && start !== '' ? (
        <PreviewBlock
          studentId={props.studentId}
          start={start}
          deadline={deadline}
        />
      ) : null}
    </FormDialog>
  );
}

function ResumeDialog(props: {
  readonly freeze: Freeze;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [newClass, setNewClass] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.baoLuu.resumeTitle', { id: props.freeze.hocVienId })}
      description={t('edu.baoLuu.resumeHint')}
      submitLabel={t('edu.baoLuu.resume')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/baoLuu/hocLai', {
          id: props.freeze.id,
          ...(newClass !== '' ? { lopMoiId: Number(newClass) } : {}),
        });
        props.onSaved();
      }}
    >
      <TextField
        id='bl-lop-moi'
        label={t('edu.baoLuu.newClass')}
        type='number'
        value={newClass}
        onChange={setNewClass}
      />
    </FormDialog>
  );
}
