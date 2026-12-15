import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useRef, useState, type ReactElement } from 'react';

import { FeedbackForm } from '#components/feedback-form';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#components/ui/collapsible';
import { NativeSelect } from '#components/ui/native-select';
import { Switch } from '#components/ui/switch';
import { Textarea } from '#components/ui/textarea';

import {
  QUICK_TAGS,
  statusChoices,
  presentStatus,
  suggestedStatus,
  useSessionRoster,
  type MarkStatus,
  type RosterStudent,
  type Status,
} from '../diem-danh/roster.js';
import { AddMakeUp } from '../diem-danh/add-make-up.js';
import { balanceBand, formatDayVn } from '../format.js';
import {
  operationKey,
  text,
  post,
  useErrorMessage,
  useRequest,
  type Row,
} from '../kit.js';
import type { CurriculumTree } from '../kien-thuc/types.js';
import { clearDraft, readDraft, writeDraft, type Draft } from './draft.js';
import { Praise } from './khen.js';

export interface TodaySession {
  readonly id: number;
  readonly lopId: number;
  readonly lop: string;
  readonly levelKey: string;
  readonly gioBatDau: string;
  readonly gioKetThuc: string;
  readonly vaiTro: string;
  readonly trangThai: string;
  readonly siSo: number;
  /** Whether this person may choose the skills taught (a substitute may not). */
  readonly chonKyNang: boolean;
}

const CONTENT_FIELDS = [
  'keHoachDay',
  'kienThucMoi',
  'giaoBtvn',
  'keHoachBuoiSau',
] as const;
type ContentField = (typeof CONTENT_FIELDS)[number];

interface Content {
  readonly noiDung: Partial<Record<ContentField, string>>;
  readonly yThuc: readonly { hocVienId: number; diem: number }[];
}

interface Suggestion {
  readonly buoiTruoc: { readonly ngay: string } | null;
  readonly keHoachDay: string;
  readonly nhanXet: readonly {
    hocVienId: number;
    ngay: string;
    nhanXet: string;
  }[];
}

interface Saved {
  readonly hocVienId: number;
  readonly soBuoiConLai: number;
}

interface FormProps {
  /** Whose draft this is; empty while unknown, and then nothing is kept in the browser. */
  readonly userId: string;
  readonly session: TodaySession;
  readonly today: string;
  readonly canRecord: boolean;
  readonly onSaved: () => void;
}

/**
 * The register of one session. Nothing can be saved before the saved marks and the content have been read: saving a
 * screen that never loaded them would write "present" and empty remarks over what is there.
 */
export function SessionRegister(props: FormProps): ReactElement {
  const { t } = useTranslation();
  const roster = useSessionRoster(props.session.id);
  const content = useRequest<Content>('/buoiHoc/noiDung/xem', {
    buoiHocId: props.session.id,
  });

  if (roster.result.state === 'error' || content.result.state === 'error')
    return (
      <div role='alert' className='flex flex-col items-start gap-3'>
        <p className='text-sm text-destructive'>{t('edu.common.loadError')}</p>
        <Button
          variant='outline'
          onClick={() => {
            roster.reload();
            content.reload();
          }}
        >
          {t('edu.common.retry')}
        </Button>
      </div>
    );
  if (roster.result.state !== 'ready' || content.result.state !== 'ready')
    return (
      <p role='status' className='text-sm text-muted-foreground'>
        {t('edu.common.loading')}
      </p>
    );

  return (
    <RegisterForm
      {...props}
      students={roster.result.value.hocVien}
      marks={roster.result.value.diemDanh}
      noMakeup={roster.result.value.vangKhongBu === true}
      content={content.result.data}
      onRosterChanged={roster.reload}
    />
  );
}

function RegisterForm({
  userId,
  session,
  today,
  canRecord,
  onSaved,
  students,
  marks,
  noMakeup,
  content,
  onRosterChanged,
}: FormProps & {
  readonly students: readonly RosterStudent[];
  readonly marks: readonly Row[];
  readonly noMakeup: boolean;
  readonly content: Content;
  readonly onRosterChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const [restored, setRestored] = useState(
    () => Object.keys(readDraft(userId, session.id, today)).length > 0,
  );
  // Only what the person changed; everything else shows what the server holds.
  const [changes, setChanges] = useState<Draft>(() =>
    canRecord ? readDraft(userId, session.id, today) : {},
  );
  const [comments, setComments] = useState<Record<number, string>>({});
  const [scores, setScores] = useState<Record<number, string>>({});
  const [edited, setEdited] = useState<Partial<Record<ContentField, string>>>(
    {},
  );
  const [skills, setSkills] = useState<readonly number[]>();
  const [suggestion, setSuggestion] = useState<Suggestion>();
  const [balances, setBalances] = useState<Record<number, number>>({});
  const [state, setState] = useState<'idle' | 'busy' | 'saved'>('idle');
  const [error, setError] = useState<string>();
  // One key per request body: sending the same save again after a lost answer replays it.
  const pending = useRef<{ body: string; key: string }>(undefined);

  const serverMark = (id: number): Row | undefined =>
    marks.find((row) => Number(row.hocVienId) === id);
  // A trial child is "trial": "present" would take a lesson off a family that has not paid for any.
  const presentOf = (id: number): Status =>
    presentStatus(students.find((student) => student.id === id));
  // The line of a student on hold is shown and left alone.
  const editable = students.filter((student) => !student.chiDoc);
  // "Present" comes filled in only while nothing of this register is saved. Once it is, a child without a line (one
  // who joined the class later) stays unmarked: saving again must not take a lesson off him.
  const prefill = marks.length === 0;
  const markOf = (
    id: number,
  ): { trangThai: MarkStatus; daLamBtvn: boolean } => {
    const changed = changes[id];
    if (changed) return changed;
    const saved = serverMark(id);
    return saved
      ? {
          trangThai: text(saved.trangThai) as Status,
          daLamBtvn: saved.daLamBtvn === true,
        }
      : {
          // Only while nothing of the register is saved.
          trangThai: prefill
            ? suggestedStatus(
                students.find((student) => student.id === id),
                true,
              )
            : '',
          daLamBtvn: false,
        };
  };
  const commentOf = (id: number): string =>
    comments[id] ?? text(serverMark(id)?.nhanXet);
  const scoreOf = (id: number): string => {
    const saved = content.yThuc.find((row) => row.hocVienId === id);
    return scores[id] ?? (saved ? String(saved.diem) : '');
  };
  const fieldOf = (field: ContentField): string =>
    edited[field] ?? content.noiDung[field] ?? '';

  const touched = (): void => {
    setState('idle');
    setError(undefined);
  };
  const mark = (
    patches: Record<
      number,
      Partial<{ trangThai: MarkStatus; daLamBtvn: boolean }>
    >,
  ): void => {
    touched();
    const next = { ...changes };
    for (const [key, patch] of Object.entries(patches)) {
      const id = Number(key);
      next[id] = { ...markOf(id), ...patch };
    }
    setChanges(next);
    writeDraft(userId, session.id, today, next);
  };
  // Only the children nobody has marked: an absence already chosen is never written over.
  const markTheRest = (): void =>
    mark(
      Object.fromEntries(
        editable
          .filter(
            (student) =>
              !markOf(student.id).trangThai && student.baoNghi !== 'muon',
          )
          .map((student) => [
            student.id,
            {
              trangThai:
                suggestedStatus(student, false) || presentOf(student.id),
            },
          ]),
      ),
    );
  // Adding a student says they are here: their line comes filled in, and can be changed before saving.
  const added = (id: number): void => {
    mark({ [id]: { trangThai: 'hoc_bu' } });
    onRosterChanged();
  };
  const removeMakeUp = async (id: number): Promise<void> => {
    setError(undefined);
    try {
      await post(api, '/buoiHoc/boHocVienBu', {
        buoiHocId: session.id,
        hocVienId: id,
      });
      const next = { ...changes };
      delete next[id];
      setChanges(next);
      writeDraft(userId, session.id, today, next);
      onRosterChanged();
    } catch (cause) {
      setError(message(cause));
    }
  };
  const discardDraft = (): void => {
    clearDraft(userId, session.id);
    setChanges({});
    setRestored(false);
  };

  const quickDraft = async (): Promise<void> => {
    setError(undefined);
    try {
      const response = await api.request<{ data: Suggestion }>({
        path: '/buoiHoc/soanGhi',
        method: 'POST',
        json: { buoiHocId: session.id },
      });
      setSuggestion(response.data);
      // The plan of the previous lesson fills an empty box only; nothing typed is replaced.
      if (response.data.keHoachDay && !fieldOf('keHoachDay'))
        setEdited((current) => ({
          ...current,
          keHoachDay: response.data.keHoachDay,
        }));
    } catch (cause) {
      setError(message(cause));
    }
  };

  const save = async (): Promise<void> => {
    if (state === 'busy') return;
    setError(undefined);
    const marked = editable.filter((student) => markOf(student.id).trangThai);
    const ids = new Set(marked.map((student) => student.id));
    // A remark or a score of an unmarked child would be dropped without a word.
    const orphan = editable.some(
      (student) =>
        !ids.has(student.id) &&
        ((comments[student.id] ?? '').trim() !== '' ||
          (scores[student.id] ?? '') !== ''),
    );
    // A late notice decides nothing: the coach says what happened.
    const late = editable.some(
      (student) => student.baoNghi === 'muon' && !ids.has(student.id),
    );
    if (late) {
      setError(t('edu.diemDanh.lateNeedsMark'));
      return;
    }
    if (orphan || marked.length === 0) {
      setError(
        t(orphan ? 'edu.diemDanh.unmarkedNote' : 'edu.diemDanh.nothingMarked'),
      );
      return;
    }
    setState('busy');
    const yThuc = Object.entries(scores)
      .filter(([id]) => ids.has(Number(id)))
      .map(([id, raw]) => ({
        hocVienId: Number(id),
        diem: raw === '' ? null : Number(raw),
      }));
    const json = {
      buoiHocId: session.id,
      danhSach: marked.map((student) => ({
        hocVienId: student.id,
        ...markOf(student.id),
        nhanXet: commentOf(student.id).trim() || null,
      })),
      ...(Object.keys(edited).length > 0 ? { noiDung: edited } : {}),
      ...(yThuc.length > 0 ? { yThuc } : {}),
      ...(skills ? { kyNang: [{ nhomId: null, kyNangIds: skills }] } : {}),
    };
    const body = JSON.stringify(json);
    if (pending.current?.body !== body)
      pending.current = { body, key: operationKey() };
    try {
      const response = await api.request<{ data: { danhSach: Saved[] } }>({
        path: '/buoiHoc/luuTron',
        method: 'POST',
        headers: { 'Idempotency-Key': pending.current.key },
        json,
      });
      pending.current = undefined;
      clearDraft(userId, session.id);
      setRestored(false);
      setBalances(
        Object.fromEntries(
          response.data.danhSach.map((row) => [
            row.hocVienId,
            row.soBuoiConLai,
          ]),
        ),
      );
      setState('saved');
      onSaved();
    } catch (cause) {
      setError(message(cause));
      setState('idle');
    }
  };

  if (students.length === 0)
    return (
      <div className='flex flex-col gap-3'>
        <p className='text-sm text-muted-foreground'>
          {t('edu.diemDanh.noStudents')}
        </p>
        {canRecord ? (
          <AddMakeUp buoiHocId={session.id} onAdded={added} />
        ) : null}
      </div>
    );
  const markedCount = students.filter(
    (student) => markOf(student.id).trangThai,
  ).length;
  const present = students.filter((student) => {
    const status = markOf(student.id).trangThai;
    return status !== '' && !status.startsWith('vang');
  }).length;

  return (
    <section
      aria-label={t('edu.homNayCuaToi.register', { name: session.lop })}
      className='flex flex-col gap-3'
    >
      {restored ? (
        <div
          role='status'
          className='flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted p-3 text-sm'
        >
          <span>{t('edu.homNayCuaToi.draftRestored')}</span>
          <Button variant='outline' size='sm' onClick={discardDraft}>
            {t('edu.homNayCuaToi.draftDiscard')}
          </Button>
        </div>
      ) : null}

      {canRecord ? (
        <div className='grid grid-cols-2 gap-2'>
          <Button
            variant='outline'
            className='min-h-[44px]'
            onClick={markTheRest}
          >
            {t('edu.diemDanh.take.allPresent')}
          </Button>
          <Button
            variant='outline'
            className='min-h-[44px]'
            onClick={() => void quickDraft()}
          >
            {t('edu.homNayCuaToi.quickDraft')}
          </Button>
        </div>
      ) : null}
      {suggestion &&
      !suggestion.keHoachDay &&
      suggestion.nhanXet.length === 0 ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.homNayCuaToi.noSuggestion')}
        </p>
      ) : null}

      <ul className='flex flex-col gap-2'>
        {students.map((student) => (
          <StudentCard
            key={student.id}
            name={text(student.hoTen)}
            isTrial={student.hocThu === true}
            noMakeup={noMakeup}
            isMakeUp={student.hocBu === true}
            isFrozen={student.chiDoc === true}
            notice={student.baoNghi}
            onRemove={
              canRecord && student.hocBu && !serverMark(student.id)
                ? () => void removeMakeUp(student.id)
                : undefined
            }
            balance={balances[student.id] ?? student.soBuoiConLai}
            mark={markOf(student.id)}
            comment={commentOf(student.id)}
            score={scoreOf(student.id)}
            previous={suggestion?.nhanXet.find(
              (row) => row.hocVienId === student.id,
            )}
            disabled={!canRecord || student.chiDoc === true}
            onMark={(patch) => mark({ [student.id]: patch })}
            onComment={(value) => {
              touched();
              setComments((current) => ({ ...current, [student.id]: value }));
            }}
            onScore={(value) => {
              touched();
              setScores((current) => ({ ...current, [student.id]: value }));
            }}
          />
        ))}
      </ul>

      {canRecord ? <AddMakeUp buoiHocId={session.id} onAdded={added} /> : null}
      {canRecord ? <Praise buoiHocId={session.id} students={students} /> : null}

      {/* `contents`: the form adds no box, so the save bar below still sticks to the page's scroll. */}
      <FeedbackForm
        className='contents'
        submitting={state === 'busy'}
        onSubmit={() => {
          void save();
        }}
      >
        <Collapsible className='rounded-xl border bg-card p-3'>
          <CollapsibleTrigger className='flex min-h-8 w-full cursor-pointer items-center text-left text-sm font-semibold'>
            {t('edu.diemDanh.content.title')}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className='mt-2 flex flex-col gap-3'>
              {CONTENT_FIELDS.map((field) => (
                <label key={field} className='flex flex-col gap-1 text-sm'>
                  {t(`edu.diemDanh.content.${field}`)}
                  <Textarea
                    value={fieldOf(field)}
                    maxLength={2000}
                    rows={3}
                    disabled={!canRecord}
                    onChange={(event) => {
                      touched();
                      setEdited((current) => ({
                        ...current,
                        [field]: event.target.value,
                      }));
                    }}
                  />
                </label>
              ))}
              {session.chonKyNang && session.levelKey ? (
                <Skills
                  buoiHocId={session.id}
                  levelKey={session.levelKey}
                  value={skills}
                  disabled={!canRecord}
                  onChange={(next) => {
                    touched();
                    setSkills(next);
                  }}
                />
              ) : null}
            </div>
          </CollapsibleContent>
        </Collapsible>

        {canRecord ? (
          <div
            className='sticky bottom-0 z-10 -mx-4 flex flex-col gap-2 border-t bg-background px-4 py-3 sm:mx-0 sm:px-0'
            style={{
              paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
            }}
          >
            {error ? (
              <p role='alert' className='text-sm text-destructive'>
                {error}
              </p>
            ) : null}
            <p className='text-xs text-muted-foreground'>
              {t('edu.diemDanh.markedCount', {
                marked: markedCount,
                total: students.length,
              })}
            </p>
            <div className='flex items-center justify-between gap-3'>
              <p role='status' className='text-sm text-muted-foreground'>
                {state === 'saved'
                  ? t('edu.homNayCuaToi.saved')
                  : t('edu.homNayCuaToi.presentCount', {
                      present,
                      total: students.length,
                    })}
              </p>
              <Button
                type='submit'
                className='min-h-[48px] px-8 text-base font-semibold'
                disabled={state === 'busy'}
              >
                {state === 'busy'
                  ? t('edu.common.saving')
                  : t('edu.homNayCuaToi.save')}
              </Button>
            </div>
          </div>
        ) : null}
      </FeedbackForm>
    </section>
  );
}

function StudentCard(props: {
  readonly name: string;
  readonly isTrial: boolean;
  /** Whether "excused, no make-up" is offered for this lesson. */
  readonly noMakeup: boolean;
  readonly isMakeUp: boolean;
  readonly isFrozen: boolean;
  readonly notice?: 'dung_han' | 'muon' | null;
  /** Only for a make-up student with no saved mark. */
  readonly onRemove?: () => void;
  /** `null` when this person may not see it. */
  readonly balance: number | null;
  readonly mark: {
    readonly trangThai: MarkStatus;
    readonly daLamBtvn: boolean;
  };
  readonly comment: string;
  readonly score: string;
  readonly previous?: { readonly ngay: string; readonly nhanXet: string };
  readonly disabled: boolean;
  readonly onMark: (
    patch: Partial<{ trangThai: Status; daLamBtvn: boolean }>,
  ) => void;
  readonly onComment: (value: string) => void;
  readonly onScore: (value: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const balance = props.balance ?? 0;
  const band =
    props.isTrial || props.balance === null
      ? 'binh_thuong'
      : balanceBand(balance);
  return (
    <li
      aria-label={props.name}
      className='flex flex-col gap-2 rounded-xl border bg-card p-3'
    >
      <div className='flex items-start justify-between gap-2'>
        <span className='min-w-0 font-semibold break-words'>{props.name}</span>
        {props.mark.trangThai ? null : (
          <StatusBadge tone='warning'>{t('edu.diemDanh.unmarked')}</StatusBadge>
        )}
        {props.notice ? (
          <StatusBadge tone={props.notice === 'muon' ? 'warning' : 'info'}>
            {t(`edu.diemDanh.notice.${props.notice}`)}
          </StatusBadge>
        ) : null}
        {props.isFrozen ? (
          <StatusBadge tone='info'>{t('edu.diemDanh.frozenLine')}</StatusBadge>
        ) : null}
        {props.isMakeUp ? (
          <StatusBadge tone='info'>{t('edu.diemDanh.makeUp.tag')}</StatusBadge>
        ) : null}
        {props.isTrial ? (
          <StatusBadge tone='info'>{t('edu.hocThu.tag')}</StatusBadge>
        ) : band === 'vuot_goi' ? (
          <StatusBadge className='bg-destructive/10 text-destructive dark:bg-destructive/20'>
            {t('edu.diemDanh.take.balanceOwe', {
              count: Math.abs(balance),
            })}
          </StatusBadge>
        ) : band === 'sap_het' ? (
          <StatusBadge tone='warning'>
            {t('edu.diemDanh.take.balanceLeft', { count: balance })}
          </StatusBadge>
        ) : null}
      </div>

      {props.onRemove ? (
        <Button
          variant='ghost'
          size='sm'
          className='min-h-[44px] self-start'
          onClick={props.onRemove}
        >
          {t('edu.diemDanh.makeUp.remove')}
        </Button>
      ) : null}

      <div
        role='group'
        aria-label={t('edu.diemDanh.status')}
        className='grid grid-cols-3 gap-1.5'
      >
        {statusChoices(props.isTrial, props.noMakeup, props.mark.trangThai).map(
          (status) => {
            const chosen = props.mark.trangThai === status;
            return (
              <Button
                key={status}
                variant={chosen ? 'default' : 'outline'}
                aria-pressed={chosen}
                disabled={props.disabled}
                className='h-auto min-h-[44px] min-w-0 px-1 text-xs leading-tight whitespace-normal'
                onClick={() => props.onMark({ trangThai: status })}
              >
                {t(`edu.diemDanh.s.${status}`)}
              </Button>
            );
          },
        )}
      </div>

      <div className='flex flex-wrap items-center justify-between gap-2'>
        <label className='flex min-h-[44px] items-center gap-2 text-sm'>
          <Switch
            checked={props.mark.daLamBtvn}
            disabled={props.disabled || !props.mark.trangThai}
            onCheckedChange={(checked) =>
              props.onMark({ daLamBtvn: checked === true })
            }
          />
          {t('edu.diemDanh.homework')}
        </label>
        <label className='flex items-center gap-2 text-sm'>
          {t('edu.diemDanh.awareness')}
          <NativeSelect
            aria-label={t('edu.diemDanh.awareness')}
            className='w-16 [&_select]:h-[44px] [&_select]:px-2 [&_select]:text-base'
            value={props.score}
            disabled={props.disabled}
            onChange={(event) => props.onScore(event.target.value)}
          >
            <option value=''>-</option>
            {Array.from({ length: 11 }, (_, score) => (
              <option key={score} value={String(score)}>
                {score}
              </option>
            ))}
          </NativeSelect>
        </label>
      </div>

      {props.previous ? (
        <p className='text-xs break-words text-muted-foreground'>
          {t('edu.homNayCuaToi.previousComment', {
            date: formatDayVn(props.previous.ngay),
            comment: props.previous.nhanXet,
          })}
        </p>
      ) : null}

      <Button
        variant='ghost'
        aria-expanded={open}
        className='h-auto min-h-[44px] justify-start px-1 text-left whitespace-normal'
        onClick={() => setOpen((value) => !value)}
      >
        {props.comment || t('edu.homNayCuaToi.addComment')}
      </Button>
      {open ? (
        <div className='flex flex-col gap-2'>
          {props.disabled ? null : (
            <div className='flex flex-wrap gap-1.5'>
              {QUICK_TAGS.map((n) => {
                const tag = t(`edu.diemDanh.take.tag.${n}`);
                return (
                  <Button
                    key={n}
                    variant='secondary'
                    size='sm'
                    className='h-auto min-h-9 text-xs whitespace-normal'
                    onClick={() => {
                      const current = props.comment.trim();
                      props.onComment(
                        (current ? `${current}. ${tag}` : tag).slice(0, 500),
                      );
                    }}
                  >
                    +{tag}
                  </Button>
                );
              })}
            </div>
          )}
          <Textarea
            aria-label={t('edu.diemDanh.comment')}
            value={props.comment}
            maxLength={500}
            rows={2}
            disabled={props.disabled}
            onChange={(event) => props.onComment(event.target.value)}
          />
        </div>
      ) : null}
    </li>
  );
}

/** The skills taught to the whole class in this session; skills for one group are chosen on the attendance page. */
function Skills(props: {
  readonly buoiHocId: number;
  readonly levelKey: string;
  readonly value: readonly number[] | undefined;
  readonly disabled: boolean;
  readonly onChange: (next: readonly number[]) => void;
}): ReactElement | null {
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.kienThuc' },
    action: 'record',
  });
  return can ? <SkillList {...props} /> : null;
}

function SkillList(props: {
  readonly buoiHocId: number;
  readonly levelKey: string;
  readonly value: readonly number[] | undefined;
  readonly disabled: boolean;
  readonly onChange: (next: readonly number[]) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const taught = useRequest<{
    danhSach: { kyNangId: number; nhomId: number | null }[];
  }>('/buoiHoc/kyNang/xem', { buoiHocId: props.buoiHocId });
  const tree = useRequest<CurriculumTree>('/chuongTrinh/cay', {
    levelKey: props.levelKey,
  });
  if (taught.result.state !== 'ready' || tree.result.state !== 'ready')
    return null;
  const topics = new Set(
    tree.result.data.chuDe
      .filter((topic) => topic.trangThai === 'hoat_dong')
      .map((topic) => topic.id),
  );
  const skills = tree.result.data.kyNang.filter(
    (skill) => skill.trangThai === 'hoat_dong' && topics.has(skill.chuDeId),
  );
  if (skills.length === 0) return null;
  // Only skills that are on screen are sent back: one hidden since it was chosen would make the server refuse the save.
  const shown = new Set(skills.map((skill) => skill.id));
  const chosen = new Set(
    (
      props.value ??
      taught.result.data.danhSach
        .filter((row) => row.nhomId === null)
        .map((row) => row.kyNangId)
    ).filter((id) => shown.has(id)),
  );
  return (
    <fieldset className='flex flex-col gap-1'>
      <legend className='text-sm font-semibold'>
        {t('edu.kt.session.title')}
      </legend>
      {skills.map((skill) => (
        <label key={skill.id} className='flex min-h-[44px] items-center gap-3'>
          <Checkbox
            checked={chosen.has(skill.id)}
            disabled={props.disabled}
            onCheckedChange={(checked) => {
              const next = new Set(chosen);
              if (checked === true) next.add(skill.id);
              else next.delete(skill.id);
              props.onChange([...next]);
            }}
          />
          <span className='text-sm'>
            {skill.ma} · {skill.ten}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
