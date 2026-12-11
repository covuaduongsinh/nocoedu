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
import { ClassFullWarning } from './si-so-canh-bao.js';
import { useClassSizes } from './si-so.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { post, text, todayVn, useRequest, useRows } from './kit.js';

interface Freeze {
  readonly id: number;
  readonly hocVienId: number;
  readonly coSoId: number;
  readonly lopCuId: number | null;
  readonly ngayBatDau: string;
  readonly hanCuoi: string;
  readonly soBuoiDongBang: number;
  readonly soBuoiMat: number | null;
  readonly trangThai: string;
  readonly quaHan: boolean;
  readonly ngayHenQuayLai?: string | null;
  /** The day the family was told the freeze is ending, for a running one. */
  readonly daBaoNgay?: string | null;
  /** Past the deadline but the student has come back: it can be closed with nothing lost. */
  readonly coTheDong?: boolean;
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
  const [returning, setReturning] = useState<Freeze>();
  const [closing, setClosing] = useState<Freeze>();
  const [stopping, setStopping] = useState(false);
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
                      data?: {
                        soBaoLuu: number;
                        soBuoiMat: number;
                        boQua?: number[];
                      };
                    }
                  ).data;
                  const skipped = done?.boQua?.length ?? 0;
                  setNote(
                    [
                      t('edu.baoLuu.expired', {
                        count: done?.soBaoLuu ?? 0,
                        sessions: done?.soBuoiMat ?? 0,
                      }),
                      skipped > 0
                        ? t('edu.baoLuu.skipped', { count: skipped })
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' '),
                  );
                  changed();
                });
              }}
            >
              {t('edu.baoLuu.expire')}
            </Button>
            <Button
              variant='outline'
              disabled={props.studentId === ''}
              onClick={() => setStopping(true)}
            >
              {t('edu.nghiHan.open')}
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
              <TableHead>{t('edu.baoLuu.toldHeader')}</TableHead>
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
                <TableCell>
                  {row.trangThai !== 'dang_bao_luu' ? (
                    ''
                  ) : (
                    <div className='flex flex-col'>
                      <span>
                        {row.daBaoNgay
                          ? t('edu.baoLuu.told', { day: row.daBaoNgay })
                          : t('edu.baoLuu.notTold')}
                      </span>
                      {row.ngayHenQuayLai ? (
                        <span className='text-xs text-muted-foreground'>
                          {t('edu.baoLuu.returnOn', {
                            day: row.ngayHenQuayLai,
                          })}
                        </span>
                      ) : null}
                    </div>
                  )}
                </TableCell>
                {canManage ? (
                  <TableCell>
                    {row.trangThai === 'dang_bao_luu' && !row.quaHan ? (
                      <Button size='sm' onClick={() => setResuming(row)}>
                        {t('edu.baoLuu.resume')}
                      </Button>
                    ) : null}
                    {row.trangThai === 'dang_bao_luu' && !row.quaHan ? (
                      <Button
                        size='sm'
                        variant='ghost'
                        onClick={() => setReturning(row)}
                      >
                        {t('edu.baoLuu.returnSet')}
                      </Button>
                    ) : null}
                    {row.coTheDong ? (
                      <Button size='sm' onClick={() => setClosing(row)}>
                        {t('edu.baoLuu.close')}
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
      {stopping ? (
        <StopDialog
          studentId={props.studentId}
          onClose={() => setStopping(false)}
          onSaved={changed}
        />
      ) : null}
      {closing ? (
        <CloseDialog
          freeze={closing}
          onClose={() => setClosing(undefined)}
          onSaved={changed}
        />
      ) : null}
      {returning ? (
        <ReturnDayDialog
          freeze={returning}
          onClose={() => setReturning(undefined)}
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
  const [returnDay, setReturnDay] = useState('');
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
          ...(returnDay ? { ngayHenQuayLai: returnDay } : {}),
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
      <TextField
        id='bl-hen-quay-lai'
        label={t('edu.baoLuu.returnDay')}
        hint={t('edu.baoLuu.returnDayHint')}
        type='date'
        value={returnDay}
        onChange={setReturnDay}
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

function ReturnDayDialog(props: {
  readonly freeze: Freeze;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [day, setDay] = useState(props.freeze.ngayHenQuayLai ?? '');
  return (
    <FormDialog
      open
      title={t('edu.baoLuu.returnSet')}
      description={t('edu.baoLuu.returnDayHint')}
      submitLabel={t('edu.common.save')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/baoLuu/henQuayLai', {
          id: props.freeze.id,
          ngayHenQuayLai: day || null,
        });
        props.onSaved();
      }}
    >
      <TextField
        id='bl-hen-moi'
        label={t('edu.baoLuu.returnDay')}
        type='date'
        min={todayVn()}
        max={props.freeze.hanCuoi}
        value={day}
        onChange={setDay}
      />
    </FormDialog>
  );
}

interface ClosingPreview {
  readonly soBuoiTruBu: number;
  readonly soBuoiConLai: number;
  readonly soBuoiSauKhiTru: number;
}

/** What closing the freeze deducts, from the server: the confirmation waits until it is on screen. */
function useClosingPreview(freezeId: number): {
  readonly ready: boolean;
  readonly block: ReactElement | null;
} {
  const { t } = useTranslation();
  const { result } = useRequest<ClosingPreview>('/baoLuu/xemTruocDong', {
    id: freezeId,
  });
  if (result.state === 'loading') return { ready: false, block: null };
  if (result.state !== 'ready')
    return {
      ready: false,
      block: (
        <p role='alert' className='text-sm text-destructive'>
          {t('edu.errors.generic')}
        </p>
      ),
    };
  const preview = result.data;
  return {
    ready: true,
    block: (
      <p className='rounded-md border p-3 text-sm'>
        {preview.soBuoiTruBu > 0
          ? t('edu.baoLuu.truBu', {
              count: preview.soBuoiTruBu,
              left: preview.soBuoiConLai,
              after: preview.soBuoiSauKhiTru,
            })
          : t('edu.baoLuu.khongTruBu')}
      </p>
    ),
  };
}

/** Closes an overdue freeze of a student who has come back: nothing is lost to the deadline, the status stays. */
function CloseDialog(props: {
  readonly freeze: Freeze;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const closing = useClosingPreview(props.freeze.id);
  return (
    <FormDialog
      open
      submitDisabled={!closing.ready}
      title={t('edu.baoLuu.closeTitle', { id: props.freeze.hocVienId })}
      description={t('edu.baoLuu.closeHint')}
      submitLabel={t('edu.baoLuu.close')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/baoLuu/hocLai', { id: props.freeze.id });
        props.onSaved();
      }}
    >
      {closing.block}
    </FormDialog>
  );
}

function ResumeDialog(props: {
  readonly freeze: Freeze;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const sizes = useClassSizes();
  const api = useApiClient();
  const [newClass, setNewClass] = useState('');
  const classes = useRows('lop').loaded;
  const closing = useClosingPreview(props.freeze.id);
  // The open classes of the branch the freeze belongs to, other than the one the student is already in.
  const options = (classes.state === 'ready' ? classes.rows : []).filter(
    (row) =>
      Number(row.coSoId) === Number(props.freeze.coSoId) &&
      row.trangThai !== 'da_dong' &&
      row.id !== Number(props.freeze.lopCuId),
  );
  return (
    <FormDialog
      open
      submitDisabled={!closing.ready}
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
      <SelectField
        id='bl-lop-moi'
        label={t('edu.baoLuu.newClass')}
        value={newClass}
        allowEmpty
        onChange={setNewClass}
        options={options.map((row) => ({
          value: String(row.id),
          label: sizes.label(row.id, text(row.ten)),
        }))}
      />
      <ClassFullWarning text={sizes.warning(newClass)} />
      {closing.block}
    </FormDialog>
  );
}

interface StopPreview {
  readonly trangThai: string;
  readonly soBuoiConLai: number;
  readonly soBuoiCho: number;
  readonly soBuoiMat: number;
  readonly soBuoiTruBu?: number;
  readonly conNo: number;
  readonly coTheBaoLuu: boolean;
}

/**
 * Stopping for good (L4-2): the preview of what would be lost and the debt that stays, then one of two choices (freeze
 * the sessions, or stop with no refund) and the reason. No money moves either way.
 */
function StopDialog(props: {
  readonly studentId: string;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const { result } = useRequest<StopPreview>('/nghiHan/xemTruoc', {
    hocVienId: Number(props.studentId),
  });
  const preview = result.state === 'ready' ? result.data : undefined;
  const [choice, setChoice] = useState<string>('khong_hoan');
  const [reason, setReason] = useState<string>(LY_DO_NGHI[0]);
  const [deadline, setDeadline] = useState('');
  const canFreeze = preview?.coTheBaoLuu ?? false;
  const freezing = canFreeze && choice === 'bao_luu';
  return (
    <FormDialog
      open
      title={t('edu.nghiHan.title')}
      description={t('edu.nghiHan.hint')}
      submitLabel={t('edu.nghiHan.confirm')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/nghiHan/xacNhan', {
          hocVienId: Number(props.studentId),
          lua: freezing ? 'bao_luu' : 'khong_hoan',
          lyDo: reason,
          ...(freezing ? { hanCuoi: deadline } : {}),
        });
        props.onSaved();
      }}
    >
      {preview ? (
        <div className='flex flex-col gap-1 rounded-md border p-3 text-sm'>
          {preview.soBuoiTruBu ? (
            <p>{t('edu.nghiHan.truBu', { count: preview.soBuoiTruBu })}</p>
          ) : null}
          <p>
            {t('edu.nghiHan.lost', {
              count: preview.soBuoiMat,
              left: preview.soBuoiConLai,
              waiting: preview.soBuoiCho,
            })}
          </p>
          <p>{t('edu.nghiHan.noRefund')}</p>
          {preview.conNo > 0 ? (
            <p>
              {t('edu.nghiHan.debt', { amount: formatMoney(preview.conNo) })}
            </p>
          ) : null}
        </div>
      ) : null}
      {canFreeze ? (
        <SelectField
          id='nh-lua'
          label={t('edu.nghiHan.choice')}
          value={choice}
          required
          onChange={setChoice}
          options={[
            { value: 'khong_hoan', label: t('edu.nghiHan.choices.khong_hoan') },
            { value: 'bao_luu', label: t('edu.nghiHan.choices.bao_luu') },
          ]}
        />
      ) : null}
      {freezing ? (
        <TextField
          id='nh-han-cuoi'
          label={t('edu.baoLuu.deadline')}
          type='date'
          value={deadline}
          required
          onChange={setDeadline}
        />
      ) : null}
      <SelectField
        id='nh-ly-do'
        label={t('edu.lyDoNghi.label')}
        value={reason}
        required
        onChange={setReason}
        options={LY_DO_NGHI.map((key) => ({
          value: key,
          label: t(`edu.lyDoNghi.${key}`),
        }))}
      />
    </FormDialog>
  );
}
