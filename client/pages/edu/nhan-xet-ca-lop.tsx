import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';

import { SelectField } from './form-parts.js';
import { post, text, useErrorMessage, useRows } from './kit.js';

interface Drafted {
  readonly taoMoi: number;
  readonly daCo: number;
  readonly thieuDuLieu: number;
}

/** Drafts the monthly comment of every student of a class who has none yet (V-17). Nothing is published. */
export function ClassDrafts(props: {
  readonly month: string;
  readonly onDrafted: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const errorMessage = useErrorMessage();
  const classes = useRows('lop');
  const [lopId, setLopId] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ error: boolean; text: string }>();
  const rows = classes.loaded.state === 'ready' ? classes.loaded.rows : [];
  if (rows.length === 0) return null;
  const chosen = lopId || (rows.length === 1 ? String(rows[0]?.id) : '');

  const draft = async (): Promise<void> => {
    if (busy || !chosen) return;
    setBusy(true);
    setNote(undefined);
    try {
      const { data } = (await post(api, '/nhanXet/nhapCaLop', {
        lopId: Number(chosen),
        thang: props.month,
      })) as { data: Drafted };
      setNote({
        error: false,
        text: t('edu.nhanXet.caLop.done', {
          created: data.taoMoi,
          existing: data.daCo,
          noData: data.thieuDuLieu,
        }),
      });
      props.onDrafted();
    } catch (cause) {
      setNote({ error: true, text: errorMessage(cause) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className='flex flex-col gap-2'>
      <div className='flex flex-wrap items-end gap-3'>
        <div className='w-56'>
          <SelectField
            id='nx-lop'
            label={t('edu.nhanXet.caLop.class')}
            value={chosen}
            onChange={setLopId}
            options={rows.map((row) => ({
              value: String(row.id),
              label: text(row.ten),
            }))}
          />
        </div>
        <Button
          type='button'
          variant='outline'
          disabled={busy || !chosen}
          onClick={() => void draft()}
        >
          {t('edu.nhanXet.caLop.draft')}
        </Button>
      </div>
      {note ? (
        <p
          role={note.error ? 'alert' : 'status'}
          className={`text-sm ${note.error ? 'text-destructive' : 'text-muted-foreground'}`}
        >
          {note.text}
        </p>
      ) : null}
    </div>
  );
}
