import { copyText, useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';
import { useHref } from 'react-router';

import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import { Textarea } from '#components/ui/textarea';

import { formatDayVn } from '../format.js';
import { post, useErrorMessage, useRequest } from '../kit.js';

interface LinkInfo {
  readonly trangThai: 'hoat_dong' | 'het_han' | 'thu_hoi';
  readonly hetHan: string | null;
  readonly soLanMo: number;
}

const STATE_KEYS = {
  hoat_dong: 'edu.phLink.active',
  het_han: 'edu.phLink.expired',
  thu_hoi: 'edu.phLink.revoked',
} as const;

interface Parent {
  readonly phuHuynhId: number;
  readonly name: string;
}

/**
 * The link of one parent: its state, a new one, revoking. The token exists only in this dialog's memory, inside the
 * message to send: closing the dialog forgets it, and the server keeps only its hash.
 */
function PortalLinkDialog({
  phuHuynhId,
  name,
  canManage,
  onClose,
}: Parent & {
  readonly canManage: boolean;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const message = useErrorMessage();
  const href = useHref('/ph');
  const list = useRequest<{ link: readonly LinkInfo[] }>(
    '/congPhuHuynh/danhSach',
    { phuHuynhIds: [phuHuynhId] },
  );
  const link =
    list.result.state === 'ready' ? list.result.data.link[0] : undefined;
  const [made, setMade] = useState<string>();
  const [copied, setCopied] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const run = async (action: () => Promise<void>): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await action();
      list.reload();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  const create = (): Promise<void> =>
    run(async () => {
      const answer = (await post(api, '/congPhuHuynh/taoLink', {
        phuHuynhId,
      })) as { data: { token: string; hetHan: string } };
      setCopied(undefined);
      // The token goes after `#`, so it never reaches a server log or a referrer.
      setMade(
        t('edu.phLink.message', {
          name,
          url: `${new URL(href, window.location.origin).href}#${answer.data.token}`,
          day: formatDayVn(answer.data.hetHan),
        }),
      );
    });

  const revoke = (): Promise<void> =>
    run(async () => {
      await post(api, '/congPhuHuynh/thuHoi', { phuHuynhId });
      setMade(undefined);
    });

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className='max-h-[90svh] overflow-y-auto'>
        <DialogHeader>
          <DialogTitle>{t('edu.phLink.title', { name })}</DialogTitle>
          <DialogDescription>{t('edu.phLink.hint')}</DialogDescription>
        </DialogHeader>
        <p role='status' className='text-sm'>
          {list.result.state === 'loading'
            ? t('edu.common.loading')
            : list.result.state === 'error'
              ? t('edu.phLink.loadFailed')
              : link
                ? t(STATE_KEYS[link.trangThai], {
                    day: formatDayVn(link.hetHan ?? ''),
                    count: link.soLanMo,
                  })
                : t('edu.phLink.none')}
        </p>
        {made ? (
          <div className='flex flex-col gap-2'>
            <p className='text-sm font-medium text-destructive'>
              {t('edu.phLink.once')}
            </p>
            <Textarea
              readOnly
              rows={7}
              aria-label={t('edu.phLink.messageLabel')}
              value={made}
              className='break-all'
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button
              onClick={() => void copyText(made).then((ok) => setCopied(ok))}
            >
              {t('edu.phLink.copy')}
            </Button>
            {copied === undefined ? null : (
              <p role='alert' className='text-sm'>
                {copied ? t('edu.phLink.copied') : t('edu.phLink.copyFailed')}
              </p>
            )}
          </div>
        ) : null}
        {canManage && !made && link?.trangThai === 'hoat_dong' ? (
          <p className='text-sm text-muted-foreground'>
            {t('edu.phLink.replaces')}
          </p>
        ) : null}
        {error ? (
          <p role='alert' className='text-sm text-destructive'>
            {error}
          </p>
        ) : null}
        <DialogFooter>
          {canManage && link?.trangThai === 'hoat_dong' ? (
            <Button
              variant='outline'
              disabled={busy}
              onClick={() => void revoke()}
            >
              {t('edu.phLink.revoke')}
            </Button>
          ) : null}
          {canManage && !made ? (
            <Button disabled={busy} onClick={() => void create()}>
              {link ? t('edu.phLink.createAgain') : t('edu.phLink.create')}
            </Button>
          ) : null}
          <Button variant='outline' onClick={onClose}>
            {t('edu.phLink.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** "Link cổng phụ huynh" for one parent. Render it only when `usePortal().on`. */
export function PortalLinkButton({
  phuHuynhId,
  name,
  canManage,
}: Parent & { readonly canManage: boolean }): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size='sm'
        variant='outline'
        aria-label={t('edu.phLink.buttonFor', { name })}
        onClick={() => setOpen(true)}
      >
        {t('edu.phLink.button')}
      </Button>
      {open ? (
        <PortalLinkDialog
          phuHuynhId={phuHuynhId}
          name={name}
          canManage={canManage}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
