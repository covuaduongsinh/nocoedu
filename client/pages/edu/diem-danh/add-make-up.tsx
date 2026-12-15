import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';

import { post, text, useErrorMessage } from '../kit.js';

interface Found {
  readonly id: number;
  readonly hoTen: string;
  readonly levelKey: string;
}

/**
 * "Add a make-up student": a student of the same branch who comes to this lesson from another class. The search answers
 * with a name and a level only, so a coach adds the child without opening their profile.
 */
export function AddMakeUp({
  buoiHocId,
  onAdded,
}: {
  readonly buoiHocId: number;
  readonly onAdded: (hocVienId: number) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<readonly Found[]>();
  // E-02 PR2: how many matching students were left out because they have another lesson at that time.
  const [busyCount, setBusyCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const run = async (work: () => Promise<void>): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };
  const search = (): Promise<void> =>
    run(async () => {
      const response = await api.request<{
        data: { hocVien: Found[]; soBan?: number };
      }>({
        path: '/buoiHoc/timHocVienBu',
        method: 'POST',
        json: { buoiHocId, tuKhoa: query.trim() },
      });
      setFound(response.data.hocVien);
      setBusyCount(response.data.soBan ?? 0);
    });
  const add = (hocVienId: number): Promise<void> =>
    run(async () => {
      await post(api, '/buoiHoc/themHocVienBu', { buoiHocId, hocVienId });
      setOpen(false);
      setQuery('');
      setFound(undefined);
      onAdded(hocVienId);
    });

  if (!open)
    return (
      <Button
        variant='outline'
        className='min-h-[44px] self-start'
        onClick={() => setOpen(true)}
      >
        {t('edu.diemDanh.makeUp.add')}
      </Button>
    );
  return (
    <section
      aria-label={t('edu.diemDanh.makeUp.add')}
      className='flex flex-col gap-2 rounded-xl border bg-card p-3'
    >
      <form
        role='search'
        className='flex gap-2'
        onSubmit={(event) => {
          event.preventDefault();
          if (query.trim().length >= 2) void search();
        }}
      >
        <Input
          aria-label={t('edu.diemDanh.makeUp.search')}
          placeholder={t('edu.diemDanh.makeUp.search')}
          value={query}
          maxLength={100}
          className='min-h-[44px]'
          onChange={(event) => setQuery(event.target.value)}
        />
        <Button
          type='submit'
          className='min-h-[44px]'
          disabled={busy || query.trim().length < 2}
        >
          {t('edu.diemDanh.makeUp.find')}
        </Button>
        <Button
          type='button'
          variant='ghost'
          className='min-h-[44px]'
          onClick={() => setOpen(false)}
        >
          {t('edu.diemDanh.makeUp.close')}
        </Button>
      </form>
      {error ? (
        <p role='alert' className='text-sm text-destructive'>
          {error}
        </p>
      ) : null}
      {found && found.length === 0 ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('edu.diemDanh.makeUp.none')}
        </p>
      ) : null}
      {found && busyCount > 0 ? (
        <p role='note' className='text-xs text-muted-foreground'>
          {t('edu.diemDanh.makeUp.busyHidden', { n: busyCount })}
        </p>
      ) : null}
      {found && found.length > 0 ? (
        <ul className='flex flex-col gap-1'>
          {found.map((student) => (
            // ui-component-exception: a search hit shown as one full-width Add button, a picker choice and not a record table row
            <li key={student.id}>
              <Button
                variant='outline'
                className='h-auto min-h-[44px] w-full justify-between gap-2 text-left whitespace-normal'
                disabled={busy}
                onClick={() => void add(student.id)}
              >
                <span>{text(student.hoTen)}</span>
                {student.levelKey ? (
                  <span className='text-xs text-muted-foreground'>
                    {t(`edu.level.${student.levelKey}`)}
                  </span>
                ) : null}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
