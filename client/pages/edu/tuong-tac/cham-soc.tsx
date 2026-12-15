import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { HeartHandshake } from 'lucide-react';
import { useState, type ReactElement } from 'react';

import { FeedbackForm } from '#components/feedback-form';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import { Textarea } from '#components/ui/textarea';

import {
  TUONG_TAC_KENH,
  TUONG_TAC_KET_QUA,
  TUONG_TAC_LOAI,
  TUONG_TAC_NOI_DUNG_MAX,
  Y_DINH_TAI_TUC,
} from '../../../../shared/edu-tuong-tac.js';
import { LY_DO_NGHI } from '../../../../shared/edu-ly-do-nghi.js';
import { LY_DO_KHONG_CHOT } from '../../../../shared/edu-hoc-thu.js';
import { SelectField, TextField } from '../form-parts.js';
import { post, text, todayVn, useErrorMessage, useRequest } from '../kit.js';

/**
 * The person a care log is about: a prospect or a parent (never both). A parent may come with the child it is about, so
 * the log does not close the work of a brother or sister (V-10).
 */
export type CareSubject =
  | { readonly lienHeId: number }
  | { readonly phuHuynhId: number; readonly hocVienId?: number };

interface Page {
  readonly rows: readonly Record<string, unknown>[];
  readonly total: number;
}

const PAGE_SIZE = 10;

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  name,
}: {
  readonly label: string;
  readonly value: T;
  readonly options: readonly { value: T; label: string }[];
  readonly onChange: (value: T) => void;
  readonly name: string;
}): ReactElement {
  return (
    <div className='flex flex-col gap-1.5'>
      <span className='text-sm font-medium'>{label}</span>
      <div
        className='flex flex-wrap gap-1.5'
        role='radiogroup'
        aria-label={label}
      >
        {options.map((option) => (
          <Button
            key={option.value}
            type='button'
            size='sm'
            role='radio'
            aria-checked={option.value === value}
            data-testid={`${name}-${option.value}`}
            variant={option.value === value ? 'default' : 'outline'}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </div>
    </div>
  );
}

/** Who talked to the family, when, how and what came of it, newest first. */
export function CareTimeline({
  subject,
  version,
}: {
  readonly subject: CareSubject;
  readonly version: number;
}): ReactElement {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const { result } = useRequest<Page>('/tuongTac/danhSach', {
    ...subject,
    trang: page,
    limit: PAGE_SIZE,
    version,
  });
  if (result.state === 'loading')
    return (
      <p className='text-sm text-muted-foreground'>{t('edu.common.loading')}</p>
    );
  if (result.state === 'error')
    return (
      <p role='alert' className='text-sm text-destructive'>
        {t('edu.chamSoc.loadError')}
      </p>
    );
  const { rows, total } = result.data;
  if (rows.length === 0)
    return (
      <p className='text-sm text-muted-foreground'>{t('edu.chamSoc.empty')}</p>
    );
  return (
    <div className='flex flex-col gap-2'>
      <ul className='flex flex-col gap-2' data-testid='cham-soc-timeline'>
        {rows.map((row) => (
          // ui-component-exception: Care log timeline: chronological events of one contact inside a dialog, not a record table
          <li
            key={text(row.id)}
            className='rounded-md border bg-card p-2.5 text-sm'
          >
            <div className='flex flex-wrap items-center gap-1.5'>
              <span className='font-medium'>
                {text(row.ngay)}
                {text(row.gio) ? ` ${text(row.gio)}` : ''}
              </span>
              <StatusBadge>
                {t(`edu.chamSoc.kenh.${text(row.kenh)}`)}
              </StatusBadge>
              <StatusBadge tone='info'>
                {t(`edu.chamSoc.ketQua.${text(row.ketQua)}`)}
              </StatusBadge>
              {text(row.loai) !== 'cham_soc' ? (
                <StatusBadge>
                  {t(`edu.chamSoc.loai.${text(row.loai)}`)}
                </StatusBadge>
              ) : null}
              {row.diemHaiLong != null ? (
                <StatusBadge>{text(row.diemHaiLong)}/5</StatusBadge>
              ) : null}
            </div>
            {text(row.noiDung) ? (
              <p className='mt-1 whitespace-pre-wrap text-muted-foreground'>
                {text(row.noiDung)}
              </p>
            ) : null}
            {text(row.henLai) ? (
              <p className='mt-1 text-xs text-(--status-warning)'>
                {t('edu.chamSoc.henLai')}: {text(row.henLai)}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      {total > page * PAGE_SIZE ? (
        <Button
          type='button'
          variant='ghost'
          size='sm'
          onClick={() => setPage(page + 1)}
        >
          {t('edu.chamSoc.more')}
        </Button>
      ) : null}
    </div>
  );
}

/**
 * The quick log: the channel and the outcome are one tap each, the rest is optional. The branch is asked only when the
 * server says a parent has students in several branches.
 */
export function QuickLog({
  subject,
  hasSiblingWork,
  renewal,
  onRecorded,
}: {
  readonly subject: CareSubject;
  /** A brother or sister has care work too: the talk may be recorded for the whole family. */
  readonly hasSiblingWork?: boolean;
  /** The student is running out: ask what the family says about going on (V-12). */
  readonly renewal?: boolean;
  readonly onRecorded: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const [kenh, setKenh] = useState<(typeof TUONG_TAC_KENH)[number]>('goi');
  const [ketQua, setKetQua] =
    useState<(typeof TUONG_TAC_KET_QUA)[number]>('lien_lac_duoc');
  const [loai, setLoai] = useState<(typeof TUONG_TAC_LOAI)[number]>('cham_soc');
  const [diem, setDiem] = useState('');
  const [noiDung, setNoiDung] = useState('');
  const [henLai, setHenLai] = useState('');
  const [family, setFamily] = useState(false);
  const [lyDo, setLyDo] = useState('');
  const [yDinh, setYDinh] = useState('');
  const [lyDoNghi, setLyDoNghi] = useState('');
  const needsDay =
    ketQua === 'hen_lai' || yDinh === 'se_dong' || yDinh === 'can_nhac';
  const refusedByProspect = 'lienHeId' in subject && ketQua === 'tu_choi';
  const [coSoId, setCoSoId] = useState('');
  const [needBranch, setNeedBranch] = useState<
    readonly { value: string; label: string }[] | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await post(api, '/tuongTac/ghi', {
        // For the whole family the log names no child. An intention is about one child, so it always names them.
        ...(family && !yDinh && 'phuHuynhId' in subject
          ? { phuHuynhId: subject.phuHuynhId }
          : subject),
        ...(yDinh ? { yDinh } : {}),
        ...(yDinh === 'khong_hoc_tiep' && lyDoNghi ? { lyDoNghi } : {}),
        ...(refusedByProspect && lyDo ? { lyDoKhongChot: lyDo } : {}),
        kenh,
        ketQua,
        loai,
        ...(loai === 'khao_sat' && diem ? { diemHaiLong: Number(diem) } : {}),
        ...(noiDung.trim() ? { noiDung: noiDung.trim() } : {}),
        ...(henLai ? { henLai } : {}),
        ...(coSoId ? { coSoId: Number(coSoId) } : {}),
      });
      setNoiDung('');
      setHenLai('');
      setDiem('');
      setFamily(false);
      setYDinh('');
      setLyDoNghi('');
      onRecorded();
    } catch (cause) {
      const reason = (cause as { reason?: string }).reason;
      if (reason === 'EDU_INTERACTION_BRANCH_REQUIRED')
        setNeedBranch(await readBranches(api, subject).catch(() => []));
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <FeedbackForm
      className='flex flex-col gap-3 rounded-md border bg-muted/30 p-3'
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <Choice
        name='kenh'
        label={t('edu.chamSoc.field.kenh')}
        value={kenh}
        onChange={setKenh}
        options={TUONG_TAC_KENH.map((value) => ({
          value,
          label: t(`edu.chamSoc.kenh.${value}`),
        }))}
      />
      <Choice
        name='ket-qua'
        label={t('edu.chamSoc.field.ketQua')}
        value={ketQua}
        onChange={setKetQua}
        options={TUONG_TAC_KET_QUA.map((value) => ({
          value,
          label: t(`edu.chamSoc.ketQua.${value}`),
        }))}
      />
      {refusedByProspect ? (
        <SelectField
          id='cs-ly-do-khong-chot'
          label={t('edu.chamSoc.lostReason')}
          value={lyDo}
          required
          allowEmpty
          onChange={setLyDo}
          options={LY_DO_KHONG_CHOT.map((value) => ({
            value,
            label: t(`edu.hocThu.lyDo.${value}`),
          }))}
        />
      ) : null}
      {renewal ? (
        <SelectField
          id='cs-y-dinh'
          label={t('edu.chamSoc.yDinh')}
          value={yDinh}
          allowEmpty
          onChange={setYDinh}
          options={Y_DINH_TAI_TUC.map((value) => ({
            value,
            label: t(`edu.chamSoc.yDinhOption.${value}`),
          }))}
        />
      ) : null}
      {yDinh === 'khong_hoc_tiep' ? (
        <SelectField
          id='cs-ly-do-nghi'
          label={t('edu.chamSoc.lyDoNghi')}
          value={lyDoNghi}
          required
          allowEmpty
          onChange={setLyDoNghi}
          options={LY_DO_NGHI.map((value) => ({
            value,
            label: t(`edu.lyDoNghi.${value}`),
          }))}
        />
      ) : null}
      <SelectField
        id='cs-loai'
        label={t('edu.chamSoc.field.loai')}
        value={loai}
        onChange={(value) => setLoai(value as typeof loai)}
        options={TUONG_TAC_LOAI.map((value) => ({
          value,
          label: t(`edu.chamSoc.loai.${value}`),
        }))}
      />
      {loai === 'khao_sat' ? (
        <SelectField
          id='cs-diem'
          label={t('edu.chamSoc.diem')}
          value={diem}
          allowEmpty
          onChange={setDiem}
          options={[1, 2, 3, 4, 5].map((n) => ({
            value: String(n),
            label: String(n),
          }))}
        />
      ) : null}
      {needBranch ? (
        <SelectField
          id='cs-co-so'
          label={t('edu.chamSoc.branch')}
          value={coSoId}
          required
          onChange={setCoSoId}
          options={needBranch}
        />
      ) : null}
      <div className='flex flex-col gap-1.5'>
        <label htmlFor='cs-noi-dung' className='text-sm font-medium'>
          {t('edu.chamSoc.noiDung')}
        </label>
        <Textarea
          id='cs-noi-dung'
          value={noiDung}
          maxLength={TUONG_TAC_NOI_DUNG_MAX}
          rows={2}
          onChange={(event) => setNoiDung(event.target.value)}
        />
      </div>
      <TextField
        id='cs-hen-lai'
        label={t(
          yDinh === 'se_dong' ? 'edu.chamSoc.ngayHua' : 'edu.chamSoc.henLai',
        )}
        type='date'
        min={todayVn()}
        required={needsDay}
        value={henLai}
        onChange={setHenLai}
        {...('lienHeId' in subject
          ? { hint: t('edu.chamSoc.henLaiHint') }
          : {})}
      />
      {hasSiblingWork ? (
        <label htmlFor='cs-ca-nha' className='flex items-center gap-2 text-sm'>
          <Checkbox
            id='cs-ca-nha'
            checked={family}
            onCheckedChange={(checked) => setFamily(checked === true)}
          />
          {t('edu.chamSoc.wholeFamily')}
        </label>
      ) : null}
      {error ? (
        <p role='alert' className='text-sm text-destructive'>
          {error}
        </p>
      ) : null}
      <Button type='submit' disabled={busy}>
        {t('edu.chamSoc.save')}
      </Button>
    </FeedbackForm>
  );
}

/** The branches of the students of a parent, for the case the server cannot choose between them. */
async function readBranches(
  api: ReturnType<typeof useApiClient>,
  subject: CareSubject,
): Promise<readonly { value: string; label: string }[]> {
  if (!('phuHuynhId' in subject)) return [];
  const links = await api.request<{ data: { hocVienId: number }[] }>({
    path: 'lienKet/findMany',
    method: 'POST',
    json: { filter: { phuHuynhId: subject.phuHuynhId }, limit: 50 },
  });
  const studentIds = (links.data ?? []).map((link) => link.hocVienId);
  if (studentIds.length === 0) return [];
  const students = await api.request<{ data: { coSoId: number }[] }>({
    path: 'hocVien/findMany',
    method: 'POST',
    json: { filter: { id: { $in: studentIds } }, limit: 50 },
  });
  const branchIds = [
    ...new Set((students.data ?? []).map((student) => student.coSoId)),
  ];
  const branches = await api.request<{
    data: { id: number; ten?: string }[];
  }>({
    path: 'coSo/findMany',
    method: 'POST',
    json: { filter: { id: { $in: branchIds } }, limit: 50 },
  });
  return (branches.data ?? []).map((branch) => ({
    value: String(branch.id),
    label: branch.ten ?? String(branch.id),
  }));
}

/** A button that opens the care history of one prospect or parent, with the quick log for who may record. */
export function CareLogButton({
  subject,
  name,
  hasSiblingWork,
  renewal,
}: {
  readonly subject: CareSubject;
  readonly name: string;
  readonly hasSiblingWork?: boolean;
  readonly renewal?: boolean;
}): ReactElement | null {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const { can: canView } = useCan({
    resource: { type: 'composite', id: 'edu.chamSoc' },
    action: 'view',
  });
  const { can: canRecord } = useCan({
    resource: { type: 'composite', id: 'edu.chamSoc' },
    action: 'record',
  });
  if (!canView) return null;
  return (
    <>
      <Button
        type='button'
        size='sm'
        variant='ghost'
        className='h-6 px-1.5 text-xs'
        onClick={() => setOpen(true)}
      >
        <HeartHandshake className='mr-1 h-3.5 w-3.5' />
        {t('edu.chamSoc.open')}
      </Button>
      {open ? (
        <Dialog
          open
          onOpenChange={(next) => (next ? undefined : setOpen(false))}
        >
          <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-lg'>
            <DialogHeader>
              <DialogTitle>
                {t('edu.chamSoc.title')}: {name}
              </DialogTitle>
              <DialogDescription>
                {t('edu.chamSoc.description')}
              </DialogDescription>
            </DialogHeader>
            {canRecord ? (
              <QuickLog
                subject={subject}
                hasSiblingWork={hasSiblingWork ?? false}
                renewal={renewal ?? false}
                onRecorded={() => setVersion((value) => value + 1)}
              />
            ) : null}
            <CareTimeline subject={subject} version={version} />
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
