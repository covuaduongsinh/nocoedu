import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { Pin } from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';
import { FeedbackForm } from '#components/feedback-form';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';

import { AttendanceStatusBadge } from '../edu-ui-parts.js';
import { FormDialog, SelectField } from '../form-parts.js';
import { formatDay, formatTime } from '../format.js';
import { post, useErrorMessage } from '../kit.js';
import { termLabel, termShortLabel } from './terms.js';
import type { SessionRow, Term } from './types.js';

const AUTO_VALUE = '__auto__';

const isAssignable = (session: SessionRow): boolean =>
  session.soBuoiDaTru > 0 || session.chuaTinhSoDu === true;

const effectiveUnits = (session: SessionRow): number =>
  session.soBuoiDaTru > 0 ? session.soBuoiDaTru : session.chuaTinhSoDu ? 1 : 0;

/**
 * Assign one or more selected attendance sessions to any active tuition term of the student, or reset them to
 * automatic FIFO allocation (`POST /goiHoc/ganBuoiHoc`).
 */
export function AssignSessionsToTermDialog(props: {
  readonly studentId: number;
  readonly sessions: readonly SessionRow[];
  readonly terms: readonly Term[];
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const realTerms = useMemo(
    () => props.terms.filter((term) => term.goiHocId !== null),
    [props.terms],
  );
  // Default to the first open term if there is one, otherwise the newest term.
  const defaultTerm =
    realTerms.find((term) => term.conLai > 0) ??
    realTerms[realTerms.length - 1];
  const [target, setTarget] = useState<string>(
    defaultTerm?.goiHocId != null ? String(defaultTerm.goiHocId) : AUTO_VALUE,
  );

  const selectedTerm =
    target === AUTO_VALUE
      ? undefined
      : realTerms.find((term) => String(term.goiHocId) === target);

  const totalSelectedUnits = props.sessions.reduce(
    (sum, session) => sum + effectiveUnits(session),
    0,
  );
  const uncountedSelectedCount = props.sessions.filter(
    (session) => session.chuaTinhSoDu === true,
  ).length;
  const newlyAddedUnits = selectedTerm
    ? props.sessions
        .filter((session) => session.kySo !== selectedTerm.kySo)
        .reduce((sum, session) => sum + effectiveUnits(session), 0)
    : 0;
  const projectedUsed = selectedTerm
    ? selectedTerm.daDung + newlyAddedUnits
    : null;
  const projectedLeft =
    selectedTerm && projectedUsed !== null
      ? selectedTerm.soBuoi - projectedUsed
      : null;

  const previewDates = props.sessions.slice(0, 5).map((s) => s.ngay);
  const moreCount = Math.max(0, props.sessions.length - previewDates.length);

  return (
    <FormDialog
      open
      title={t('edu.hoSo.assign.dialogTitle')}
      description={t('edu.hoSo.assign.dialogDescription', {
        count: props.sessions.length,
      })}
      submitLabel={t('edu.hoSo.assign.submit')}
      onClose={props.onClose}
      onSubmit={async () => {
        await post(api, '/goiHoc/ganBuoiHoc', {
          hocVienId: props.studentId,
          goiHocId: target === AUTO_VALUE ? null : Number(target),
          diemDanhIds: props.sessions.map((session) => session.diemDanhId),
        });
        props.onSaved();
      }}
    >
      <div className='rounded-lg border bg-muted/40 p-3 text-xs'>
        <p className='font-medium text-foreground'>
          {t('edu.hoSo.assign.selectedSummary', {
            count: props.sessions.length,
            units: totalSelectedUnits,
          })}
        </p>
        <p className='mt-1 text-muted-foreground'>
          {previewDates.join(', ')}
          {moreCount > 0
            ? ` ${t('edu.hoSo.assign.andMore', { count: moreCount })}`
            : ''}
        </p>
      </div>

      <SelectField
        id='assign-target-term'
        label={t('edu.hoSo.assign.targetTerm')}
        value={target}
        onChange={setTarget}
        required
        options={[
          ...realTerms.map((term) => ({
            value: String(term.goiHocId),
            label: `${termLabel(t, term)} · ${formatDay(term.ngayMua)} · ${t('edu.hoSo.assign.optionLeft', { count: term.conLai })}`,
          })),
          {
            value: AUTO_VALUE,
            label: t('edu.hoSo.assign.autoOption'),
          },
        ]}
      />

      {selectedTerm && projectedUsed !== null && projectedLeft !== null ? (
        <div className='space-y-1 rounded-lg border bg-muted/30 p-3 text-xs'>
          <div className='flex items-center justify-between gap-2'>
            <span className='text-muted-foreground'>
              {t('edu.hoSo.assign.currentState')}
            </span>
            <span>
              {t('edu.hoSo.assign.termUsage', {
                used: selectedTerm.daDung,
                total: selectedTerm.soBuoi,
                left: selectedTerm.conLai,
              })}
            </span>
          </div>
          <div className='flex items-center justify-between gap-2 font-medium'>
            <span>{t('edu.hoSo.assign.projectedState')}</span>
            <span className={projectedLeft < 0 ? 'text-destructive' : ''}>
              {t('edu.hoSo.assign.termUsage', {
                used: projectedUsed,
                total: selectedTerm.soBuoi,
                left: projectedLeft,
              })}
            </span>
          </div>
          {projectedLeft < 0 ? (
            <p className='pt-1 text-destructive'>
              {t('edu.hoSo.assign.overWarning', {
                over: Math.abs(projectedLeft),
              })}
            </p>
          ) : null}
          {uncountedSelectedCount > 0 ? (
            <p className='pt-1 text-foreground'>
              {t('edu.hoSo.assign.activateNote', {
                count: uncountedSelectedCount,
              })}
            </p>
          ) : null}
          <p className='pt-1 text-muted-foreground'>
            {t('edu.hoSo.assign.fifoNote')}
          </p>
        </div>
      ) : (
        <p className='text-xs text-muted-foreground'>
          {t('edu.hoSo.assign.autoHint')}
        </p>
      )}
    </FormDialog>
  );
}

type PickFilter = 'all' | 'this' | 'unpinned' | 'other';

/**
 * Pick one or more deductible sessions of a student to pin into (or unpin from) a specific tuition term, opened from
 * the Tuition tab so staff can directly see and verify the term's remaining sessions (`buổi tồn`).
 */
export function PickTermSessionsDialog(props: {
  readonly studentId: number;
  readonly term: Term;
  readonly terms: readonly Term[];
  readonly sessions: readonly SessionRow[];
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const errorMessage = useErrorMessage();
  const goiHocId = props.term.goiHocId;

  const deductible = useMemo(
    () => props.sessions.filter(isAssignable).slice().reverse(),
    [props.sessions],
  );

  const initiallyPinned = useMemo(
    () =>
      new Set(
        deductible
          .filter((session) => session.ganTayGoiHocId === goiHocId)
          .map((session) => session.diemDanhId),
      ),
    [deductible, goiHocId],
  );

  const [checked, setChecked] = useState<Set<number>>(
    () => new Set(initiallyPinned),
  );
  const [filter, setFilter] = useState<PickFilter>('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const filtered = useMemo(
    () =>
      deductible.filter((session) => {
        if (filter === 'this')
          return (
            checked.has(session.diemDanhId) || session.kySo === props.term.kySo
          );
        if (filter === 'unpinned')
          return (
            session.ganTayGoiHocId == null ||
            session.vuotSoDu ||
            session.chuaTinhSoDu === true
          );
        if (filter === 'other')
          return session.kySo !== null && session.kySo !== props.term.kySo;
        return true;
      }),
    [deductible, filter, checked, props.term.kySo],
  );

  const toAssign = useMemo(
    () => [...checked].filter((id) => !initiallyPinned.has(id)),
    [checked, initiallyPinned],
  );
  const toClear = useMemo(
    () => [...initiallyPinned].filter((id) => !checked.has(id)),
    [checked, initiallyPinned],
  );
  const hasChanges = toAssign.length > 0 || toClear.length > 0;

  // Projected usage for this term: current daDung + newly pinned sessions from outside this term - newly unpinned sessions.
  const byId = useMemo(
    () => new Map(deductible.map((session) => [session.diemDanhId, session])),
    [deductible],
  );
  const addedUnits = toAssign.reduce((sum, id) => {
    const row = byId.get(id);
    return row && row.kySo !== props.term.kySo
      ? sum + effectiveUnits(row)
      : sum;
  }, 0);
  const removedUnits = toClear.reduce((sum, id) => {
    const row = byId.get(id);
    return row ? sum + effectiveUnits(row) : sum;
  }, 0);
  const uncountedCheckedCount = toAssign.filter(
    (id) => byId.get(id)?.chuaTinhSoDu === true,
  ).length;
  const projectedUsed = Math.max(
    0,
    props.term.daDung + addedUnits - removedUnits,
  );
  const projectedLeft = props.term.soBuoi - projectedUsed;

  const toggle = (id: number): void => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllFiltered = (): void => {
    setChecked((prev) => {
      const next = new Set(prev);
      for (const session of filtered) next.add(session.diemDanhId);
      return next;
    });
  };

  const clearAllFiltered = (): void => {
    setChecked((prev) => {
      const next = new Set(prev);
      for (const session of filtered) next.delete(session.diemDanhId);
      return next;
    });
  };

  const termName = (kySo: number | null): string => {
    if (kySo === null) return t('edu.hoSo.noKy');
    const found = props.terms.find((candidate) => candidate.kySo === kySo);
    return found ? termShortLabel(t, found) : String(kySo);
  };

  const submit = async (): Promise<void> => {
    if (busy || !hasChanges || goiHocId === null) return;
    setBusy(true);
    setError(undefined);
    try {
      await post(api, '/goiHoc/ganBuoiHoc', {
        hocVienId: props.studentId,
        goiHocId,
        diemDanhIds: toAssign,
        boGanIds: toClear,
      });
      props.onSaved();
      props.onClose();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : props.onClose())}>
      <DialogContent className='flex max-h-[85vh] max-w-2xl flex-col'>
        <FeedbackForm className='contents' onSubmit={submit} submitting={busy}>
          <DialogHeader>
            <DialogTitle>
              {t('edu.hoSo.assign.pickTitle', {
                term: termLabel(t, props.term),
              })}
            </DialogTitle>
            <DialogDescription>
              {t('edu.hoSo.assign.pickDescription', {
                date: formatDay(props.term.ngayMua),
              })}
            </DialogDescription>
          </DialogHeader>

          <div className='grid grid-cols-3 gap-2 rounded-lg border bg-muted/30 p-3 text-center text-xs'>
            <div>
              <div className='text-muted-foreground'>
                {t('edu.hocPhi.sessions')}
              </div>
              <div className='mt-0.5 text-base font-bold'>
                {props.term.soBuoi}
              </div>
            </div>
            <div>
              <div className='text-muted-foreground'>
                {t('edu.hoSo.col.daDung')}
              </div>
              <div className='mt-0.5 text-base font-bold'>{projectedUsed}</div>
            </div>
            <div>
              <div className='text-muted-foreground'>
                {t('edu.hoSo.col.conLai')}
              </div>
              <div
                className={`mt-0.5 text-base font-bold ${projectedLeft < 0 ? 'text-destructive' : ''}`}
              >
                {projectedLeft}
              </div>
            </div>
          </div>

          {projectedLeft < 0 ? (
            <p className='text-xs text-destructive'>
              {t('edu.hoSo.assign.overWarning', {
                over: Math.abs(projectedLeft),
              })}
            </p>
          ) : null}

          <div className='flex flex-wrap items-center justify-between gap-2'>
            <div className='flex flex-wrap gap-1.5'>
              {(
                [
                  ['all', t('edu.hoSo.assign.filterAll')],
                  ['this', t('edu.hoSo.assign.filterThis')],
                  ['unpinned', t('edu.hoSo.assign.filterUnpinned')],
                  ['other', t('edu.hoSo.assign.filterOther')],
                ] as const
              ).map(([key, label]) => (
                <Button
                  key={key}
                  type='button'
                  size='sm'
                  variant={filter === key ? 'default' : 'outline'}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </Button>
              ))}
            </div>
            {filtered.length > 0 ? (
              <div className='flex items-center gap-1.5'>
                <Button
                  type='button'
                  size='sm'
                  variant='ghost'
                  onClick={selectAllFiltered}
                >
                  {t('edu.hoSo.assign.selectAll')}
                </Button>
                <Button
                  type='button'
                  size='sm'
                  variant='ghost'
                  onClick={clearAllFiltered}
                >
                  {t('edu.hoSo.assign.clearAll')}
                </Button>
              </div>
            ) : null}
          </div>

          <div className='min-h-0 flex-1 overflow-y-auto rounded-lg border'>
            {filtered.length === 0 ? (
              <p className='p-6 text-center text-sm text-muted-foreground'>
                {t('edu.hoSo.assign.noDeductibleSessions')}
              </p>
            ) : (
              <ul className='divide-y'>
                {filtered.map((session) => {
                  const isChecked = checked.has(session.diemDanhId);
                  const isPinnedHere = session.ganTayGoiHocId === goiHocId;
                  const isPinnedElsewhere =
                    session.ganTayGoiHocId != null &&
                    session.ganTayGoiHocId !== goiHocId;
                  return (
                    <li key={session.diemDanhId}>
                      <label className='flex cursor-pointer flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm hover:bg-muted/40'>
                        <span className='flex items-center gap-3'>
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={() => toggle(session.diemDanhId)}
                          />
                          <span className='flex flex-col'>
                            <span className='font-medium'>
                              {session.ngay}{' '}
                              <span className='font-normal text-muted-foreground'>
                                {formatTime(session.gioBatDau)}
                              </span>
                            </span>
                            <span className='text-xs text-muted-foreground'>
                              {session.lopTen ?? '—'}
                            </span>
                          </span>
                        </span>
                        <span className='flex flex-wrap items-center gap-2'>
                          <AttendanceStatusBadge
                            status={session.trangThai}
                            size='sm'
                          />
                          {session.chuaTinhSoDu ? (
                            <StatusBadge tone='warning' size='sm'>
                              {t('edu.hoSo.assign.uncountedBadge')}
                            </StatusBadge>
                          ) : session.vuotSoDu ? (
                            <StatusBadge tone='warning' size='sm'>
                              {t('edu.hoSo.vuotGoi')}
                            </StatusBadge>
                          ) : (
                            <StatusBadge
                              tone={
                                isPinnedHere
                                  ? 'info'
                                  : isPinnedElsewhere
                                    ? 'warning'
                                    : 'neutral'
                              }
                              size='sm'
                            >
                              {session.ganTayGoiHocId != null ? (
                                <Pin className='mr-1 inline size-3' />
                              ) : null}
                              {termName(session.kySo)}
                            </StatusBadge>
                          )}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <p className='text-xs text-muted-foreground'>
            {t('edu.hoSo.assign.pickHint', {
              pinned: checked.size,
              add: toAssign.length,
              remove: toClear.length,
            })}
          </p>

          {uncountedCheckedCount > 0 ? (
            <p className='text-xs text-foreground'>
              {t('edu.hoSo.assign.activateNote', {
                count: uncountedCheckedCount,
              })}
            </p>
          ) : null}

          {error ? (
            <p role='alert' className='text-sm text-destructive'>
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button type='button' variant='outline' onClick={props.onClose}>
              {t('edu.common.cancel')}
            </Button>
            <Button type='submit' disabled={busy || !hasChanges}>
              {busy ? t('edu.common.saving') : t('edu.common.save')}
            </Button>
          </DialogFooter>
        </FeedbackForm>
      </DialogContent>
    </Dialog>
  );
}
