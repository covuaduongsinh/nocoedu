import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useRef, useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import { PreviewResult, type Preview } from './dong-bo-buoi.js';
import { FormDialog, SelectField, TextField } from './form-parts.js';
import { formatDayVn, weekdayLabel } from './format.js';
import { post, todayVn, useRequest } from './kit.js';

/**
 * The dated log of the timetable and main coach of a class (E-07): the changes, newest first, a dialog to change the
 * timetable from a day, and "Gỡ" on the newest change of each kind. The coach is changed from the class's edit dialog
 * (`sua-xoa.tsx`), with the same preview. The server checks the grant, the days and the sessions again.
 */

export interface Slot {
  readonly thu: number;
  readonly gioBatDau: string;
  readonly gioKetThuc: string;
}

interface Milestone {
  readonly id: number;
  readonly loai: 'hlv' | 'lich';
  readonly ngayApDung: string;
  readonly hlvTruoc: string | null;
  readonly hlvSau: string | null;
  readonly lichTruoc: readonly Slot[];
  readonly lichSau: readonly Slot[];
  readonly trangThai: string;
  readonly nguoiTaoId: string;
  readonly createdAt: string;
}

interface MilestoneList {
  readonly moc: readonly Milestone[];
  readonly moiNhat: {
    readonly hlv: number | null;
    readonly lich: number | null;
  };
  readonly ten: Readonly<Record<string, string>>;
}

const WEEKDAYS = [2, 3, 4, 5, 6, 7, 8] as const;

/** A slot being edited in the dialog. */
type Draft = Slot & { readonly key: number };

function slotsText(t: (key: string) => string, slots: readonly Slot[]): string {
  return slots.length === 0
    ? t('edu.lopMoc.noSlot')
    : slots
        .map(
          (slot) =>
            `${weekdayLabel(t, slot.thu)} ${slot.gioBatDau}–${slot.gioKetThuc}`,
        )
        .join('; ');
}

/** What a change would do to the sessions already made: the change itself, run and rolled back by the server. */
export function MilestonePreview(props: {
  readonly path: '/lop/moc/tao' | '/lop/moc/go';
  readonly body: Record<string, unknown>;
}): ReactElement | null {
  const { t } = useTranslation();
  const { result } = useRequest<Preview>(props.path, {
    ...props.body,
    apDung: false,
  });
  if (result.state === 'loading') return null;
  if (result.state === 'error') {
    const keyed = result.reason ? `edu.errors.${result.reason}` : '';
    const text = keyed ? t(keyed) : '';
    return (
      <p role='alert' className='text-sm text-destructive'>
        {text && text !== keyed ? text : t('edu.errors.generic')}
      </p>
    );
  }
  return result.data?.vuong ? <PreviewResult data={result.data} /> : null;
}

/** The log of a class and the button that changes its timetable. */
export function ClassMilestones(props: {
  readonly lopId: number;
  /** The timetable in force, as the tab shows it; the dialog starts from it. */
  readonly slots: readonly Slot[] | undefined;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.lop' },
    action: 'manage',
  });
  const { result, reload } = useRequest<MilestoneList>('/lop/moc/danhSach', {
    lopId: props.lopId,
  });
  const [editing, setEditing] = useState(false);
  const [undoing, setUndoing] = useState<Milestone>();
  const list = result.state === 'ready' ? result.data : undefined;
  const name = (id: string | null): string =>
    id === null ? t('edu.lopMoc.noCoach') : (list?.ten[id] ?? id);
  const changed = (): void => {
    reload();
    props.onChanged();
  };
  return (
    <section
      aria-label={t('edu.lopMoc.title')}
      className='mt-4 flex flex-col gap-2 rounded-xl border bg-card p-3'
    >
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <h3 className='text-sm font-semibold'>{t('edu.lopMoc.title')}</h3>
        {can && props.slots ? (
          <Button size='sm' variant='outline' onClick={() => setEditing(true)}>
            {t('edu.lopMoc.changeSchedule')}
          </Button>
        ) : null}
      </div>
      <p className='text-xs text-muted-foreground'>{t('edu.lopMoc.hint')}</p>
      {result.state === 'error' ? (
        <p role='alert' className='text-sm text-destructive'>
          {t('edu.common.loadError')}
        </p>
      ) : !list ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      ) : list.moc.length === 0 ? (
        <p className='text-sm text-muted-foreground'>{t('edu.lopMoc.empty')}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('edu.lopMoc.col.ngay')}</TableHead>
              <TableHead>{t('edu.lopMoc.col.loai')}</TableHead>
              <TableHead>{t('edu.lopMoc.col.truoc')}</TableHead>
              <TableHead>{t('edu.lopMoc.col.sau')}</TableHead>
              <TableHead>{t('edu.lopMoc.col.nguoi')}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.moc.map((row) => {
              const newest =
                row.trangThai === 'hieu_luc' &&
                list.moiNhat[row.loai] === row.id;
              return (
                // ui-component-exception: the short dated change log of one class inside its tab, no paging, sorting or selection to give a DataTable
                <TableRow key={row.id}>
                  <TableCell>{formatDayVn(row.ngayApDung)}</TableCell>
                  <TableCell>{t(`edu.lopMoc.loai.${row.loai}`)}</TableCell>
                  <TableCell>
                    {row.loai === 'hlv'
                      ? name(row.hlvTruoc)
                      : slotsText(t, row.lichTruoc)}
                  </TableCell>
                  <TableCell>
                    {row.loai === 'hlv'
                      ? name(row.hlvSau)
                      : slotsText(t, row.lichSau)}
                  </TableCell>
                  <TableCell>
                    {name(row.nguoiTaoId)} · {formatDayVn(row.createdAt)}
                  </TableCell>
                  <TableCell>
                    {row.trangThai === 'da_go' ? (
                      <span className='text-muted-foreground'>
                        {t('edu.lopMoc.undone')}
                      </span>
                    ) : can && newest ? (
                      <Button
                        size='sm'
                        variant='outline'
                        onClick={() => setUndoing(row)}
                      >
                        {t('edu.lopMoc.undo')}
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      {editing && props.slots ? (
        <ScheduleDialog
          lopId={props.lopId}
          initial={props.slots}
          onClose={() => setEditing(false)}
          onChanged={changed}
        />
      ) : null}
      {undoing ? (
        <UndoDialog
          milestone={undoing}
          onClose={() => setUndoing(undefined)}
          onChanged={changed}
        />
      ) : null}
    </section>
  );
}

function UndoDialog(props: {
  readonly milestone: Milestone;
  readonly onClose: () => void;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  return (
    <FormDialog
      open
      title={t('edu.lopMoc.undoTitle', {
        day: formatDayVn(props.milestone.ngayApDung),
      })}
      description={t('edu.lopMoc.undoHint')}
      submitLabel={t('edu.lopMoc.undo')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/lop/moc/go', {
          mocId: props.milestone.id,
          apDung: true,
        });
        props.onChanged();
      }}
    >
      <MilestonePreview
        path='/lop/moc/go'
        body={{ mocId: props.milestone.id }}
      />
    </FormDialog>
  );
}

function ScheduleDialog(props: {
  readonly lopId: number;
  readonly initial: readonly Slot[];
  readonly onClose: () => void;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [from, setFrom] = useState(() => todayVn());
  // `undefined` until a slot is touched: the timetable in force is not a change, so there is nothing to preview yet.
  // Each row carries a key of its own, so removing one never hands its inputs to the next.
  const [rows, setRows] = useState<Draft[]>();
  const nextKey = useRef(props.initial.length);
  const slots: Draft[] =
    rows ?? props.initial.map((slot, key) => ({ ...slot, key }));
  const edit = (key: number, change: Partial<Slot>): void =>
    setRows(
      slots.map((slot) => (slot.key === key ? { ...slot, ...change } : slot)),
    );
  const body = {
    lopId: props.lopId,
    loai: 'lich',
    ngayApDung: from,
    lich: slots.map(({ thu, gioBatDau, gioKetThuc }) => ({
      thu,
      gioBatDau,
      gioKetThuc,
    })),
  };
  return (
    <FormDialog
      open
      title={t('edu.lopMoc.changeSchedule')}
      description={t('edu.lopMoc.scheduleHint')}
      submitDisabled={!from || rows === undefined}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/lop/moc/tao', { ...body, apDung: true });
        props.onChanged();
      }}
    >
      <TextField
        id='lop-moc-tu'
        type='date'
        min={todayVn()}
        label={t('edu.dongBo.from')}
        value={from}
        required
        onChange={setFrom}
      />
      {slots.map((slot, index) => (
        <div
          key={slot.key}
          className='grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2'
        >
          <SelectField
            id={`lop-moc-thu-${index}`}
            label={t('edu.lop.thu')}
            value={String(slot.thu)}
            onChange={(value) => edit(slot.key, { thu: Number(value) })}
            options={WEEKDAYS.map((thu) => ({
              value: String(thu),
              label: weekdayLabel(t, thu),
            }))}
          />
          <TextField
            id={`lop-moc-bat-dau-${index}`}
            type='time'
            label={t('edu.lopMoc.start')}
            value={slot.gioBatDau}
            required
            onChange={(gioBatDau) => edit(slot.key, { gioBatDau })}
          />
          <TextField
            id={`lop-moc-ket-thuc-${index}`}
            type='time'
            label={t('edu.lopMoc.end')}
            value={slot.gioKetThuc}
            required
            onChange={(gioKetThuc) => edit(slot.key, { gioKetThuc })}
          />
          <Button
            type='button'
            size='sm'
            variant='outline'
            onClick={() =>
              setRows(slots.filter((other) => other.key !== slot.key))
            }
          >
            {t('edu.lopMoc.removeSlot')}
          </Button>
        </div>
      ))}
      <Button
        type='button'
        size='sm'
        variant='outline'
        className='self-start'
        onClick={() =>
          setRows([
            ...slots,
            {
              thu: 2,
              gioBatDau: '17:30',
              gioKetThuc: '19:00',
              key: (nextKey.current += 1),
            },
          ])
        }
      >
        {t('edu.lopMoc.addSlot')}
      </Button>
      {from && rows !== undefined ? (
        <MilestonePreview path='/lop/moc/tao' body={body} />
      ) : null}
    </FormDialog>
  );
}
