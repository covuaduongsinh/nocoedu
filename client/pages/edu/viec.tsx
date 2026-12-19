import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';
import { Link, useSearchParams } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';
import { Label } from '#components/ui/label';
import { Textarea } from '#components/ui/textarea';

import { VIEC_FILTERS, VIEC_TEXT_MAX } from '../../../shared/edu-viec.js';
import { Field, FormDialog, SelectField, TextField } from './form-parts.js';
import {
  PAGE_SIZE,
  post,
  text,
  todayVn,
  useRequest,
  useRows,
  type Row,
} from './kit.js';
import { Pager } from './list-page.js';
import { useUrlState } from './url-state.js';

type Filter = (typeof VIEC_FILTERS)[number];

export interface Task {
  readonly id: number;
  readonly noiDung: string;
  readonly coSoId: number | null;
  readonly trangThai: 'mo' | 'xong';
  readonly hanXuLy: string | null;
  readonly hocVienId: number | null;
  readonly lopId: number | null;
  /** Set only when the caller may see the contact (the server hides the id otherwise). */
  readonly lienHeId: number | null;
  readonly tenLienHe: string | null;
  readonly ngayTao: string;
  readonly ngayXong: string | null;
  readonly lyDoXong: string | null;
  readonly tenNguoiTao: string | null;
  readonly tenNguoiDuocGiao: string | null;
  readonly tenNguoiXong: string | null;
  readonly hetHan: boolean;
  readonly quaHan: boolean;
  readonly cuaToi: boolean;
}

interface ListAnswer {
  readonly rows: readonly Task[];
  readonly tong: number;
  readonly dem: Readonly<Record<Filter | 'het_han', number>>;
}

interface Assignees {
  readonly giaoChoNguoiKhac: boolean;
  readonly phaiChonCoSo?: boolean;
  readonly nguoi: readonly {
    id: string;
    ten: string;
    laToi: boolean;
    /** The AI assistant account: what is typed for it is read by an AI. */
    laTroLy?: boolean;
  }[];
}

/**
 * The club's to-do list (E-01): tasks typed by hand, given to a person and followed until done. Old tasks leave the
 * default lists by themselves (open for more than 30 days, done more than 14 days ago); "All" shows every task. A task is
 * never deleted: one typed by mistake is marked done with a short reason.
 */
export default function ViecPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [params] = useSearchParams();
  const linkedStudent = Number(params.get('hocVienId') ?? '');
  // `?lienHeId=` lists the tasks of one admissions contact (the "Xem việc" link of its card).
  const contactFilter = Number(params.get('lienHeId') ?? '');
  const url = useUrlState({ loc: 'chua_xong' });
  const loc: Filter = (VIEC_FILTERS as readonly string[]).includes(
    url.values.loc,
  )
    ? (url.values.loc as Filter)
    : 'chua_xong';
  const { result, reload } = useRequest<ListAnswer>('/viec/danhSach', {
    loc,
    trang: url.page,
    limit: PAGE_SIZE,
    ...(contactFilter > 0 ? { lienHeId: contactFilter } : {}),
  });
  const [adding, setAdding] = useState(false);
  const [closing, setClosing] = useState<Task>();
  const data = result.state === 'ready' ? result.data : null;

  return (
    <PageContainer className='mx-auto max-w-4xl'>
      <PageHeader
        title={t('edu.viec.title')}
        description={t('edu.viec.description')}
        actions={
          <Button size='sm' onClick={() => setAdding(true)}>
            {t('edu.viec.add')}
          </Button>
        }
      />
      <div
        role='tablist'
        aria-label={t('edu.viec.title')}
        className='flex flex-wrap gap-2'
      >
        {VIEC_FILTERS.map((key) => (
          <Button
            key={key}
            role='tab'
            aria-selected={loc === key}
            size='sm'
            variant={loc === key ? 'default' : 'outline'}
            onClick={() => url.set({ loc: key })}
          >
            {t(`edu.viec.filter.${key}`)}
            {data ? ` (${data.dem[key]})` : ''}
          </Button>
        ))}
      </div>

      {contactFilter > 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.viec.lienHe.loc')}{' '}
          <Link
            className='text-primary underline-offset-4 hover:underline'
            to='/viec'
          >
            {t('edu.viec.lienHe.boLoc')}
          </Link>
        </p>
      ) : null}

      {result.state === 'loading' ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      ) : result.state === 'error' ? (
        <p role='alert' className='text-sm text-destructive'>
          {t('edu.common.loadError')}
        </p>
      ) : result.data.rows.length === 0 ? (
        <p className='text-sm text-muted-foreground'>{t('edu.viec.empty')}</p>
      ) : (
        <div className='rounded-xl border bg-card'>
          <ul className='divide-y'>
            {result.data.rows.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                onClose={() => setClosing(task)}
                onReopen={async () => {
                  await post(api, '/viec/moLai', { id: task.id });
                  reload();
                }}
              />
            ))}
          </ul>
          <Pager
            page={url.page}
            total={result.data.tong}
            onPage={url.setPage}
          />
        </div>
      )}

      {adding ? (
        <AddTask
          {...(linkedStudent > 0 ? { hocVienId: linkedStudent } : {})}
          onClose={() => setAdding(false)}
          onDone={reload}
        />
      ) : null}
      {closing ? (
        <CloseTask
          task={closing}
          onClose={() => setClosing(undefined)}
          onDone={reload}
        />
      ) : null}
    </PageContainer>
  );
}

function TaskItem(props: {
  readonly task: Task;
  readonly onClose: () => void;
  readonly onReopen: () => Promise<void>;
}): ReactElement {
  const { t } = useTranslation();
  const { task } = props;
  return (
    <li className='flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between'>
      <div className='flex min-w-0 flex-col gap-1.5'>
        <p className='text-sm break-words whitespace-pre-wrap'>
          {task.noiDung}
        </p>
        <div className='flex flex-wrap items-center gap-1.5'>
          {task.trangThai === 'xong' ? (
            <StatusBadge size='sm' tone='success'>
              {t('edu.viec.xong')}
            </StatusBadge>
          ) : null}
          {task.hetHan ? (
            <StatusBadge size='sm' tone='warning'>
              {t('edu.viec.hetHan')}
            </StatusBadge>
          ) : task.quaHan ? (
            <StatusBadge size='sm' tone='warning'>
              {t('edu.viec.quaHan')}
            </StatusBadge>
          ) : null}
          {task.cuaToi ? (
            <StatusBadge size='sm' tone='info'>
              {t('edu.viec.cuaToi')}
            </StatusBadge>
          ) : null}
          {task.hocVienId ? (
            <Link
              className='text-xs text-primary underline-offset-4 hover:underline'
              to={`/hoc-vien/${task.hocVienId}`}
            >
              {t('edu.viec.hocVien', { id: task.hocVienId })}
            </Link>
          ) : null}
          {task.lienHeId && task.tenLienHe ? (
            <Link
              className='text-xs text-primary underline-offset-4 hover:underline'
              to={`/tuyen-sinh?tim=${encodeURIComponent(task.tenLienHe)}`}
            >
              {t('edu.viec.lienHe.nhan', { name: task.tenLienHe })}
            </Link>
          ) : null}
          {task.lopId ? (
            <Link
              className='text-xs text-primary underline-offset-4 hover:underline'
              to={`/lop/${task.lopId}`}
            >
              {t('edu.viec.lop', { id: task.lopId })}
            </Link>
          ) : null}
        </div>
        <p className='text-xs text-muted-foreground'>
          {[
            task.tenNguoiDuocGiao
              ? t('edu.viec.giaoCho', { name: task.tenNguoiDuocGiao })
              : '',
            t('edu.viec.taoBoi', {
              name: task.tenNguoiTao ?? '',
              day: task.ngayTao,
            }),
            task.hanXuLy ? t('edu.viec.han', { day: task.hanXuLy }) : '',
            task.trangThai === 'xong' && task.ngayXong
              ? t('edu.viec.xongBoi', {
                  day: task.ngayXong,
                  name: task.tenNguoiXong ?? '',
                })
              : '',
            task.lyDoXong ? t('edu.viec.lyDo', { reason: task.lyDoXong }) : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <div className='shrink-0'>
        {task.trangThai === 'mo' ? (
          <Button size='sm' variant='outline' onClick={props.onClose}>
            {t('edu.viec.markDone')}
          </Button>
        ) : (
          <Button
            size='sm'
            variant='ghost'
            onClick={() => void props.onReopen()}
          >
            {t('edu.viec.reopen')}
          </Button>
        )}
      </div>
    </li>
  );
}

function AddTask(props: {
  readonly hocVienId?: number;
  readonly onClose: () => void;
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const people = useRequest<Assignees>('/viec/nguoiNhan', {});
  const branches = useRows('coSo').loaded;
  const classes = useRows('lop').loaded;
  const [content, setContent] = useState('');
  const [person, setPerson] = useState('');
  const [branch, setBranch] = useState('');
  const [deadline, setDeadline] = useState('');
  const [cls, setCls] = useState('');
  const [student, setStudent] = useState('');
  const choices = people.result.state === 'ready' ? people.result.data : null;
  const me = choices?.nguoi.find((p) => p.laToi);
  const chosen = choices?.nguoi.find((p) => p.id === (person || me?.id));

  const linked = props.hocVienId !== undefined || student !== '';
  // Somebody who assigns only within their branches must say which one for a task given to somebody else.
  const mustPickBranch =
    choices?.phaiChonCoSo === true && chosen !== undefined && !chosen.laToi;
  const needsBranch = (error: unknown): boolean =>
    !branch && (error as { reason?: string }).reason === 'EDU_OUT_OF_SCOPE';

  return (
    <FormDialog
      open
      title={t('edu.viec.form.title')}
      onClose={props.onClose}
      submitDisabled={content.trim() === ''}
      errorKey={branch}
      errorText={(error) =>
        needsBranch(error) ? t('edu.viec.form.chonCoSo') : undefined
      }
      onSubmit={async () => {
        try {
          await post(api, '/viec/tao', {
            noiDung: content.trim(),
            nguoiDuocGiaoId: person || me?.id || null,
            coSoId: branch ? Number(branch) : null,
            hanXuLy: deadline || null,
            lopId: cls ? Number(cls) : null,
            hocVienId: props.hocVienId ?? (student ? Number(student) : null),
          });
        } catch (error) {
          if (needsBranch(error))
            document.getElementById('viec-co-so')?.focus();
          throw error;
        }
        props.onDone();
      }}
    >
      {choices?.giaoChoNguoiKhac ? (
        <SelectField
          id='viec-nguoi'
          label={t('edu.viec.form.nguoi')}
          value={person || me?.id || ''}
          onChange={setPerson}
          options={choices.nguoi.map((p) => ({
            value: p.id,
            label: p.laToi ? t('edu.viec.form.toi', { name: p.ten }) : p.ten,
          }))}
        />
      ) : null}
      <Field
        id='viec-noi-dung'
        label={t('edu.viec.form.noiDung')}
        hint={t(
          !chosen?.laTroLy
            ? 'edu.viec.form.noiDungHint'
            : linked
              ? 'edu.viec.form.troLyDaGan'
              : 'edu.viec.form.troLy',
        )}
      >
        <Textarea
          id='viec-noi-dung'
          aria-describedby='viec-noi-dung-hint'
          value={content}
          maxLength={VIEC_TEXT_MAX}
          // ui-component-exception: FormDialog's FeedbackForm reads this constraint and shows its failure in the interface language, never the browser's wording
          required
          onChange={(event) => setContent(event.target.value)}
        />
      </Field>
      <SelectField
        id='viec-co-so'
        label={t('edu.viec.form.coSo')}
        value={branch}
        onChange={setBranch}
        options={[
          // With no choice of its own for the empty value, the field asks to choose one.
          ...(mustPickBranch
            ? []
            : [{ value: '', label: t('edu.viec.form.chung') }]),
          ...(branches.state === 'ready' ? branches.rows : []).map((row) => ({
            value: String(row.id),
            label: text(row.ten),
          })),
        ]}
      />
      <TextField
        id='viec-han'
        label={t('edu.viec.form.han')}
        type='date'
        min={todayVn()}
        value={deadline}
        onChange={setDeadline}
      />
      <SelectField
        id='viec-lop'
        label={t('edu.viec.form.lop')}
        value={cls}
        allowEmpty
        onChange={setCls}
        options={(classes.state === 'ready' ? classes.rows : []).map((row) => ({
          value: String(row.id),
          label: text(row.ten),
        }))}
      />
      {props.hocVienId ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.viec.form.hocVien', { id: props.hocVienId })}
        </p>
      ) : (
        <StudentPicker
          value={student}
          onChange={setStudent}
          branches={branches.state === 'ready' ? branches.rows : []}
        />
      )}
    </FormDialog>
  );
}

const MAX_MATCHES = 20;

/** Folds case and Vietnamese marks, so "be an" finds "Bé Ân". */
const fold = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim();

/**
 * Links a student to the task by name or code, so the text of the task need not name them. The choice stays until it
 * is dropped or replaced, and is always written out, so a student nobody can see on the form is never sent.
 */
function StudentPicker(props: {
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly branches: readonly Row[];
}): ReactElement {
  const { t } = useTranslation();
  const { loaded: students, reload } = useRows('hocVien', {
    newestFirst: true,
  });
  const [search, setSearch] = useState('');
  const rows = students.state === 'ready' ? students.rows : [];
  const wanted = fold(search);
  const found = wanted
    ? rows.filter((row) =>
        fold(`${text(row.ma)} ${text(row.hoTen)}`).includes(wanted),
      )
    : [];
  const matches = found.slice(0, MAX_MATCHES);
  const chosen = rows.find((row) => String(row.id) === props.value);
  const name = (row: Row): string => `${text(row.ma)} — ${text(row.hoTen)}`;
  const branchOf = (row: Row): string =>
    text(props.branches.find((branch) => branch.id === row.coSoId)?.ten);
  const toSearch = (): void =>
    document.getElementById('viec-tim-hoc-vien')?.focus();
  const pick = (row: Row): void => {
    props.onChange(String(row.id));
    setSearch('');
    toSearch();
  };
  return (
    <div className='flex flex-col gap-1.5'>
      <Label htmlFor='viec-tim-hoc-vien'>{t('edu.viec.form.timHocVien')}</Label>
      <Input
        id='viec-tim-hoc-vien'
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          // Enter here is about the student, never "save the task".
          event.preventDefault();
          const [only] = found;
          if (found.length === 1 && only && !event.nativeEvent.isComposing)
            pick(only);
        }}
      />
      {students.state === 'loading' ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.viec.form.dangTaiHocVien')}
        </p>
      ) : null}
      {students.state === 'error' ? (
        <div className='flex flex-wrap items-center gap-2'>
          <p role='status' className='text-sm text-destructive'>
            {t('edu.viec.form.loiHocVien')}
          </p>
          <Button type='button' size='sm' variant='outline' onClick={reload}>
            {t('edu.viec.form.thuLai')}
          </Button>
        </div>
      ) : null}
      {matches.length > 0 ? (
        <ul className='max-h-48 overflow-y-auto rounded-md border'>
          {matches.map((row) => (
            // ui-component-exception: Choices of a search box inside a form dialog, not a record list
            <li key={String(row.id)}>
              <Button
                type='button'
                variant='ghost'
                className='h-auto min-h-9 w-full justify-start text-left whitespace-normal'
                onClick={() => pick(row)}
              >
                {branchOf(row) ? `${name(row)} · ${branchOf(row)}` : name(row)}
              </Button>
            </li>
          ))}
        </ul>
      ) : wanted && students.state === 'ready' ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.viec.form.khongThayHocVien')}
        </p>
      ) : null}
      {found.length > MAX_MATCHES ? (
        <p className='text-xs text-muted-foreground'>
          {t('edu.viec.form.conNuaHocVien')}
        </p>
      ) : null}
      {chosen ? (
        <div className='flex flex-wrap items-center gap-2'>
          <p role='status' className='text-sm'>
            {t('edu.viec.form.daGan', { student: name(chosen) })}
          </p>
          <Button
            type='button'
            size='sm'
            variant='outline'
            onClick={() => {
              props.onChange('');
              toSearch();
            }}
          >
            {t('edu.viec.form.boChon')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function CloseTask(props: {
  readonly task: Task;
  readonly onClose: () => void;
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      open
      title={t('edu.viec.done.title')}
      description={t('edu.viec.done.hint')}
      submitLabel={t('edu.viec.markDone')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/viec/xong', {
          id: props.task.id,
          ...(reason.trim() ? { lyDo: reason.trim() } : {}),
        });
        props.onDone();
      }}
    >
      <TextField
        id='viec-ly-do'
        label={t('edu.viec.done.lyDo')}
        value={reason}
        onChange={setReason}
      />
    </FormDialog>
  );
}
