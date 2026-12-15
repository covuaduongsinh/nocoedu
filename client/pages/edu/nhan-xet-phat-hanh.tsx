import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement, type ReactNode } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';

import { post, useErrorMessage, useRequest } from './kit.js';

interface PendingComment {
  readonly id: number;
  readonly hocVienId: number;
  readonly ma: string;
  readonly hoTen: string;
  readonly lopId: number;
  readonly lopTen: string;
  readonly thang: string;
  readonly noiDung: string;
}

interface Pending {
  readonly tong: number;
  readonly danhSach: readonly PendingComment[];
}

interface Changed {
  readonly data: {
    readonly daDoi: number[];
    readonly khongDoi: number[];
    readonly khongThay: number[];
  };
}

/** Publishing and withdrawing are seen by parents, so both are asked for twice. */
function Confirm(props: {
  readonly open: boolean;
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  readonly busy: boolean;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <AlertDialog
      open={props.open}
      onOpenChange={(open) => (open ? undefined : props.onCancel())}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{props.title}</AlertDialogTitle>
          <AlertDialogDescription>{props.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('edu.common.cancel')}</AlertDialogCancel>
          <AlertDialogAction disabled={props.busy} onClick={props.onConfirm}>
            {props.confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Withdraws one published comment, after a confirmation. Shown only to who holds `edu.nhanXet` `publish`. */
export function UnpublishButton(props: {
  readonly commentId: number;
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const withdraw = async (): Promise<void> => {
    setBusy(true);
    setError(undefined);
    try {
      await post(api, '/nhanXet/thuHoiPhatHanh', {
        ids: [props.commentId],
        xacNhan: true,
      });
      setAsking(false);
      props.onDone();
    } catch (cause) {
      setAsking(false);
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button
        size='sm'
        type='button'
        variant='outline'
        onClick={() => setAsking(true)}
      >
        {t('edu.nhanXet.unpublish')}
      </Button>
      {error ? (
        <span role='alert' className='text-xs text-destructive'>
          {error}
        </span>
      ) : null}
      <Confirm
        open={asking}
        title={t('edu.nhanXet.unpublishTitle')}
        description={t('edu.nhanXet.unpublishText')}
        confirmLabel={t('edu.nhanXet.unpublish')}
        busy={busy}
        onCancel={() => setAsking(false)}
        onConfirm={() => void withdraw()}
      />
    </>
  );
}

/**
 * "Chờ phát hành": the draft comments in the caller's scope, one block per class and period. A whole class is published
 * with its own button, or a selection across classes with the button at the top; both ask for a confirmation.
 */
export function PendingTab({
  tabs,
}: {
  readonly tabs: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const { result, reload } = useRequest<Pending>('/nhanXet/choPhatHanh', {});
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [asking, setAsking] = useState<number[]>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ published: number; skipped: number }>();
  const [error, setError] = useState<string>();

  const rows = result.state === 'ready' ? result.data.danhSach : [];
  const groups = new Map<string, PendingComment[]>();
  for (const row of rows) {
    const key = `${row.thang}|${row.lopId}`;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  // Only what is still on the list can be published, whatever was ticked before the last reload.
  const chosen = rows.filter((row) => selected.has(row.id)).map((r) => r.id);

  const toggle = (id: number, on: boolean): void =>
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const publish = async (ids: number[]): Promise<void> => {
    setBusy(true);
    setError(undefined);
    setDone(undefined);
    try {
      const response = (await post(api, '/nhanXet/phatHanh', {
        ids,
        xacNhan: true,
      })) as Changed;
      setDone({
        published: response.data.daDoi.length,
        skipped: response.data.khongDoi.length + response.data.khongThay.length,
      });
      setSelected(new Set());
      reload();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setAsking(undefined);
      setBusy(false);
    }
  };

  return (
    <>
      {tabs}
      <p className='text-sm text-muted-foreground'>
        {t('edu.nhanXet.publish.hint')}
      </p>
      {done ? (
        <p role='status' className='text-sm font-medium'>
          {t('edu.nhanXet.publish.done', { n: done.published })}
          {done.skipped > 0
            ? ` ${t('edu.nhanXet.publish.skipped', { n: done.skipped })}`
            : ''}
        </p>
      ) : null}
      {error ? (
        <p role='alert' className='text-sm text-destructive'>
          {error}
        </p>
      ) : null}
      {result.state === 'loading' ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.common.loading')}
        </p>
      ) : result.state === 'error' ? (
        <div className='flex flex-wrap items-center gap-3'>
          <p role='alert' className='text-sm text-destructive'>
            {t('edu.errors.generic')}
          </p>
          <Button size='sm' variant='outline' onClick={reload}>
            {t('edu.common.retry')}
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('edu.nhanXet.publish.empty')}
        </p>
      ) : (
        <>
          {result.data.tong > rows.length ? (
            <p className='text-sm text-muted-foreground'>
              {t('edu.nhanXet.publish.more', {
                shown: rows.length,
                total: result.data.tong,
              })}
            </p>
          ) : null}
          <div>
            <Button
              disabled={chosen.length === 0}
              onClick={() => setAsking(chosen)}
            >
              {t('edu.nhanXet.publish.selected', { n: chosen.length })}
            </Button>
          </div>
          {[...groups.entries()].map(([key, group]) => {
            const first = group[0];
            const title = `${
              first.lopTen ||
              t('edu.nhanXet.publish.noClass', { id: first.lopId })
            } · ${first.thang}`;
            return (
              <section
                key={key}
                aria-label={title}
                className='flex flex-col gap-3 rounded-lg border bg-card p-4 shadow-sm'
              >
                <div className='flex flex-wrap items-center justify-between gap-2 border-b pb-2'>
                  <h2 className='text-base font-bold'>{title}</h2>
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() => setAsking(group.map((row) => row.id))}
                  >
                    {t('edu.nhanXet.publish.wholeClass', { n: group.length })}
                  </Button>
                </div>
                <ul className='flex flex-col gap-3'>
                  {group.map((row) => (
                    // ui-component-exception: Selectable comments grouped under per-class sections with a checkbox per row for bulk publish, not one flat record table
                    <li key={row.id} className='flex items-start gap-3'>
                      <Checkbox
                        className='mt-1'
                        aria-label={t('edu.nhanXet.publish.select', {
                          name: row.hoTen || row.ma,
                        })}
                        checked={selected.has(row.id)}
                        onCheckedChange={(checked) =>
                          toggle(row.id, checked === true)
                        }
                      />
                      <div className='min-w-0'>
                        <p className='text-sm font-semibold'>
                          {row.hoTen}{' '}
                          <span className='text-xs font-normal text-muted-foreground'>
                            {row.ma}
                          </span>
                        </p>
                        <p className='text-sm break-words whitespace-pre-wrap'>
                          {row.noiDung}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      )}
      <Confirm
        open={asking !== undefined}
        title={t('edu.nhanXet.publish.confirmTitle', {
          n: asking?.length ?? 0,
        })}
        description={t('edu.nhanXet.publish.confirmText')}
        confirmLabel={t('edu.nhanXet.publish.confirm')}
        busy={busy}
        onCancel={() => setAsking(undefined)}
        onConfirm={() => asking && void publish(asking)}
      />
    </>
  );
}
