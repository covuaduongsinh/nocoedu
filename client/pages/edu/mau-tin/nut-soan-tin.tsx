import { copyText, useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Copy, MessageSquareText } from 'lucide-react';
import { useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import { Textarea } from '#components/ui/textarea';

import {
  parentMessage,
  type MauTin,
  type MessageData,
} from '../../../../shared/edu-mau-tin.js';
import { SelectField } from '../form-parts.js';
import { post, useErrorMessage, useRequest } from '../kit.js';

interface Subject {
  readonly hocVienId: number;
  readonly phuHuynhId: number;
}

function Composer(
  props: Subject & {
    readonly templates: readonly MauTin[];
    readonly onSent: () => void;
  },
): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const errorMessage = useErrorMessage();
  const { result } = useRequest<MessageData>('/mauTin/duLieu', {
    hocVienId: props.hocVienId,
  });
  const [chosen, setChosen] = useState<MauTin>();
  const [edited, setEdited] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  if (result.state === 'loading')
    return <p role='status'>{t('edu.common.loading')}</p>;
  if (result.state === 'error' || !result.data.ten)
    return <p role='alert'>{t('edu.mauTin.loadError')}</p>;

  const offered = props.templates.flatMap((mau) => {
    const message = parentMessage(mau, result.data);
    return message ? [{ mau, message }] : [];
  });
  const current = offered.find((o) => o.mau === chosen) ?? offered[0];
  if (!current)
    return (
      <p className='text-sm text-muted-foreground'>{t('edu.mauTin.none')}</p>
    );
  const message = edited ?? current.message;

  const copy = async (): Promise<void> => {
    setError(undefined);
    if (await copyText(message)) setCopied(true);
    else setError(t('edu.mauTin.copyError'));
  };
  // Copying writes nothing: only this says the message went out.
  const sent = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await post(api, '/tuongTac/ghi', {
        phuHuynhId: props.phuHuynhId,
        hocVienId: props.hocVienId,
        kenh: 'zalo',
        ketQua: 'da_nhan',
        loai: current.mau === 'hoc_phi' ? 'nhac_phi' : 'cham_soc',
        noiDung: t('edu.mauTin.logged', {
          template: t(`edu.mauTin.name.${current.mau}`),
        }),
      });
      props.onSent();
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  };

  return (
    <div className='flex flex-col gap-3'>
      {offered.length > 1 ? (
        <SelectField
          id='mau-tin'
          label={t('edu.mauTin.template')}
          value={current.mau}
          onChange={(mau) => {
            setChosen(mau as MauTin);
            setEdited(undefined);
            setCopied(false);
          }}
          options={offered.map((o) => ({
            value: o.mau,
            label: t(`edu.mauTin.name.${o.mau}`),
          }))}
        />
      ) : null}
      <Textarea
        aria-label={t('edu.mauTin.text')}
        rows={7}
        value={message}
        onChange={(event) => {
          setEdited(event.target.value);
          setCopied(false);
        }}
      />
      {error ? (
        <p role='alert' className='text-sm text-destructive'>
          {error}
        </p>
      ) : null}
      <div className='flex flex-wrap justify-end gap-2'>
        <Button type='button' variant='outline' onClick={() => void copy()}>
          <Copy className='h-3.5 w-3.5' />
          {copied ? t('edu.mauTin.copied') : t('edu.mauTin.copy')}
        </Button>
        <Button type='button' disabled={busy} onClick={() => void sent()}>
          {t('edu.mauTin.sent')}
        </Button>
      </div>
    </div>
  );
}

/** "Write a Zalo message" for a parent about a child (V-14): filled in from facts, sent by hand. */
export function ZaloMessageButton(
  props: Subject & {
    readonly name: string;
    readonly templates: readonly MauTin[];
    readonly onSent?: () => void;
  },
): ReactElement | null {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { can } = useCan({
    resource: { type: 'composite', id: 'edu.chamSoc' },
    action: 'record',
  });
  if (!can || props.templates.length === 0) return null;
  return (
    <>
      <Button size='sm' variant='outline' onClick={() => setOpen(true)}>
        <MessageSquareText className='h-3.5 w-3.5' />
        {t('edu.mauTin.open')}
      </Button>
      {open ? (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {t('edu.mauTin.title', { name: props.name })}
              </DialogTitle>
              <DialogDescription>{t('edu.mauTin.hint')}</DialogDescription>
            </DialogHeader>
            <Composer
              hocVienId={props.hocVienId}
              phuHuynhId={props.phuHuynhId}
              templates={props.templates}
              onSent={() => {
                setOpen(false);
                props.onSent?.();
              }}
            />
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
